// Built-in GitHub Repository Sync via GitHub REST API v3.
// Syncs structured progress (data/progress.json) AND uploaded material files (data/materials/<file>)
// to any public or private GitHub repository using a browser-only Fine-Grained Personal Access Token.

const CONFIG_KEY = 'hanzipath_github_sync_config_v1';
const MAX_GITHUB_FILE_BYTES = 12 * 1024 * 1024; // 12 MB safe cap for Contents API

export function loadSyncConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) {
      return {
        owner: '',
        repo: '',
        branch: 'main',
        dataPath: 'data/progress.json',
        materialsDir: 'data/materials',
        token: '',
        autoSync: false,
        lastSyncAt: null,
        lastSyncDirection: null,
      };
    }
    return {
      branch: 'main',
      dataPath: 'data/progress.json',
      materialsDir: 'data/materials',
      autoSync: false,
      lastSyncAt: null,
      lastSyncDirection: null,
      ...JSON.parse(raw),
    };
  } catch {
    return {
      owner: '',
      repo: '',
      branch: 'main',
      dataPath: 'data/progress.json',
      materialsDir: 'data/materials',
      token: '',
      autoSync: false,
      lastSyncAt: null,
      lastSyncDirection: null,
    };
  }
}

export function saveSyncConfig(config) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  return config;
}

export function isSyncConfigured(cfg = loadSyncConfig()) {
  return Boolean(cfg.owner && cfg.repo && cfg.token);
}

// UTF-8 safe base64 encoding/decoding (handles Hanzi & large binary blobs cleanly)
function uint8ToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, sub);
  }
  return btoa(binary);
}

