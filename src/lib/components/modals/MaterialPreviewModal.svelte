<script lang="ts">
	import { onDestroy } from 'svelte';
	import { workspace } from '#lib/stores/workspace.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { getFileRecord, saveFileRecord } from '#lib/sync/indexeddb';
	import {
		downloadFileFromSupabaseStorage,
		fetchSignedStorageUrl
	} from '#lib/sync/engine';
	import { renderMarkdown } from '#lib/utils/markdown';
	import { formatBytes, uid } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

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

	function cleanupObjectUrl() {
		if (objectUrl) {
			URL.revokeObjectURL(objectUrl);
			objectUrl = null;
		}
	}

	onDestroy(cleanupObjectUrl);

	$effect(() => {
		const m = material;
		cleanupObjectUrl();
		signedStreamUrl = null;
		textPreview = null;
		errorMsg = '';

		if (!m || m.type !== 'Uploaded File') return;

		loading = true;
		(async () => {
			try {
				let record = m.fileId ? await getFileRecord(m.fileId) : null;
				const mime = m.fileMime || record?.mimeType || '';
				const name = m.fileName || record?.name || m.title;

				// For large remote audio/PDF files not cached locally, use fast signed URL streaming!
				if (
					(!record || !record.blob) &&
					m.storagePath &&
					workspace.authUser &&
					(mime.startsWith('audio/') || mime === 'application/pdf') &&
					(m.fileSize || 0) > 2 * 1024 * 1024
				) {
					signedStreamUrl = await fetchSignedStorageUrl(m.storagePath);
					fileName = name;
					fileSize = m.fileSize || 0;
					fileMime = mime;
					return;
				}

				if ((!record || !record.blob) && m.storagePath && workspace.authUser) {
					const sb = workspace.getSupabaseClient();
					if (sb) {
						const blob = await downloadFileFromSupabaseStorage(sb, m.storagePath);
						record = await saveFileRecord({
							id: m.fileId || uid('file'),
							name,
							mimeType: mime || blob.type,
							size: blob.size,
							blob
						});
					}
				}

				if (!record || !record.blob) {
					errorMsg =
						'File binary not found locally. Sign in to Supabase Cloud if it was uploaded on another device.';
					return;
				}

				fileName = record.name;
				fileSize = record.size;
				fileMime = record.mimeType || '';
				const url = URL.createObjectURL(record.blob);
				objectUrl = url;

				const lower = fileName.toLowerCase();
				if (fileMime.startsWith('text/') || /\.(md|txt|csv|json)$/.test(lower)) {
					textPreview = await record.blob.text();
				}
			} catch (err) {
				errorMsg = err instanceof Error ? err.message : 'Unable to load file preview.';
			} finally {
				loading = false;
			}
		})();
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
