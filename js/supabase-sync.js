// Supabase Realtime Database, Auth & Private Storage Sync Client for HanziPath.
// Uses pinned @supabase/supabase-js ESM via jsDelivr with graceful offline fallback to IndexedDB.

export const SUPABASE_URL = 'https://qdwxnoxwrszmeqoddfrt.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_f6r5CyWEMsNexQ6rVbvCuA_B8cmnedt';
const STORAGE_BUCKET = 'learning-materials';
const SUPABASE_CDN_ESM = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';

let clientPromise = null;
let supabaseClient = null;
let realtimeChannel = null;
let realtimeDebounceTimer = null;
let suppressRealtimeUntil = 0;

export async function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;
  if (!clientPromise) {
    clientPromise = import(SUPABASE_CDN_ESM)
      .then(({ createClient }) => {
        supabaseClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        });
        return supabaseClient;
      })
      .catch((err) => {
        clientPromise = null;
        throw new Error(`Offline or unable to load Supabase SDK: ${err.message}`);
      });
  }
  return clientPromise;
}

export async function getSessionUser() {
  try {
    const sb = await getSupabaseClient();
    const { data, error } = await sb.auth.getSession();
    if (error) return null;
    return data?.session?.user || null;
  } catch {
    return null;
  }
}

export async function signUpEmail(email, password) {
  const sb = await getSupabaseClient();
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function signInEmail(email, password) {
  const sb = await getSupabaseClient();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOutCloud() {
  await unsubscribeRealtime();
  const sb = await getSupabaseClient();
  const { error } = await sb.auth.signOut();
  if (error) throw error;
}

export async function onAuthChange(callback) {
  try {
    const sb = await getSupabaseClient();
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      callback(session?.user || null);
    });
    return () => data?.subscription?.unsubscribe?.();
  } catch {
    return () => {};
  }
}

// ---------- Data Mapping (App State <-> Postgres Rows) ----------

function lessonToRow(userId, l) {
  return {
    user_id: userId,
    id: l.id,
    phase_id: l.phaseId,
    sort_order: Number(l.order) || 1,
    title: l.title,
    duration_min: Number(l.durationMin) || 30,
    tags: Array.isArray(l.tags) ? l.tags : [],
    status: l.status || 'not_started',
    completed_at: l.completedAt || null,
    summary: l.summary || '',
    guide: l.guide || '',
    user_notes: l.userNotes || '',
    material_ids: Array.isArray(l.materialIds) ? l.materialIds : [],
    vocab_ids: Array.isArray(l.vocabIds) ? l.vocabIds : [],
    story_id: l.storyId || null,
    show_tone_quick_bar: Boolean(l.showToneQuickBar),
    updated_at: new Date().toISOString(),
  };
}

function rowToLesson(r) {
  return {
    id: r.id,
    phaseId: r.phase_id,
    order: r.sort_order,
    title: r.title,
    durationMin: r.duration_min,
    tags: r.tags || [],
    status: r.status || 'not_started',
    completedAt: r.completed_at,
    summary: r.summary || '',
    guide: r.guide || '',
    userNotes: r.user_notes || '',
    materialIds: r.material_ids || [],
    vocabIds: r.vocab_ids || [],
    storyId: r.story_id || null,
    showToneQuickBar: Boolean(r.show_tone_quick_bar),
  };
}

