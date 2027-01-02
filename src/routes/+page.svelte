<script lang="ts">
	import { goto } from '$app/navigation';
	import { GRADED_STORIES } from '#lib/data/learning-content';
	import { WEEKLY_SCHEDULES } from '#lib/data/seed-data';
	import { getFocusTimer, getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { countMarkdownCheckboxes } from '#lib/utils/markdown';
	import { findNextLesson, planBlockLink, splitPlanBlock } from '#lib/utils/guidance';
	import {
		calculateStreak,
		getTotalStudyMinutes,
		sortLessonsByCurriculum,
		stageIdForPhase,
		todayIso
	} from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';
	import PageMeta from '#lib/components/PageMeta.svelte';
	import Term from '#lib/components/Term.svelte';

	const workspace = getWorkspace();
	const focusTimer = getFocusTimer();
	const ui = getUi();

	const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

	let activePhase = $derived(workspace.activePhase);
	let todayStr = $derived(workspace.today);
	let goalMins = $derived(workspace.state.profile.dailyGoalMin || 30);

	let minutesByDate = $derived.by(() => {
		const map = new Map<string, number>();
		for (const log of workspace.state.studyLogs) {
			map.set(log.date, (map.get(log.date) || 0) + (Number(log.minutes) || 0));
		}
		return map;
	});

	let todayMins = $derived(minutesByDate.get(todayStr) || 0);
	let totalMins = $derived(getTotalStudyMinutes(workspace.state.studyLogs));
	let streak = $derived(calculateStreak(workspace.state.studyLogs, new Date(workspace.clock)));

	let sortedLessons = $derived(
		sortLessonsByCurriculum(workspace.state.lessons, workspace.state.phases)
	);

	let nextLesson = $derived(findNextLesson(sortedLessons, activePhase.id));
	let nextLessonChecks = $derived(
		nextLesson ? countMarkdownCheckboxes(nextLesson.guide) : { done: 0, total: 0 }
	);
	let isNewLearner = $derived(
		workspace.completedLessonsCount === 0 && workspace.state.studyLogs.length === 0
	);

	let stage = $derived(
		WEEKLY_SCHEDULES[stageIdForPhase(activePhase.id)] || WEEKLY_SCHEDULES['stage-a']
	);
	let weekdayName = $derived(DAY_NAMES[new Date(workspace.clock).getDay()]);
	let todayPlan = $derived(stage.days.find((d) => d.day === weekdayName) || stage.days[0]);
	let todayBlocks = $derived(
		todayPlan.blocks.map((blk) => ({
			...splitPlanBlock(blk),
			link: planBlockLink(blk)
		}))
	);

	let timerPhaseLabel = $derived(
		focusTimer.segmentIndex === -1
			? `Full ${goalMins}-minute daily session (${activePhase.code})`
			: `Part ${focusTimer.segmentIndex + 1}: ${activePhase.timerSplits[focusTimer.segmentIndex]?.label || ''}`
	);

	let heatmapCols = $derived.by(() => {
		const cols: Array<Array<{ iso: string; mins: number; lvl: string; isToday: boolean }>> = [];
		const end = new Date(`${todayStr}T12:00:00`);
		const start = new Date(end);
		start.setDate(end.getDate() - 83);
		const halfGoal = Math.round(goalMins * 0.5);
		for (let w = 0; w < 12; w++) {
			const cells = [];
			for (let d = 0; d < 7; d++) {
				const cellDate = new Date(start);
				cellDate.setDate(start.getDate() + w * 7 + d);
				const iso = todayIso(cellDate);
				const mins = minutesByDate.get(iso) || 0;
				let lvl = '';
				if (mins >= goalMins) lvl = 'lvl-3';
				else if (mins >= halfGoal) lvl = 'lvl-2';
				else if (mins > 0) lvl = 'lvl-1';
				cells.push({ iso, mins, lvl, isToday: iso === todayStr });
			}
			cols.push(cells);
		}
		return cols;
	});

	let recentLogs = $derived(
		[...workspace.state.studyLogs]
			.sort((a, b) => (b.createdAt || b.date).localeCompare(a.createdAt || a.date))
			.slice(0, 6)
	);

	async function quickLogDailyGoal() {
		await workspace.addStudyLog({
			minutes: goalMins,
			phaseId: activePhase.id,
			note: `${activePhase.code} daily ${goalMins}-min session`
		});
		ui.showToast(`Logged ${goalMins} minutes!`, 'success');
	}

	async function removeLog(logId: string) {
		await workspace.deleteStudyLog(logId);
		ui.showToast('Study log removed.');
	}
</script>

<PageMeta
	title="HanziPath · 汉语之路 — Learn Mandarin Chinese from Zero"
	description="Learn Mandarin Chinese from zero, step by step, in 30 minutes a day. Free self-paced course with audio for every word, tone training, graded stories, grammar and spaced-repetition flashcards."
/>

<div class="page-header">
	<div class="page-header-copy">
		<h1 class="page-title">Today’s Mandarin Study</h1>
		<p class="page-subtitle">
			Current level: <strong><Term id="phase">{activePhase.code}</Term> — {activePhase.title}</strong>
			(<Term id="hsk">{activePhase.hsk}</Term> · <Term id="cefr">{activePhase.cefr}</Term>)
		</p>
	</div>
	<div class="header-actions">
		<button
			type="button"
			class="btn"
			id="dash-log-btn"
			onclick={() => ui.openModal({ kind: 'logSession' })}
		>
			<Icon name="plus" size={14} /> Log Study Time
		</button>
		<button
			type="button"
			class="btn btn-ghost"
			id="dash-cloud-btn"
			onclick={() => ui.openModal({ kind: 'cloud' })}
		>
			<Icon name="cloud" size={14} /> {workspace.authUser ? 'Synced' : 'Save & Sync'}
		</button>
	</div>
</div>

<!-- Guided Hero: always makes the learner's #1 next action obvious above the fold -->
<section class="hero-card" aria-label={isNewLearner ? 'Getting started' : 'Up next lesson'}>
	{#if isNewLearner}
		<div class="hero-main">
			<div class="section-kicker accent">New to Chinese? Start Here</div>
			<h2 class="hero-title">Learn Mandarin step by step, {goalMins} minutes a day</h2>
			<p class="hero-desc">
				No account or prior Chinese needed. Everything — pronunciation audio, <Term id="pinyin">Pinyin</Term>,
				<Term id="tones">tones</Term>, short stories, and flashcards — is built in. Click
				<strong>Start Lesson 1</strong> to begin.
			</p>
			<div class="hero-actions">
				{#if nextLesson}
					<button
						type="button"
						class="btn btn-primary"
						id="dash-open-next-lesson"
						onclick={() => nextLesson && ui.openLessonDrawer(nextLesson.id)}
					>
						<Icon name="play" size={13} /> Start Lesson 1
					</button>
				{/if}
				<a href="/guide" class="btn">
					<Icon name="compass" size={14} /> 2-Min Setup &amp; Audio Check
				</a>
			</div>
		</div>
		<ol class="hero-mini-steps" aria-label="How it works">
			<li>
				<span class="hero-mini-num">1</span>
				<span><a href="/guide#audio">Test Chinese audio</a> so you can hear the 4 tones clearly.</span>
			</li>
			<li>
				<span class="hero-mini-num">2</span>
				<span>Open <strong>Day 1</strong> and tick off each small step in order.</span>
			</li>
			<li>
				<span class="hero-mini-num">3</span>
				<span>Use the {goalMins}-minute timer below and build a daily streak.</span>
			</li>
		</ol>
	{:else if nextLesson}
		<div class="hero-main">
			<div class="hero-badges">
				<span class="section-kicker accent">Up Next Lesson</span>
				<span class="badge">{activePhase.code}</span>
				{#if nextLessonChecks.total > 0}
					<span class="badge badge-jade">
						{nextLessonChecks.done}/{nextLessonChecks.total} steps done
					</span>
				{/if}
			</div>
			<h2 class="hero-title">{nextLesson.title}</h2>
			<p class="hero-desc">{nextLesson.summary}</p>
			<div class="hero-actions">
				<button
					type="button"
					class="btn btn-primary"
					id="dash-open-next-lesson"
					onclick={() => nextLesson && ui.openLessonDrawer(nextLesson.id)}
				>
					Continue Lesson <Icon name="arrowRight" size={14} />
				</button>
				<button
					type="button"
					class="btn"
					onclick={() => focusTimer.toggle()}
				>
					{#if focusTimer.running}
						<Icon name="pause" size={13} /> Pause Timer ({focusTimer.clockStr})
					{:else}
						<Icon name="play" size={13} /> Start {goalMins}m Timer
					{/if}
				</button>
				{#if workspace.hydrated && workspace.reviewCount > 0}
					<a href="/practice?tab=flashcards" class="btn" id="dash-review-btn">
						<Icon name="cards" size={14} /> Review {workspace.reviewCount}
						{workspace.reviewCount === 1 ? 'word' : 'words'}
					</a>
				{/if}
				<a href="/lessons" class="btn btn-ghost">All Lessons</a>
			</div>
		</div>
	{/if}
</section>

<section class="dashboard-grid">
	<div class="card timer-card">
		<div class="card-header-row">
			<div class="card-header-copy">
				<h2 class="card-title">{goalMins}-Minute Focus Timer</h2>
				<p class="card-desc">
					Run a full {goalMins}-minute session or study in smaller chunks. Keeps running while you
					open other tabs.
				</p>
			</div>
			<span class="badge card-header-action {focusTimer.statusBadgeClass}" id="timer-status-badge">
				{focusTimer.statusLabel}
			</span>
		</div>

		<div class="timer-segment-pills">
			<button
				type="button"
				class="segment-pill {focusTimer.segmentIndex === -1 ? 'active' : ''}"
				onclick={() => focusTimer.resetToSegment(-1, activePhase, goalMins)}
			>
				Full {goalMins}m Session
			</button>
			{#each activePhase.timerSplits as seg, i (seg.label)}
				<button
					type="button"
					class="segment-pill {focusTimer.segmentIndex === i ? 'active' : ''}"
					title={seg.label}
					onclick={() => focusTimer.resetToSegment(i, activePhase, goalMins)}
				>
					{seg.minutes}m · {seg.label}
				</button>
			{/each}
		</div>

		<div class="timer-display-wrap">
			<div class="timer-display-top">
				<div>
					<div class="timer-clock" id="timer-clock">{focusTimer.clockStr}</div>
					<div class="timer-phase-label" id="timer-phase-label">{timerPhaseLabel}</div>
				</div>
			</div>
			<div class="timer-controls">
				<button
					type="button"
					class="btn btn-primary"
					id="timer-toggle-btn"
					onclick={() => focusTimer.toggle()}
				>
					{#if focusTimer.running}
						<Icon name="pause" size={14} /> Pause
					{:else if focusTimer.elapsedSecondsThisRun > 0}
						<Icon name="play" size={14} /> Resume
					{:else}
						<Icon name="play" size={14} /> Start Timer
					{/if}
				</button>
				<button
					type="button"
					class="btn"
					id="timer-reset-btn"
					onclick={() => focusTimer.resetToSegment(focusTimer.segmentIndex, activePhase, goalMins)}
				>
					<Icon name="reset" size={14} /> Reset
				</button>
				<button
					type="button"
					class="btn btn-jade"
					id="timer-log-now-btn"
					onclick={() =>
						ui.openModal({
							kind: 'logSession',
							defaultMinutes: focusTimer.getSuggestedLogMinutes()
						})}
				>
					<Icon name="check" size={14} /> Log Minutes
				</button>
			</div>
		</div>

		<div class="progress-track">
			<div class="progress-fill" id="timer-progress-bar" style="width:{focusTimer.progressPct}%"></div>
		</div>
	</div>

	<div class="card">
		<div class="card-header-row">
			<div class="card-header-copy">
				<h2 class="card-title">{weekdayName}’s Suggested Routine</h2>
				<p class="card-desc">{stage.label} · Click any step to open the tool</p>
			</div>
			<a href="/schedule" class="btn btn-sm btn-ghost card-header-action">
				Full Week <Icon name="arrowRight" size={13} />
			</a>
		</div>

		{#if isNewLearner}
			<div class="callout" style="margin-top:12px;">
				<strong>First day?</strong> Start with <strong>Lesson 1</strong> above before following this
				day-of-week routine.
			</div>
		{/if}

		<ul class="plan-block-list">
			{#each todayBlocks as blk, idx (idx)}
				<li class="plan-block-item">
					<span class="plan-step-num">{idx + 1}</span>
					<div class="plan-block-body">
						{#if blk.time}
							<span class="plan-time-pill">{blk.time}</span>
						{/if}
						<span>{blk.task}</span>
					</div>
					{#if blk.link}
						<a href={blk.link.href} class="btn btn-xs plan-block-go">
							{blk.link.label} <Icon name="arrowRight" size={11} />
						</a>
					{/if}
				</li>
			{/each}
		</ul>

		<div class="quick-launch-grid">
			<button
				type="button"
				class="btn btn-xs"
				onclick={() => void goto('/practice?tab=pinyin')}
			>
				<Icon name="volume" size={13} /> Pinyin Chart
			</button>
			<button type="button" class="btn btn-xs" onclick={() => void goto('/practice?tab=ear')}>
				<Icon name="target" size={13} /> Ear Trainer
			</button>
			<button type="button" class="btn btn-xs" onclick={() => void goto('/stories?tab=stories')}>
				<Icon name="book" size={13} /> Graded Stories
			</button>
			<button
				type="button"
				class="btn btn-xs"
				onclick={() => void goto('/practice?tab=flashcards')}
			>
				<Icon name="cards" size={13} /> Flashcards
			</button>
		</div>
	</div>
</section>

<section class="stats-grid" aria-label="Study overview">
	<div class="stat-card">
		<div class="stat-label">Study Streak</div>
		<div class="stat-value">
			{streak} <span class="stat-unit">{streak === 1 ? 'day' : 'days'}</span>
		</div>
		<div class="stat-sub">Today: <strong>{todayMins} / {goalMins} min</strong></div>
	</div>
	<div class="stat-card">
		<div class="stat-label">Total Study Time</div>
		<div class="stat-value">{(totalMins / 60).toFixed(1)} <span class="stat-unit">hrs</span></div>
		<div class="stat-sub">
			{totalMins} min across {workspace.state.studyLogs.length}
			{workspace.state.studyLogs.length === 1 ? 'session' : 'sessions'}
		</div>
	</div>
	<div class="stat-card">
		<div class="stat-label">Lessons Done</div>
		<div class="stat-value">
			{workspace.completedLessonsCount}
			<span class="stat-unit">/ {workspace.state.lessons.length}</span>
		</div>
		<div class="stat-sub">{activePhase.code} · {activePhase.timeline30m}</div>
	</div>
	<div class="stat-card">
		<div class="stat-label">Vocabulary Bank</div>
		<div class="stat-value">
			{workspace.state.vocab.length} <span class="stat-unit">words</span>
		</div>
		<div class="stat-sub">
			{workspace.masteredVocabCount} mastered · {GRADED_STORIES.length} graded stories
		</div>
	</div>
</section>

<section class="dashboard-grid">
	<div class="card">
		<div class="card-header-row">
			<div class="card-header-copy">
				<h2 class="card-title">12-Week Consistency Heatmap</h2>
				<p class="card-desc">Daily study intensity across the past 84 days.</p>
			</div>
			<span class="badge badge-jade card-header-action">
				{todayMins >= goalMins ? 'Goal Hit Today' : `${Math.max(0, goalMins - todayMins)}m left today`}
			</span>
		</div>
		<div class="heatmap-grid">
			{#each heatmapCols as col, w (w)}
				<div class="heatmap-col">
					{#each col as cell (cell.iso)}
						<div
							class="heatmap-cell {cell.lvl} {cell.isToday ? 'today' : ''}"
							title="{cell.iso}: {cell.mins} min"
						></div>
					{/each}
				</div>
			{/each}
		</div>
		<div class="heatmap-legend">
			<span>12 weeks ago</span>
			<span class="heatmap-scale" aria-label="Study intensity scale">
				<span>Less</span>
				<span class="heatmap-swatch"></span>
				<span class="heatmap-swatch lvl-1"></span>
				<span class="heatmap-swatch lvl-2"></span>
				<span class="heatmap-swatch lvl-3"></span>
				<span>≥ {goalMins}m</span>
			</span>
		</div>
	</div>

	<div class="card">
		<div class="card-header-row">
			<div class="card-header-copy">
				<h2 class="card-title">Recent Study Logs</h2>
				<p class="card-desc">Every completed session builds your habit.</p>
			</div>
			<button
				type="button"
				class="btn btn-sm card-header-action"
				id="dash-quick-30-btn"
				onclick={quickLogDailyGoal}
			>
				+ Quick {goalMins}m
			</button>
		</div>

		{#if recentLogs.length === 0}
			<div class="empty-state" style="margin-top:14px;padding:24px;">
				No sessions logged yet. Start the timer above or click <strong>+ Quick {goalMins}m</strong>
				after finishing Day 1.
			</div>
		{:else}
			<div class="log-list">
				{#each recentLogs as log (log.id)}
					<div class="log-row">
						<div style="min-width:0;">
							<div style="font-weight:650;">{log.note || 'Mandarin study session'}</div>
							<div style="font-size:12px;color:var(--ink-muted);">
								{log.date} · {workspace.getPhaseById(log.phaseId)?.code || 'General'}
							</div>
						</div>
						<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
							<span class="badge badge-jade">{log.minutes}m</span>
							<button
								type="button"
								class="icon-btn danger-hover"
								title="Delete study log"
								aria-label="Delete study log"
								onclick={() => void removeLog(log.id)}
							>
								<Icon name="close" size={14} />
							</button>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</section>
