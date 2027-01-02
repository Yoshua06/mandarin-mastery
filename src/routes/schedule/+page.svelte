<script lang="ts">
	import { goto } from '$app/navigation';
	import { WEEKLY_SCHEDULES } from '#lib/data/seed-data';
	import { getWorkspace } from '#lib/stores/context.svelte';
	import { planBlockLink, splitPlanBlock } from '#lib/utils/guidance';
	import { stageIdForPhase } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';
	import PageMeta from '#lib/components/PageMeta.svelte';

	const workspace = getWorkspace();

	const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
	const stages = Object.values(WEEKLY_SCHEDULES);

	let scheduleStageId = $state(stageIdForPhase(workspace.state.profile.activePhaseId || 'phase-0'));
	let userPickedStage = $state(false);
	let stage = $derived(WEEKLY_SCHEDULES[scheduleStageId] || WEEKLY_SCHEDULES['stage-a']);
	let todayName = $derived(DAY_NAMES[new Date(workspace.clock).getDay()]);

	let stageDays = $derived(
		stage.days.map((d) => ({
			day: d.day,
			blocks: d.blocks.map((b) => ({
				...splitPlanBlock(b),
				link: planBlockLink(b)
			}))
		}))
	);

	$effect(() => {
		if (workspace.hydrated && !userPickedStage) {
			scheduleStageId = stageIdForPhase(workspace.state.profile.activePhaseId || 'phase-0');
		}
	});
</script>

<PageMeta
	title="30-Minute Weekly Chinese Study Plan · HanziPath"
	description="A simple seven-day Mandarin study plan, matched to your level, in 30 minutes a day."
/>

<div class="page-header">
	<div class="page-header-copy">
		<h1 class="page-title">Weekly 30-Minute Study Plan</h1>
		<p class="page-subtitle">
			A simple 7-day routine matched to your phase. Click any activity to open the right tool
			immediately.
		</p>
	</div>
	<div class="header-actions">
		<button type="button" class="btn btn-primary" onclick={() => void goto('/')}>
			<Icon name="play" size={13} /> Open Today’s Timer
		</button>
	</div>
</div>

<div class="stage-tabs" role="tablist" aria-label="Study level routine">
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
	{#each stageDays as d (d.day)}
		<div class="day-card {d.day === todayName ? 'is-today' : ''}">
			<h3>
				<span>{d.day}</span>
				{#if d.day === todayName}
					<span class="badge badge-vermilion">Today</span>
				{/if}
			</h3>
			<ul class="day-task-list">
				{#each d.blocks as blk, idx (idx)}
					<li class="day-task-item">
						{#if blk.link}
							<a href={blk.link.href} class="day-task-link">
								{#if blk.time}
									<span class="plan-time-pill">{blk.time}</span>
								{/if}
								<span class="day-task-text">{blk.task}</span>
								<Icon name="arrowRight" size={12} class="day-task-arrow" />
							</a>
						{:else}
							<div class="day-task-plain">
								{#if blk.time}
									<span class="plan-time-pill">{blk.time}</span>
								{/if}
								<span>{blk.task}</span>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/each}
</div>