function materialToRow(userId, m) {
  return {
    user_id: userId,
    id: m.id,
    title: m.title,
    phase_id: m.phaseId || 'phase-0',
    type: m.type || 'Note / Markdown',
    tags: Array.isArray(m.tags) ? m.tags : [],
    favorite: Boolean(m.favorite),
    notes: m.notes || '',
    content: m.content || '',
    file_id: m.fileId || null,
    storage_path: m.storagePath || null,
    file_name: m.fileName || null,
    file_size: m.fileSize ? Number(m.fileSize) : null,
    file_mime: m.fileMime || null,
    created_at: m.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function rowToMaterial(r) {
  return {
    id: r.id,
    title: r.title,
    phaseId: r.phase_id,
    type: r.type,
    tags: r.tags || [],
    favorite: Boolean(r.favorite),
    notes: r.notes || '',
    content: r.content || '',
    fileId: r.file_id || null,
    storagePath: r.storage_path || null,
    fileName: r.file_name || null,
    fileSize: r.file_size || null,
    fileMime: r.file_mime || null,
    createdAt: r.created_at,
  };
}

function vocabToRow(userId, v) {
  return {
    user_id: userId,
    id: v.id,
    hanzi: v.hanzi,
    pinyin: v.pinyin,
    tones: v.tones || '',
    meaning: v.meaning,
    category: v.category || 'Everyday',
    phase_id: v.phaseId || 'phase-0',
    example: v.example || '',
    example_en: v.exampleEn || '',
    mastery: Math.min(3, Math.max(0, Number(v.mastery) || 0)),
    next_review: v.nextReview || null,
    updated_at: new Date().toISOString(),
  };
}

function rowToVocab(r) {
  return {
    id: r.id,
    hanzi: r.hanzi,
    pinyin: r.pinyin,
    tones: r.tones || '',
    meaning: r.meaning,
    category: r.category || 'Everyday',
    phaseId: r.phase_id || 'phase-0',
    example: r.example || '',
    exampleEn: r.example_en || '',
    mastery: Number(r.mastery) || 0,
    nextReview: r.next_review || null,
  };
}

function logToRow(userId, l) {
  return {
    user_id: userId,
    id: l.id,
    study_date: l.date,
    minutes: Math.min(1440, Math.max(1, Number(l.minutes) || 30)),
    phase_id: l.phaseId || 'phase-0',
    note: l.note || '',
    created_at: l.createdAt || new Date().toISOString(),
  };
}

function rowToLog(r) {
  return {
    id: r.id,
    date: r.study_date,
    minutes: Number(r.minutes) || 30,
    phaseId: r.phase_id || 'phase-0',
    note: r.note || '',
    createdAt: r.created_at,
  };
}

// ---------- Cloud Pull & Push ----------

export async function pullWorkspaceFromSupabase(userId) {
  const sb = await getSupabaseClient();
  const [wsRes, lesRes, matRes, vocRes, logRes] = await Promise.all([
    sb.from('user_workspaces').select('*').eq('user_id', userId).maybeSingle(),
    sb.from('lessons').select('*').eq('user_id', userId).order('sort_order', { ascending: true }),
    sb.from('materials').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    sb.from('vocab_items').select('*').eq('user_id', userId),
    sb.from('study_logs').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
  ]);

  if (wsRes.error) throw wsRes.error;
  if (lesRes.error) throw lesRes.error;
  if (matRes.error) throw matRes.error;
  if (vocRes.error) throw vocRes.error;
  if (logRes.error) throw logRes.error;

  if (!wsRes.data) {
    return null; // First sign-in on this account; caller should push local workspace
  }

  return {
    curriculumVersion: wsRes.data.curriculum_version || 3,
    profile: wsRes.data.profile || {},
    phases: wsRes.data.phases || [],
    lessons: (lesRes.data || []).map(rowToLesson),
    materials: (matRes.data || []).map(rowToMaterial),
    vocab: (vocRes.data || []).map(rowToVocab),
    studyLogs: (logRes.data || []).map(rowToLog),
    createdAt: wsRes.data.created_at,
    updatedAt: wsRes.data.updated_at,
  };
}

async function syncTableRows(sb, table, userId, rows) {
  if (rows.length > 0) {
    const { error } = await sb.from(table).upsert(rows, { onConflict: 'user_id,id' });
    if (error) throw error;
  }

  const { data: existing, error: selErr } = await sb.from(table).select('id').eq('user_id', userId);
  if (selErr) throw selErr;

  const keepSet = new Set(rows.map((r) => r.id));
  const staleIds = (existing || []).map((r) => r.id).filter((id) => !keepSet.has(id));
  if (staleIds.length > 0) {
    const { error: delErr } = await sb.from(table).delete().eq('user_id', userId).in('id', staleIds);
    if (delErr) throw delErr;
  }
}

export async function pushWorkspaceToSupabase(userId, state) {
  const sb = await getSupabaseClient();
  suppressRealtimeUntil = Date.now() + 3000;

  try {
    const { error: wsErr } = await sb.from('user_workspaces').upsert(
      {
        user_id: userId,
        profile: state.profile || {},
        phases: state.phases || [],
        curriculum_version: state.curriculumVersion || 3,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    if (wsErr) throw wsErr;

    await Promise.all([
      syncTableRows(sb, 'lessons', userId, (state.lessons || []).map((l) => lessonToRow(userId, l))),
      syncTableRows(sb, 'materials', userId, (state.materials || []).map((m) => materialToRow(userId, m))),
      syncTableRows(sb, 'vocab_items', userId, (state.vocab || []).map((v) => vocabToRow(userId, v))),
      syncTableRows(sb, 'study_logs', userId, (state.studyLogs || []).map((l) => logToRow(userId, l))),
    ]);
  } finally {
    suppressRealtimeUntil = Date.now() + 2000;
  }
}

// ---------- Private Supabase Storage Bucket Sync ----------

function buildStoragePath(userId, fileId, fileName) {
  const safe = (fileName || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${userId}/${fileId}_${safe}`;
}

export async function uploadFileToSupabaseStorage(userId, { id, name, blob, mimeType }) {
  const sb = await getSupabaseClient();
  const storagePath = buildStoragePath(userId, id, name);
  const { error } = await sb.storage.from(STORAGE_BUCKET).upload(storagePath, blob, {
    contentType: mimeType || 'application/octet-stream',
    upsert: true,
  });
  if (error) throw error;
  return storagePath;
}

export async function downloadFileFromSupabaseStorage(storagePath) {
  const sb = await getSupabaseClient();
  const { data, error } = await sb.storage.from(STORAGE_BUCKET).download(storagePath);
  if (error) throw error;
  return data; // Blob
}

export async function deleteFileFromSupabaseStorage(storagePath) {
  if (!storagePath) return;
  const sb = await getSupabaseClient();
  const { error } = await sb.storage.from(STORAGE_BUCKET).remove([storagePath]);
  if (error) throw error;
}

// ---------- Realtime Postgres Changes Subscription ----------

export async function subscribeRealtimeWorkspace(userId, onRemoteUpdate) {
  await unsubscribeRealtime();
  const sb = await getSupabaseClient();

  const triggerRefresh = () => {
    if (Date.now() < suppressRealtimeUntil) return;
    if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);
    realtimeDebounceTimer = setTimeout(() => {
      realtimeDebounceTimer = null;
      onRemoteUpdate();
    }, 600);
  };

  realtimeChannel = sb
    .channel(`hanzipath-user-${userId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'user_workspaces', filter: `user_id=eq.${userId}` }, triggerRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lessons', filter: `user_id=eq.${userId}` }, triggerRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'materials', filter: `user_id=eq.${userId}` }, triggerRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'vocab_items', filter: `user_id=eq.${userId}` }, triggerRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'study_logs', filter: `user_id=eq.${userId}` }, triggerRefresh)
    .subscribe();

  return realtimeChannel;
}

export async function unsubscribeRealtime() {
  if (realtimeDebounceTimer) {
    clearTimeout(realtimeDebounceTimer);
    realtimeDebounceTimer = null;
  }
  if (!realtimeChannel) return;
  try {
    const sb = await getSupabaseClient();
    await sb.removeChannel(realtimeChannel);
  } catch {
    // ignore cleanup error
  }
  realtimeChannel = null;
}
