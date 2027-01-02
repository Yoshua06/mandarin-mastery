<script lang="ts">
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { formatBytes, tagBadgeClass } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';
	import PageMeta from '#lib/components/PageMeta.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let vaultSearch = $state('');
	let vaultPhaseFilter = $state('all');
	let vaultTypeFilter = $state('all');
	let vaultTagFilter = $state('all');
	let vaultFavoritesOnly = $state(false);
	let dragOver = $state(false);
	let fileInput: HTMLInputElement | undefined = $state();

	let filtered = $derived.by(() => {
		const q = vaultSearch.trim().toLowerCase();
		return workspace.state.materials
			.filter((m) => (vaultPhaseFilter === 'all' ? true : m.phaseId === vaultPhaseFilter))
			.filter((m) => (vaultTypeFilter === 'all' ? true : m.type === vaultTypeFilter))
			.filter((m) => (vaultTagFilter === 'all' ? true : (m.tags || []).includes(vaultTagFilter)))
			.filter((m) => (vaultFavoritesOnly ? Boolean(m.favorite) : true))
			.filter((m) => {
				if (!q) return true;
				return (
					m.title.toLowerCase().includes(q) ||
					(m.notes || '').toLowerCase().includes(q) ||
					(m.content || '').toLowerCase().includes(q) ||
					(m.fileName || '').toLowerCase().includes(q)
				);
			})
			.sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)))
			.map((material) => ({
				material,
				isStarterGuide: material.id.startsWith('mat-guide-')
			}));
	});

	let hasFilter = $derived(
		Boolean(
			vaultSearch.trim() ||
				vaultPhaseFilter !== 'all' ||
				vaultTypeFilter !== 'all' ||
				vaultTagFilter !== 'all' ||
				vaultFavoritesOnly
		)
	);

	function clearFilters() {
		vaultSearch = '';
		vaultPhaseFilter = 'all';
		vaultTypeFilter = 'all';
		vaultTagFilter = 'all';
		vaultFavoritesOnly = false;
	}

	async function handleDrop(e: DragEvent) {
		e.preventDefault();
		dragOver = false;
		if (e.dataTransfer?.files?.length) {
			await workspace.uploadVaultFiles(e.dataTransfer.files);
		}
	}

	async function handleFileInputChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		if (input.files?.length) {
			await workspace.uploadVaultFiles(input.files);
			input.value = '';
		}
	}

	function confirmDelete(matId: string, title: string) {
		ui.openConfirm({
			title: 'Delete Material?',
			message: `Remove "${title}" from your Materials Vault? Any links from lessons will also be removed.`,
			confirmLabel: 'Delete Material',
			danger: true,
			onConfirm: async () => {
				await workspace.deleteMaterial(matId);
				ui.showToast('Material removed.');
			}
		});
	}
</script>

<PageMeta
	title="Mandarin Study Handbooks · HanziPath"
	description="Built-in Mandarin handbooks for tones, radicals, travel, dining, workplace and business Chinese, plus your own notes and files."
/>

<div class="page-header">
	<div class="page-header-copy">
		<h1 class="page-title">Study Handbooks &amp; Personal Vault</h1>
		<p class="page-subtitle">
			Read the built-in Mandarin handbooks anytime, or optionally add your own notes, PDFs, audio,
			and images.
		</p>
	</div>
	<div class="header-actions">
		<button
			type="button"
			class="btn"
			onclick={() => ui.openModal({ kind: 'materialForm', defaultType: 'Note / Markdown' })}
		>
			<Icon name="plus" size={14} /> New Study Note
		</button>
		<button type="button" class="btn btn-ghost" onclick={() => fileInput?.click()}>
			<Icon name="upload" size={14} /> Upload File
		</button>
	</div>
</div>

