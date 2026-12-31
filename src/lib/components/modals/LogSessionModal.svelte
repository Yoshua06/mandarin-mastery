<script lang="ts">
	import { untrack } from 'svelte';
	import { getFocusTimer, getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { todayIso } from '#lib/utils/state-utils';
	import { isValidCalendarDate } from '#lib/utils/validation';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const focusTimer = getFocusTimer();
	const ui = getUi();

	interface Props {
		defaultMinutes?: number;
	}
	let { defaultMinutes }: Props = $props();

	const initial = untrack(() => ({
		minutes: defaultMinutes || workspace.state.profile.dailyGoalMin || 30,
		phaseId: workspace.state.profile.activePhaseId || 'phase-0'
	}));

	let date = $state(todayIso());
	let minutes = $state(initial.minutes);
	let phaseId = $state(initial.phaseId);
	let note = $state('');

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!isValidCalendarDate(date)) {
			ui.showToast('Please select a valid study date.', 'error');
			return;
		}
		await workspace.addStudyLog({
			date,
			minutes: Math.min(1440, Math.max(1, Math.round(Number(minutes) || 30))),
			phaseId,
			note
		});
		focusTimer.clearElapsedAfterLog();
		ui.closeModal();
		ui.showToast('Study session logged!', 'success');
	}
</script>

<div class="modal-head">
	<h3>Log Study Session</h3>
	<button type="button" class="icon-btn" aria-label="Close dialog" onclick={() => ui.closeModal()}>
		<Icon name="close" size={16} />
	</button>
</div>

<form class="form-grid" onsubmit={handleSubmit}>
	<div class="form-row-2">
		<div class="field">
			<label for="log-date">Date</label>
			<input type="date" class="input" id="log-date" bind:value={date} required />
		</div>
		<div class="field">
			<label for="log-mins">Minutes Studied</label>
			<input
				type="number"
				class="input"
				id="log-mins"
				min={1}
				max={600}
				bind:value={minutes}
				required
			/>
		</div>
	</div>
	<div class="field">
		<label for="log-phase">Phase</label>
		<select class="select" id="log-phase" bind:value={phaseId}>
			{#each workspace.state.phases as p (p.id)}
				<option value={p.id}>{p.code} — {p.title}</option>
			{/each}
		</select>
	</div>
	<div class="field">
		<label for="log-note">What did you practice?</label>
		<input
			type="text"
			class="input"
			id="log-note"
			bind:value={note}
			placeholder="e.g., Pinyin Chart + Ear Trainer + 第一杯咖啡"
		/>
	</div>
	<div class="modal-footer">
		<button type="button" class="btn" onclick={() => ui.closeModal()}>Cancel</button>
		<button type="submit" class="btn btn-primary">Save Log</button>
	</div>
</form>
