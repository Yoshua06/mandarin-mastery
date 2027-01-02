<script lang="ts">
	import { untrack } from 'svelte';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { getFileRecord, saveFileRecord } from '#lib/sync/indexeddb';
	import {
		downloadFileFromSupabaseStorage,
		fetchSignedStorageUrl
	} from '#lib/sync/engine';
	import { renderMarkdown } from '#lib/utils/markdown';
	import { formatBytes, uid } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	interface Props {
		materialId: string;
	}
	let { materialId }: Props = $props();

	let material = $derived(workspace.state.materials.find((m) => m.id === materialId) || null);
	let loading = $state(false);
	let errorMsg = $state('');
	let objectUrl = $state<string | null>(null);
	let signedStreamUrl = $state<string | null>(null);
	let textPreview = $state<string | null>(null);
	let fileName = $state('');
	let fileSize = $state(0);
	let fileMime = $state('');

	// Track only file-identity fields so editing title/favorite doesn't re-download remote binaries
	let fileKey = $derived(
		material && material.type === 'Uploaded File'
			? `${material.id}|${material.fileId || ''}|${material.storagePath || ''}`
			: ''
	);

	$effect(() => {
		const key = fileKey;
		let cancelled = false;
		let localUrl: string | null = null;

		if (objectUrl) {
			URL.revokeObjectURL(objectUrl);
			objectUrl = null;
		}
		signedStreamUrl = null;
		textPreview = null;
		errorMsg = '';
		loading = false;

		if (!key) return;

		const m = untrack(() => material);
		if (!m || m.type !== 'Uploaded File') return;

		loading = true;
		(async () => {
			try {
				let record = m.fileId ? await getFileRecord(m.fileId) : null;
				if (cancelled) return;

				const mime = m.fileMime || record?.mimeType || '';
				const name = m.fileName || record?.name || m.title;

				// For large remote audio/PDF files not cached locally, use fast signed URL streaming
				if (
					(!record || !record.blob) &&
					m.storagePath &&
					workspace.authUser &&
					(mime.startsWith('audio/') || mime === 'application/pdf') &&
					(m.fileSize || 0) > 2 * 1024 * 1024
				) {
					const signed = await fetchSignedStorageUrl(m.storagePath);
					if (cancelled) return;
					signedStreamUrl = signed;
					fileName = name;
					fileSize = m.fileSize || 0;
					fileMime = mime;
					return;
				}

				if ((!record || !record.blob) && m.storagePath && workspace.authUser) {
					const sb = await workspace.getSupabaseClient();
					if (sb) {
						const blob = await downloadFileFromSupabaseStorage(sb, m.storagePath);
						if (cancelled) return;
						record = await saveFileRecord({
							id: m.fileId || uid('file'),
							name,
							mimeType: mime || blob.type,
							size: blob.size,
							blob
						});
					}
				}

				if (cancelled) return;

				if (!record || !record.blob) {
					errorMsg =
						'This file is not stored on this device. Sign in to Cloud Sync if you uploaded it on another device.';
					return;
				}

				const resolvedName = record.name;
				const resolvedMime = record.mimeType || record.blob.type || '';
				const lower = resolvedName.toLowerCase();

				fileName = resolvedName;
				fileSize = record.size;
				fileMime = resolvedMime;

				// Re-wrap PDF blobs with explicit application/pdf MIME so browsers never sniff HTML/JS in iframe
				const previewBlob =
					resolvedMime === 'application/pdf' || lower.endsWith('.pdf')
						? new Blob([record.blob], { type: 'application/pdf' })
						: record.blob;

				localUrl = URL.createObjectURL(previewBlob);
				if (cancelled) {
					URL.revokeObjectURL(localUrl);
					localUrl = null;
					return;
				}
				objectUrl = localUrl;

				if (
					(resolvedMime.startsWith('text/') && resolvedMime !== 'text/html') ||
					/\.(md|txt|csv|json)$/.test(lower)
				) {
					const text = await record.blob.text();
					if (!cancelled) textPreview = text;
				}
			} catch (err) {
				if (!cancelled) {
					errorMsg = err instanceof Error ? err.message : 'Unable to load file preview.';
				}
			} finally {
				if (!cancelled) loading = false;
			}
		})();

		return () => {
			cancelled = true;
			if (localUrl) {
				URL.revokeObjectURL(localUrl);
				if (objectUrl === localUrl) objectUrl = null;
			}
		};
	});

	let activeUrl = $derived(objectUrl || signedStreamUrl);
	let lowerName = $derived(fileName.toLowerCase());
	let isPdf = $derived(fileMime === 'application/pdf' || lowerName.endsWith('.pdf'));
	let isImage = $derived(
		fileMime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/.test(lowerName)
	);
	let isAudio = $derived(
		fileMime.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|aac)$/.test(lowerName)
	);
</script>

{#if material}
	{#if material.type !== 'Uploaded File'}
		<div class="modal-head">
			<div>
				<h3>{material.title}</h3>
				<div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">
					{material.notes || material.type}
				</div>
			</div>
			<div style="display:flex;gap:6px;flex-shrink:0;">
				<button
					type="button"
					class="btn btn-sm"
					onclick={() => ui.openModal({ kind: 'materialForm', existing: material })}
				>
					Edit
				</button>
				<button
					type="button"
					class="icon-btn"
					aria-label="Close preview"
					onclick={() => ui.closeModal()}
				>
					<Icon name="close" size={16} />
				</button>
			</div>
		</div>
		<div class="md-prose" style="padding:4px 2px;">
			{@html renderMarkdown(material.content || '_Empty note._')}
		</div>
	{:else}
		<div class="modal-head">
			<div>
				<h3>{material.title}</h3>
				<div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">
					{fileName || material.fileName || material.title} · {formatBytes(fileSize || material.fileSize)}
				</div>
			</div>
			<div style="display:flex;gap:6px;flex-shrink:0;">
				{#if activeUrl}
					<a class="btn btn-sm btn-primary" href={activeUrl} download={fileName || material.fileName}>
						Download ↓
					</a>
				{/if}
				<button
					type="button"
					class="icon-btn"
					aria-label="Close preview"
					onclick={() => ui.closeModal()}
				>
					<Icon name="close" size={16} />
				</button>
			</div>
		</div>

		{#if loading}
			<div class="empty-state">Loading preview from storage...</div>
		{:else if errorMsg}
			<div class="empty-state">{errorMsg}</div>
		{:else if activeUrl && isPdf}
			<iframe class="preview-frame" src={activeUrl} title={material.title}></iframe>
		{:else if activeUrl && isImage}
			<img class="preview-img" src={activeUrl} alt={material.title} />
		{:else if activeUrl && isAudio}
			<div class="card" style="text-align:center;padding:30px;">
				<audio controls src={activeUrl} style="width:100%;max-width:520px;"></audio>
			</div>
		{:else if textPreview !== null}
			{#if lowerName.endsWith('.md')}
				<div class="md-prose card">{@html renderMarkdown(textPreview)}</div>
			{:else}
				<pre
					style="background:var(--bg-subtle);padding:14px;border-radius:var(--radius-sm);overflow:auto;max-height:60vh;font-family:var(--font-mono);font-size:12.5px;"
				>{textPreview}</pre>
			{/if}
		{:else}
			<div class="empty-state">
				Preview unavailable for <strong>{fileName || material.title}</strong> ({formatBytes(fileSize)}).
				Use Download above.
			</div>
		{/if}
	{/if}
{/if}
