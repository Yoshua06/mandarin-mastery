<script lang="ts">
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { countMarkdownCheckboxes } from '#lib/utils/markdown';
	import { findNextLesson } from '#lib/utils/guidance';
	import { sortLessonsByCurriculum, tagBadgeClass } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';
	import PageMeta from '#lib/components/PageMeta.svelte';
	import Term from '#lib/components/Term.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let selectedPhaseFilter = $state(workspace.state.profile.activePhaseId || 'phase-0');
	let userPickedPhase = $state(false);
	let lessonSearch = $state('');
	let lessonStatusFilter = $state('all');
	let lessonTagFilter = $state('all');

	$effect(() => {
		if (workspace.hydrated && !userPickedPhase) {
			selectedPhaseFilter = workspace.state.profile.activePhaseId || 'phase-0';
		}
	});

	function selectPhase(phaseId: string) {
		userPickedPhase = true;
		selectedPhaseFilter = phaseId;
	}

	let sortedAllLessons = $derived(
		sortLessonsByCurriculum(workspace.state.lessons, workspace.state.phases)
	);
	let nextLesson = $derived(
		findNextLesson(sortedAllLessons, workspace.state.profile.activePhaseId || 'phase-0')
	);

	let phaseObj = $derived(
		selectedPhaseFilter === 'all' ? null : workspace.getPhaseById(selectedPhaseFilter) || null
	);
	let phaseMilestonesDone = $derived(
		phaseObj ? phaseObj.exitChecklist.filter((c) => c.done).length : 0
	);
	let phaseMilestonesTotal = $derived(phaseObj ? phaseObj.exitChecklist.length : 0);

	let phaseTabs = $derived.by(() => {
		const map = new Map<string, { done: number; total: number }>();
		for (const l of workspace.state.lessons) {
			const entry = map.get(l.phaseId) || { done: 0, total: 0 };
			entry.total += 1;
			if (l.status === 'completed') entry.done += 1;
			map.set(l.phaseId, entry);
		}
		return workspace.state.phases.map((phase) => ({
			phase,
			stats: map.get(phase.id) || { done: 0, total: 0 }
		}));
	});

	let baseList = $derived(
		workspace.state.lessons.filter((l) =>
			selectedPhaseFilter === 'all' ? true : l.phaseId === selectedPhaseFilter
		)
	);

	let filteredLessons = $derived.by(() => {
		const q = lessonSearch.trim().toLowerCase();
		const filtered = baseList
			.filter((l) => (lessonStatusFilter === 'all' ? true : l.status === lessonStatusFilter))
			.filter((l) => (lessonTagFilter === 'all' ? true : (l.tags || []).includes(lessonTagFilter)))
			.filter((l) => {
				if (!q) return true;
				return (
					l.title.toLowerCase().includes(q) ||
					(l.summary || '').toLowerCase().includes(q) ||
					(l.userNotes || '').toLowerCase().includes(q)
				);
			});
		return sortLessonsByCurriculum(filtered, workspace.state.phases).map((lesson) => ({
			lesson,
			checks: countMarkdownCheckboxes(lesson.guide),
			isRecommended: nextLesson?.id === lesson.id
		}));
	});

	let hasFilter = $derived(
		Boolean(lessonSearch.trim() || lessonStatusFilter !== 'all' || lessonTagFilter !== 'all')
	);

	async function setActivePhase(id: string, code: string) {
		await workspace.setActivePhase(id);
		ui.showToast(`Active phase switched to ${code}!`, 'success');
	}

	async function toggleComplete(e: MouseEvent, lessonId: string) {
		e.stopPropagation();
		const updated = await workspace.toggleLessonComplete(lessonId);
		if (updated) {
			ui.showToast(
				updated.status === 'completed' ? `Completed "${updated.title}"!` : 'Marked in progress.'
			);
		}
	}

	function clearFilters() {
		lessonSearch = '';
		lessonStatusFilter = 'all';
		lessonTagFilter = 'all';
	}
</script>

<PageMeta
	title="Mandarin Lessons &amp; HSK Roadmap · HanziPath"
	description="A structured Mandarin roadmap from complete beginner to advanced HSK levels, with step-by-step 30-minute lessons, checklists and audio."
/>

