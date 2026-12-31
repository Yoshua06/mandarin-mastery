<script lang="ts">
	import { goto } from '$app/navigation';
	import { WEEKLY_SCHEDULES } from '#lib/data/seed-data';
	import { getWorkspace } from '#lib/stores/context.svelte';
	import { stageIdForPhase } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();

	const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const stages = Object.values(WEEKLY_SCHEDULES);

	let scheduleStageId = $state(stageIdForPhase(workspace.state.profile.activePhaseId || 'phase-0'));
	let userPickedStage = $state(false);
	let stage = $derived(WEEKLY_SCHEDULES[scheduleStageId] || WEEKLY_SCHEDULES['stage-a']);
	let todayName = $derived(DAY_NAMES[new Date().getDay()]);

	$effect(() => {
		if (workspace.hydrated && !userPickedStage) {
			scheduleStageId = stageIdForPhase(workspace.state.profile.activePhaseId || 'phase-0');
		}
	});
</script>

<svelte:head>
	<title>30-Min Schedule · HanziPath</title>
</svelte:head>

<div class="page-header">
	<div class="page-header-copy">
		<h1 class="page-title">Your 30-Minute/Day Weekly Playbook</h1>
		<p class="page-subtitle">
			Structured 7-day study splits aligned with your phase — Simplified Chinese · Everyday &amp;
			Travel → Business, Tech &amp; Work.
		</p>
	</div>
	<div class="header-actions">
		<button type="button" class="btn btn-primary" onclick={() => void goto('/')}>
			<Icon name="play" size={13} /> Go to Today's Timer
		</button>
	</div>
</div>

<div class="stage-tabs" role="tablist" aria-label="Study stage schedule">
	{#each stages as st (st.id)}
		<button
			type="button"
			role="tab"
			aria-selected={scheduleStageId === st.id}
			class="phase-tab {scheduleStageId === st.id ? 'active' : ''}"
			onclick={() => {
				userPickedStage = true;
				scheduleStageId = st.id;
			}}
		>
			<span class="phase-tab-code">{st.label}</span>
			<span class="phase-tab-meta">{st.subtitle}</span>
		</button>
	{/each}
</div>

<div class="schedule-grid" style="margin-bottom:20px;">
	{#each stage.days as d (d.day)}
		<div class="day-card {d.day === todayName ? 'is-today' : ''}">
			<h3>
				<span>{d.day}</span>
				{#if d.day === todayName}
					<span class="badge badge-vermilion">Today</span>
				{/if}
			</h3>
			<ul>
				{#each d.blocks as b, idx (idx)}
					<li>{b}</li>
				{/each}
			</ul>
		</div>
	{/each}
</div>
