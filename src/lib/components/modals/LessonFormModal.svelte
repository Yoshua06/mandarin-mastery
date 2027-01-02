<script lang="ts">
	import { untrack } from 'svelte';
	import type { Lesson } from '#lib/types/domain';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { uid } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	interface Props {
		existing?: Lesson;
		defaultPhaseId?: string;
	}
	let { existing, defaultPhaseId }: Props = $props();

	const initial = untrack(() => ({
		title: existing?.title || '',
		phaseId:
			existing?.phaseId ||
			(defaultPhaseId && defaultPhaseId !== 'all'
				? defaultPhaseId
				: workspace.state.profile.activePhaseId),
		durationMin: existing?.durationMin || 30,
		tagsStr: (existing?.tags || ['Everyday']).join(', '),
		summary: existing?.summary || '',
		guide: existing?.guide || ''
	}));

	let isEdit = $derived(Boolean(existing));
	let title = $state(initial.title);
	let phaseId = $state(initial.phaseId);
	let durationMin = $state(initial.durationMin);
	let tagsStr = $state(initial.tagsStr);
	let summary = $state(initial.summary);
	let guide = $state(initial.guide);

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		const cleanTitle = title.trim();
		if (!cleanTitle) {
			ui.showToast('Please enter a lesson title.', 'error');
			return;
		}
		const tags = tagsStr
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean);

		if (existing) {
			await workspace.upsertLesson({
				...existing,
				title: cleanTitle,
				phaseId,
				durationMin: Math.min(240, Math.max(5, Math.round(Number(durationMin) || 30))),
				tags,
				summary: summary.trim(),
				guide
			});
		} else {
			const maxOrder = workspace.state.lessons
				.filter((l) => l.phaseId === phaseId)
				.reduce((max, l) => Math.max(max, Number(l.order) || 0), 0);
			await workspace.upsertLesson({
				id: uid('les'),
				phaseId,
				order: maxOrder + 1,
				title: cleanTitle,
				durationMin: Math.min(240, Math.max(5, Math.round(Number(durationMin) || 30))),
				tags,
				status: 'not_started',
				completedAt: null,
				summary: summary.trim(),
				guide,
				userNotes: '',
				materialIds: [],
				vocabIds: []
			});
		}

		ui.closeModal();
		ui.showToast(isEdit ? 'Lesson updated.' : 'Custom lesson created!', 'success');
	}
</script>

<div class="modal-head">
	<h3>{isEdit ? 'Edit Lesson' : 'Add Custom Lesson'}</h3>
	<button type="button" class="icon-btn" aria-label="Close dialog" onclick={() => ui.closeModal()}>
		<Icon name="close" size={16} />
	</button>
</div>

<form class="form-grid" onsubmit={handleSubmit}>
	<div class="field">
		<label for="les-title">Lesson Title</label>
		<input type="text" class="input" id="les-title" maxlength={300} bind:value={title} required />
	</div>
	<div class="form-row-2">
		<div class="field">
			<label for="les-phase">Phase</label>
			<select class="select" id="les-phase" bind:value={phaseId}>
				{#each workspace.state.phases as p (p.id)}
					<option value={p.id}>{p.code} — {p.title}</option>
				{/each}
			</select>
		</div>
		<div class="field">
			<label for="les-dur">Duration (minutes)</label>
			<input type="number" class="input" id="les-dur" min={5} max={240} bind:value={durationMin} />
		</div>
	</div>
	<div class="field">
		<label for="les-tags">Tags (comma separated)</label>
		<input type="text" class="input" id="les-tags" bind:value={tagsStr} />
	</div>
	<div class="field">
		<label for="les-summary">Short Summary</label>
		<input type="text" class="input" id="les-summary" maxlength={2000} bind:value={summary} />
	</div>
	<div class="field">
		<label for="les-guide">Lesson Guide (Markdown)</label>
		<textarea class="textarea" id="les-guide" rows={5} bind:value={guide}></textarea>
	</div>
	<div class="modal-footer">
		<button type="button" class="btn" onclick={() => ui.closeModal()}>Cancel</button>
		<button type="submit" class="btn btn-primary">{isEdit ? 'Save Changes' : 'Create Lesson'}</button>
	</div>
</form>
