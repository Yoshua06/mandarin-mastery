<script lang="ts">
	import { goto } from '$app/navigation';
	import { GRADED_STORIES } from '#lib/data/learning-content';
	import { WEEKLY_SCHEDULES } from '#lib/data/seed-data';
	import { getFocusTimer, getUi, getWorkspace } from '#lib/stores/context.svelte';
	import {
		calculateStreak,
		getTotalStudyMinutes,
		sortLessonsByCurriculum,
		stageIdForPhase,
		todayIso
	} from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const focusTimer = getFocusTimer();
	const ui = getUi();

	const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

	let activePhase = $derived(workspace.activePhase);
	let todayStr = $derived(todayIso());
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
	let streak = $derived(calculateStreak(workspace.state.studyLogs));

	let sortedLessons = $derived(
		sortLessonsByCurriculum(workspace.state.lessons, workspace.state.phases)
	);

	let nextLesson = $derived(
		sortedLessons.find((l) => l.phaseId === activePhase.id && l.status === 'in_progress') ||
			sortedLessons.find((l) => l.phaseId === activePhase.id && l.status === 'not_started') ||
			sortedLessons.find((l) => l.status !== 'completed') ||
			sortedLessons[0]
	);

	let stage = $derived(
		WEEKLY_SCHEDULES[stageIdForPhase(activePhase.id)] || WEEKLY_SCHEDULES['stage-a']
	);
	let weekdayName = $derived(DAY_NAMES[new Date().getDay()]);
	let todayPlan = $derived(stage.days.find((d) => d.day === weekdayName) || stage.days[0]);

	let timerPhaseLabel = $derived(
		focusTimer.segmentIndex === -1
			? `Full ${goalMins}-minute daily session (${activePhase.code})`
			: `Segment ${focusTimer.segmentIndex + 1}: ${activePhase.timerSplits[focusTimer.segmentIndex]?.label || ''}`
	);

	let heatmapCols = $derived.by(() => {
		const cols: Array<Array<{ iso: string; mins: number; lvl: string; isToday: boolean }>> = [];
		const end = new Date();
		const start = new Date();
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

<svelte:head>
	<title>HanziPath · 汉语之路 — Self-Contained Mandarin Learning Platform</title>
</svelte:head>

<div class="page-header">
	<div class="page-header-copy">
		<h1 class="page-title">Today's Mandarin Studio</h1>
		<p class="page-subtitle">
			Active Focus: <strong>{activePhase.code} — {activePhase.title}</strong> ({activePhase.hsk} · {activePhase.cefr})
		</p>
	</div>
	<div class="header-actions">
		<button
			type="button"
			class="btn btn-primary"
			id="dash-log-btn"
			onclick={() => ui.openModal({ kind: 'logSession' })}
		>
			<Icon name="plus" size={14} /> Log Session
		</button>
		<button
			type="button"
			class="btn"
			id="dash-cloud-btn"
			onclick={() => ui.openModal({ kind: 'cloud' })}
		>
			<Icon name="cloud" size={14} /> {workspace.authUser ? 'Cloud Synced' : 'Cloud Sync'}
		</button>
	</div>
</div>

<section class="stats-grid" aria-label="Study overview">
	<div class="stat-card">
		<div class="stat-label">Study Streak</div>
		<div class="stat-value">
			{streak} <span class="stat-unit">{streak === 1 ? 'day' : 'days'}</span>
		</div>
		<div class="stat-sub">Today: <strong>{todayMins} / {goalMins} min</strong></div>
	</div>
	<div class="stat-card">
		<div class="stat-label">Total Logged Time</div>
		<div class="stat-value">{(totalMins / 60).toFixed(1)} <span class="stat-unit">hrs</span></div>
		<div class="stat-sub">
			{totalMins} min across {workspace.state.studyLogs.length}
			{workspace.state.studyLogs.length === 1 ? 'session' : 'sessions'}
		</div>
	</div>
	<div class="stat-card">
		<div class="stat-label">Lessons Completed</div>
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
	<div class="card timer-card">
		<div class="card-header-row">
			<div class="card-header-copy">
				<h2 class="card-title">{goalMins}-Minute Focus Timer</h2>
				<p class="card-desc">
					Run the full daily session or step through {activePhase.code}'s recommended split. Stays
					live in the sidebar while you study.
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
				<h2 class="card-title">{weekdayName}'s 30-Min Plan</h2>
				<p class="card-desc">{stage.label}</p>
			</div>
			<button
				type="button"
				class="btn btn-sm btn-ghost card-header-action"
				onclick={() => void goto('/schedule')}
			>
				Full Week <Icon name="arrowRight" size={13} />
			</button>
		</div>

		<ul class="plan-block-list">
			{#each todayPlan.blocks as blk, idx (idx)}
				<li class="plan-block-item">
					<span class="plan-step-num">{idx + 1}</span>
					<span>{blk}</span>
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
				onclick={() => void goto('/practice?tab=typing')}
			>
				<Icon name="keyboard" size={13} /> Typing &amp; Voice
			</button>
		</div>

		{#if nextLesson}
			<div class="next-lesson-box">
				<div class="next-lesson-copy">
					<div class="section-kicker accent">Next Up Lesson</div>
					<div style="font-weight:700;font-size:14px;margin-top:3px;">{nextLesson.title}</div>
				</div>
				<button
					type="button"
					class="btn btn-sm btn-primary"
					id="dash-open-next-lesson"
					onclick={() => nextLesson && ui.openLessonDrawer(nextLesson.id)}
				>
					Open Lesson <Icon name="arrowRight" size={13} />
				</button>
			</div>
		{/if}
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
				<p class="card-desc">Track every completed session toward fluency.</p>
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
				after completing Day 1.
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