<div class="page-header">
	<div class="page-header-copy">
		<h1 class="page-title">Lessons &amp; Learning Roadmap</h1>
		<p class="page-subtitle">
			Work through the <Term id="phase">phases</Term> in order (from total beginner to
			<Term id="hsk">HSK</Term> 9). Click any lesson to open its step-by-step checklist and audio.
		</p>
	</div>
	<div class="header-actions">
		{#if nextLesson}
			<button
				type="button"
				class="btn btn-primary"
				onclick={() => nextLesson && ui.openLessonDrawer(nextLesson.id)}
			>
				<Icon name="play" size={13} />
				{workspace.completedLessonsCount === 0 ? 'Start Lesson 1' : 'Continue Next Lesson'}
			</button>
		{/if}
		<button
			type="button"
			class="btn"
			id="add-lesson-btn"
			onclick={() => ui.openModal({ kind: 'lessonForm', defaultPhaseId: selectedPhaseFilter })}
		>
			<Icon name="plus" size={14} /> Add Custom Lesson
		</button>
	</div>
</div>

<div class="phase-tabs" role="tablist" aria-label="Curriculum phases">
	<button
		type="button"
		role="tab"
		aria-selected={selectedPhaseFilter === 'all'}
		class="phase-tab {selectedPhaseFilter === 'all' ? 'active' : ''}"
		onclick={() => selectPhase('all')}
	>
		<span class="phase-tab-code">All Phases</span>
		<span class="phase-tab-meta">
			{workspace.completedLessonsCount}/{workspace.state.lessons.length} done
		</span>
	</button>

	{#each phaseTabs as { phase: p, stats } (p.id)}
		<button
			type="button"
			role="tab"
			aria-selected={selectedPhaseFilter === p.id}
			class="phase-tab {selectedPhaseFilter === p.id ? 'active' : ''}"
			title="{p.code}: {p.title}"
			onclick={() => selectPhase(p.id)}
		>
			<span class="phase-tab-code">
				{p.code}
				{#if workspace.state.profile.activePhaseId === p.id}
					<span style="color:var(--accent);" title="Your current phase">●</span>
				{/if}
			</span>
			<span class="phase-tab-meta">
				{p.hsk} · {stats.done}/{stats.total} done
			</span>
		</button>
	{/each}
</div>

{#if phaseObj}
	<section class="phase-banner compact">
		<div class="phase-banner-main">
			<div class="phase-banner-hanzi">
				<span>{phaseObj.code}</span>
				<span aria-hidden="true">·</span>
				<span lang="zh-CN">{phaseObj.hanzi}</span>
			</div>
			<h2>{phaseObj.title}</h2>
			<p class="card-desc" style="font-size:13.5px;">{phaseObj.description}</p>
			<div class="phase-specs">
				<span class="badge badge-vermilion">
					<Term id="hsk">{phaseObj.hsk}</Term> · <Term id="cefr">{phaseObj.cefr}</Term>
				</span>
				<span class="badge badge-jade">
					Target: {phaseObj.targetWords.toLocaleString()} words · {phaseObj.targetChars.toLocaleString()} chars
				</span>
				<span class="badge">{phaseObj.timeline30m} at 30m/day</span>
				{#if workspace.state.profile.activePhaseId !== phaseObj.id}
					<button
						type="button"
						class="btn btn-xs btn-primary"
						onclick={() => phaseObj && void setActivePhase(phaseObj.id, phaseObj.code)}
					>
						Set as My Current Phase
					</button>
				{:else}
					<span class="badge badge-gold">Current Phase</span>
				{/if}
			</div>
		</div>

		<details class="checklist-box phase-milestones">
			<summary class="phase-milestones-summary" id="phase-checklist-counter">
				<span>
					<strong>{phaseObj.code} Readiness Checklist</strong>
					<span class="phase-milestones-hint">
						({phaseMilestonesDone}/{phaseMilestonesTotal} ready to move on)
					</span>
				</span>
				<span class="badge {phaseMilestonesDone === phaseMilestonesTotal ? 'badge-jade' : ''}">
					{phaseMilestonesDone}/{phaseMilestonesTotal}
				</span>
			</summary>
			<div class="phase-milestones-list">
				{#each phaseObj.exitChecklist as c (c.id)}
					<label class="checklist-item {c.done ? 'done' : ''}">
						<input
							type="checkbox"
							checked={c.done}
							onchange={() => phaseObj && void workspace.togglePhaseMilestone(phaseObj.id, c.id)}
						/>
						<span>{c.text}</span>
					</label>
				{/each}
			</div>
		</details>
	</section>
{/if}

<div class="filter-bar">
	<input
		type="search"
		class="input search-input"
		id="lesson-search"
		placeholder="Search lessons, topics, or your notes..."
		bind:value={lessonSearch}
		aria-label="Search lessons"
	/>
	<select
		class="select"
		id="lesson-status-filter"
		bind:value={lessonStatusFilter}
		aria-label="Filter by status"
	>
		<option value="all">All Statuses</option>
		<option value="not_started">Not Started</option>
		<option value="in_progress">In Progress</option>
		<option value="completed">Completed</option>
	</select>
	<select
		class="select"
		id="lesson-tag-filter"
		bind:value={lessonTagFilter}
		aria-label="Filter by focus tag"
	>
		<option value="all">All Topics</option>
		<option value="Phonetics">Phonetics</option>
		<option value="Everyday">Everyday</option>
		<option value="Travel">Travel</option>
		<option value="Work">Work</option>
		<option value="Business/Tech">Business/Tech</option>
	</select>
</div>

<div class="results-meta-bar">
	<span>
		Showing {filteredLessons.length} of {baseList.length}
		{baseList.length === 1 ? 'lesson' : 'lessons'}
	</span>
	{#if hasFilter}
		<button type="button" class="btn btn-xs btn-ghost" onclick={clearFilters}>
			Clear filters
		</button>
	{/if}
</div>

{#if filteredLessons.length === 0}
	<div class="empty-state">No lessons match your current filter.</div>
{:else}
	<div class="lesson-list">
		{#each filteredLessons as { lesson: l, checks, isRecommended } (l.id)}
			<!-- svelte-ignore a11y_no_noninteractive_element_to_interactive_role -->
			<article
				class="lesson-card {l.status} {isRecommended ? 'is-recommended' : ''}"
				tabindex="0"
				role="button"
				onclick={() => ui.openLessonDrawer(l.id)}
				onkeydown={(e) => {
					if (e.target !== e.currentTarget) return;
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						ui.openLessonDrawer(l.id);
					}
				}}
			>
				<div class="lesson-main">
					<div class="lesson-title-row">
						<span class="badge">{workspace.getPhaseById(l.phaseId)?.code || ''}</span>
						{#if isRecommended}
							<span class="badge badge-vermilion">Up Next</span>
						{/if}
						<span class="lesson-title">{l.title}</span>
						{#if l.status === 'completed'}
							<span class="badge badge-jade">Completed</span>
						{:else if l.status === 'in_progress' && !isRecommended}
							<span class="badge badge-gold">In Progress</span>
						{/if}
					</div>
					<p class="lesson-summary">{l.summary || ''}</p>
					<div class="lesson-meta-row">
						<span class="badge">{l.durationMin || 30} min</span>
						{#each l.tags || [] as t (t)}
							<span class="badge {tagBadgeClass(t)}">{t}</span>
						{/each}
						{#if checks.total > 0}
							<span class="badge">
								{checks.done}/{checks.total} steps
							</span>
						{/if}
						{#if l.storyId}
							<span class="badge badge-jade">Story Included</span>
						{/if}
						{#if l.userNotes?.trim()}
							<span class="badge">Has Notes</span>
						{/if}
					</div>
				</div>
				<div class="lesson-actions">
					<button
						type="button"
						class="btn btn-sm {isRecommended ? 'btn-primary' : ''}"
						onclick={(e) => {
							e.stopPropagation();
							ui.openLessonDrawer(l.id);
						}}
					>
						Open <Icon name="arrowRight" size={13} />
					</button>
					<button
						type="button"
						class="btn btn-sm btn-ghost"
						onclick={(e) => void toggleComplete(e, l.id)}
					>
						{l.status === 'completed' ? 'Reopen' : 'Mark Done'}
					</button>
				</div>
			</article>
		{/each}
	</div>
{/if}