function base64ToUint8(base64) {
  const clean = base64.replace(/\s/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function textToBase64(text) {
  return uint8ToBase64(new TextEncoder().encode(text));
}

function base64ToText(base64) {
  return new TextDecoder().decode(base64ToUint8(base64));
}

async function blobToBase64(blob) {
  const buffer = await blob.arrayBuffer();
  return uint8ToBase64(new Uint8Array(buffer));
}

async function githubRequest(cfg, endpoint, options = {}) {
  const url = `https://api.github.com${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const errJson = await res.json();
      if (errJson.message) detail = `${res.status}: ${errJson.message}`;
    } catch {
      // ignore json parse error
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }

  return res.status === 204 ? null : res.json();
}

export async function testGitHubConnection(cfg) {
  if (!cfg.owner || !cfg.repo || !cfg.token) {
    throw new Error('Enter GitHub owner, repository name, and token first.');
  }
  const repoInfo = await githubRequest(cfg, `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`);
  return {
    fullName: repoInfo.full_name,
    isPrivate: repoInfo.private,
    defaultBranch: repoInfo.default_branch,
    permissions: repoInfo.permissions,
  };
}

async function getRemoteFileMeta(cfg, path) {
  try {
    return await githubRequest(
      cfg,
      `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodePath(path)}?ref=${encodeURIComponent(cfg.branch || 'main')}`
    );
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

function encodePath(path) {
  return path
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

async function putRemoteFile(cfg, path, base64Content, message) {
  const existing = await getRemoteFileMeta(cfg, path);
  const body = {
    message,
    content: base64Content,
    branch: cfg.branch || 'main',
  };
  if (existing && existing.sha) {
    body.sha = existing.sha;
  }
  return githubRequest(
    cfg,
    `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${encodePath(path)}`,
    {
      method: 'PUT',
      body: JSON.stringify(body),
    }
  );
}

function sanitizeFileSlug(id, name) {
  const safeName = (name || 'file').replace(/[^a-zA-Z0-9._-\u4e00-\u9fff]/g, '_');
  return `${id}_${safeName}`;
}

export async function pushStateToGitHub(state, fileRecords = [], cfg = loadSyncConfig()) {
  if (!isSyncConfigured(cfg)) {
    throw new Error('GitHub Sync is not configured yet.');
  }

  const syncedFiles = [];
  const skippedFiles = [];
  const materialsDir = (cfg.materialsDir || 'data/materials').replace(/\/+$/, '');

  // Upload any newly added or unsynced binary material files (up to 12 MB each)
  const fileManifest = {};
  for (const file of fileRecords) {
    if (!file || !file.blob) continue;
    const remoteRelPath = `${materialsDir}/${sanitizeFileSlug(file.id, file.name)}`;
    if (file.size > MAX_GITHUB_FILE_BYTES) {
      skippedFiles.push(`${file.name} (>12MB)`);
      continue;
    }

    // Check if file already exists remotely with matching size to avoid redundant commits
    const existing = await getRemoteFileMeta(cfg, remoteRelPath);
    if (!existing || existing.size !== file.size) {
      const b64 = await blobToBase64(file.blob);
      await putRemoteFile(cfg, remoteRelPath, b64, `Sync material: ${file.name}`);
      syncedFiles.push(file.name);
    }

    fileManifest[file.id] = {
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      size: file.size,
      remotePath: remoteRelPath,
      updatedAt: file.updatedAt,
    };
  }

  // Never include any secret tokens inside the synced state payload
  const cleanPayload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    state,
    fileManifest,
  };

  const jsonStr = JSON.stringify(cleanPayload, null, 2);
  await putRemoteFile(
    cfg,
    cfg.dataPath || 'data/progress.json',
    textToBase64(jsonStr),
    `Sync Mandarin progress (${new Date().toISOString().slice(0, 16)})`
  );

  const updatedCfg = saveSyncConfig({
    ...cfg,
    lastSyncAt: new Date().toISOString(),
    lastSyncDirection: 'push',
  });

  return {
    config: updatedCfg,
    syncedFiles,
    skippedFiles,
  };
}

export async function pullStateFromGitHub(existingFileMap = new Map(), cfg = loadSyncConfig()) {
  if (!isSyncConfigured(cfg)) {
    throw new Error('GitHub Sync is not configured yet.');
  }

  const remoteData = await getRemoteFileMeta(cfg, cfg.dataPath || 'data/progress.json');
  if (!remoteData) {
    throw new Error(`No remote progress file found at "${cfg.dataPath || 'data/progress.json'}". Push once first to initialize it.`);
  }

  let rawJsonText = '';
  if (remoteData.content) {
    rawJsonText = base64ToText(remoteData.content);
  } else if (remoteData.download_url) {
    const resp = await fetch(remoteData.download_url);
    rawJsonText = await resp.text();
  }

  const parsed = JSON.parse(rawJsonText);
  if (!parsed || !parsed.state) {
    throw new Error('Remote progress file format is invalid.');
  }

  // Download any missing uploaded material files from GitHub into local IndexedDB
  const downloadedFiles = [];
  const manifest = parsed.fileManifest || {};
  for (const [id, meta] of Object.entries(manifest)) {
    const local = existingFileMap.get(id);
    if (local && local.size === meta.size) continue;

    try {
      const fileObj = await getRemoteFileMeta(cfg, meta.remotePath);
      if (!fileObj) continue;

      let bytes = null;
      if (fileObj.content && fileObj.encoding === 'base64') {
        bytes = base64ToUint8(fileObj.content);
      } else if (fileObj.git_url) {
        // GitHub Contents API omits .content for files >1MB; use Git Blobs API
        const blobData = await githubRequest(
          cfg,
          `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/git/blobs/${encodeURIComponent(fileObj.sha)}`
        );
        if (blobData && blobData.content) {
          bytes = base64ToUint8(blobData.content);
        }
      }

      if (bytes) {
        downloadedFiles.push({
          id: meta.id,
          name: meta.name,
          mimeType: meta.mimeType,
          size: bytes.byteLength,
          blob: new Blob([bytes], { type: meta.mimeType || 'application/octet-stream' }),
          updatedAt: meta.updatedAt || new Date().toISOString(),
        });
      }
    } catch (err) {
      console.warn(`Could not download material ${meta.name}:`, err);
    }
  }

  const updatedCfg = saveSyncConfig({
    ...cfg,
    lastSyncAt: new Date().toISOString(),
    lastSyncDirection: 'pull',
  });

  return {
    state: parsed.state,
    downloadedFiles,
    config: updatedCfg,
  };
}