<div class="filter-bar">
	<input
		type="search"
		class="input search-input"
		id="vault-search"
		placeholder="Search handbooks, notes, or files..."
		bind:value={vaultSearch}
		aria-label="Search study vault"
	/>
	<select
		class="select"
		bind:value={vaultPhaseFilter}
		aria-label="Filter by phase"
	>
		<option value="all">All Phases</option>
		{#each workspace.state.phases as p (p.id)}
			<option value={p.id}>{p.code} ({p.hsk})</option>
		{/each}
	</select>
	<select class="select" bind:value={vaultTypeFilter} aria-label="Filter by type">
		<option value="all">All Types</option>
		<option value="Study Guide">Study Handbooks</option>
		<option value="Note / Markdown">Personal Notes</option>
		<option value="Uploaded File">Uploaded Files</option>
	</select>
	<select class="select" bind:value={vaultTagFilter} aria-label="Filter by focus">
		<option value="all">All Topics</option>
		<option value="Phonetics">Phonetics</option>
		<option value="Everyday">Everyday</option>
		<option value="Travel">Travel</option>
		<option value="Work">Work</option>
		<option value="Business/Tech">Business/Tech</option>
	</select>
	<button
		type="button"
		class="btn btn-sm {vaultFavoritesOnly ? 'btn-primary' : ''}"
		onclick={() => (vaultFavoritesOnly = !vaultFavoritesOnly)}
	>
		★ Favorites
	</button>
</div>

<div class="results-meta-bar">
	<span>Showing {filtered.length} of {workspace.state.materials.length} items</span>
	{#if hasFilter}
		<button type="button" class="btn btn-xs btn-ghost" onclick={clearFilters}>
			Clear filters
		</button>
	{/if}
</div>

{#if filtered.length === 0}
	<div class="empty-state">
		No study items match your filters. Try clearing filters or create a personal study note.
	</div>
{:else}
	<div class="vault-grid">
		{#each filtered as { material: m, isStarterGuide } (m.id)}
			<article class="material-card">
				<div>
					<div class="material-head">
						<h3 class="material-title">{m.title}</h3>
						<button
							type="button"
							class="star-btn {m.favorite ? 'active' : ''}"
							title={m.favorite ? 'Remove favorite' : 'Mark favorite'}
							aria-label="{m.favorite ? 'Unfavorite' : 'Favorite'} {m.title}"
							onclick={() => void workspace.toggleMaterialFavorite(m.id)}
						>
							{m.favorite ? '★' : '☆'}
						</button>
					</div>
					<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:8px;">
						<span class="badge badge-vermilion">
							{isStarterGuide ? 'Built-In Handbook' : m.type}
						</span>
						{#if workspace.getPhaseById(m.phaseId)}
							<span class="badge">{workspace.getPhaseById(m.phaseId)?.code}</span>
						{/if}
						{#if m.type === 'Uploaded File' && m.fileSize}
							<span class="badge">{formatBytes(m.fileSize)}</span>
						{/if}
						{#if m.type === 'Uploaded File' && m.storagePath}
							<span class="badge badge-jade">Backed up</span>
						{/if}
						{#each (m.tags || []).slice(0, 2) as t (t)}
							<span class="badge {tagBadgeClass(t)}">{t}</span>
						{/each}
					</div>
					<p class="material-notes">
						{m.notes || (m.type === 'Uploaded File' ? m.fileName : '') || 'Click Read to open.'}
					</p>
				</div>

				<div class="material-foot">
					<div style="display:flex;gap:6px;">
						<button
							type="button"
							class="btn btn-xs btn-primary"
							onclick={() => ui.openModal({ kind: 'materialPreview', materialId: m.id })}
						>
							{m.type === 'Uploaded File' ? 'Preview' : 'Read'}
						</button>
						<button
							type="button"
							class="btn btn-xs {isStarterGuide ? 'btn-ghost' : ''}"
							onclick={() => ui.openModal({ kind: 'materialForm', existing: m })}
						>
							Edit
						</button>
					</div>
					{#if !isStarterGuide}
						<button
							type="button"
							class="icon-btn danger-hover"
							title="Delete material"
							aria-label="Delete {m.title}"
							onclick={() => confirmDelete(m.id, m.title)}
						>
							<Icon name="trash" size={14} />
						</button>
					{/if}
				</div>
			</article>
		{/each}
	</div>
{/if}

<div
	class="dropzone {dragOver ? 'drag-over' : ''}"
	id="vault-dropzone"
	style="margin-top:24px;margin-bottom:0;"
	role="button"
	tabindex="0"
	aria-label="Upload personal study files"
	onclick={() => fileInput?.click()}
	onkeydown={(e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			fileInput?.click();
		}
	}}
	ondragover={(e) => {
		e.preventDefault();
		dragOver = true;
	}}
	ondragleave={() => (dragOver = false)}
	ondrop={handleDrop}
>
	<input
		type="file"
		bind:this={fileInput}
		class="hidden"
		multiple
		onchange={handleFileInputChange}
	/>
	<div class="dropzone-title">
		Optional: drop your own study files here (or click to browse)
	</div>
	<div class="dropzone-sub">
		PDFs, audio (MP3/M4A), images, or notes (up to 25 MB each) ·
		{workspace.authUser
			? 'Saved locally and backed up to your account'
			: 'Saved in this browser · Sign in anytime to sync across devices'}
	</div>
</div>
