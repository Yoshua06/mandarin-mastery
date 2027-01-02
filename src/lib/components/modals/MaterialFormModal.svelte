<script lang="ts">
	import { untrack } from 'svelte';
	import type { Material } from '#lib/types/domain';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { uid } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	interface Props {
		existing?: Material;
		defaultType?: string;
	}
	let { existing, defaultType = 'Note / Markdown' }: Props = $props();

	const initial = untrack(() => ({
		matType: existing?.type || defaultType,
		title: existing?.title || '',
		phaseId: existing?.phaseId || workspace.state.profile.activePhaseId,
		tagsStr: (existing?.tags || ['Everyday']).join(', '),
		notes: existing?.notes || '',
		content: existing?.content || ''
	}));

	let isEdit = $derived(Boolean(existing));
	let matType = $state(initial.matType);
	let title = $state(initial.title);
	let phaseId = $state(initial.phaseId);
	let tagsStr = $state(initial.tagsStr);
	let notes = $state(initial.notes);
	let content = $state(initial.content);

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		const cleanTitle = title.trim();
		if (!cleanTitle) {
			ui.showToast('Please enter a material title.', 'error');
			return;
		}
		const tags = tagsStr
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean);

		if (existing) {
			await workspace.upsertMaterial({
				...existing,
				title: cleanTitle,
				type: existing.type === 'Uploaded File' ? 'Uploaded File' : matType,
				phaseId,
				tags,
				notes: notes.trim(),
				content: existing.type === 'Uploaded File' ? existing.content : content
			});
		} else {
			await workspace.upsertMaterial({
				id: uid('mat'),
				title: cleanTitle,
				type: matType,
				phaseId,
				tags,
				favorite: false,
				notes: notes.trim(),
				content,
				fileId: null,
				storagePath: null,
				createdAt: new Date().toISOString()
			});
		}

		ui.closeModal();
		ui.showToast(isEdit ? 'Material updated.' : 'Saved to Materials Vault!', 'success');
	}
</script>

<div class="modal-head">
	<h3>{isEdit ? 'Edit Material' : 'New Study Note / Handbook'}</h3>
	<button type="button" class="icon-btn" aria-label="Close dialog" onclick={() => ui.closeModal()}>
		<Icon name="close" size={16} />
	</button>
</div>

<form class="form-grid" onsubmit={handleSubmit}>
	<div class="field">
		<label for="mat-title">Title</label>
		<input
			type="text"
			class="input"
			id="mat-title"
			maxlength={300}
			bind:value={title}
			placeholder="e.g., My Work Meeting Vocabulary Sheet"
			required
		/>
	</div>
	<div class="form-row-2">
		<div class="field">
			<label for="mat-type">Type</label>
			<select
				class="select"
				id="mat-type"
				bind:value={matType}
				disabled={existing?.type === 'Uploaded File'}
			>
				<option value="Note / Markdown">Note / Markdown</option>
				<option value="Study Guide">Study Guide</option>
				{#if existing?.type === 'Uploaded File'}
					<option value="Uploaded File">Uploaded File</option>
				{/if}
			</select>
		</div>
		<div class="field">
			<label for="mat-phase">Phase</label>
			<select class="select" id="mat-phase" bind:value={phaseId}>
				{#each workspace.state.phases as p (p.id)}
					<option value={p.id}>{p.code} — {p.title}</option>
				{/each}
			</select>
		</div>
	</div>
	<div class="field">
		<label for="mat-tags">Tags (comma separated)</label>
		<input type="text" class="input" id="mat-tags" bind:value={tagsStr} />
	</div>
	<div class="field">
		<label for="mat-notes">Short Summary</label>
		<input type="text" class="input" id="mat-notes" maxlength={2000} bind:value={notes} />
	</div>
	{#if existing?.type !== 'Uploaded File'}
		<div class="field">
			<label for="mat-content">Markdown Content</label>
			<textarea
				class="textarea"
				id="mat-content"
				rows={10}
				bind:value={content}
				placeholder={'# Study Note\n- ...'}
			></textarea>
		</div>
	{/if}
	<div class="modal-footer">
		<button type="button" class="btn" onclick={() => ui.closeModal()}>Cancel</button>
		<button type="submit" class="btn btn-primary">{isEdit ? 'Save Changes' : 'Save to Vault'}</button>
	</div>
</form>
