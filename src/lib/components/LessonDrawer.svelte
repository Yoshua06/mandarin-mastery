<script lang="ts">
	import { goto } from '$app/navigation';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { GRADED_STORIES } from '#lib/data/learning-content';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import type { LessonStatus } from '#lib/types/domain';
	import { countMarkdownCheckboxes, renderMarkdown } from '#lib/utils/markdown';
	import { onBackdropPress, trapFocus } from '#lib/utils/focus-trap';
	import { speakMandarin } from '#lib/utils/speech';
	import { sortLessonsByCurriculum, tagBadgeClass } from '#lib/utils/state-utils';
	import Icon, { type IconName } from './Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let drawerPanelEl: HTMLDivElement | undefined = $state();
	let drawerBodyEl: HTMLDivElement | undefined = $state();
	let previouslyFocusedEl: HTMLElement | null = null;

	let sortedLessons = $derived(
		sortLessonsByCurriculum(workspace.state.lessons, workspace.state.phases)
	);

	let lesson = $derived(
		ui.activeDrawerLessonId
			? workspace.state.lessons.find((l) => l.id === ui.activeDrawerLessonId) || null
			: null
	);

	let currentLessonIdx = $derived(
		lesson ? sortedLessons.findIndex((l) => l.id === lesson.id) : -1
	);
	let prevLesson = $derived(currentLessonIdx > 0 ? sortedLessons[currentLessonIdx - 1] : null);
	let nextLesson = $derived(
		currentLessonIdx >= 0 && currentLessonIdx < sortedLessons.length - 1
			? sortedLessons[currentLessonIdx + 1]
			: null
	);

	let phase = $derived(lesson ? workspace.getPhaseById(lesson.phaseId) : undefined);
	let linkedMaterials = $derived(
		lesson
			? (lesson.materialIds || [])
					.map((id) => workspace.state.materials.find((m) => m.id === id))
					.filter((m): m is NonNullable<typeof m> => Boolean(m))
			: []
	);
	let availableToLink = $derived(
		lesson
			? workspace.state.materials.filter((m) => !(lesson.materialIds || []).includes(m.id))
			: []
	);
	let linkedStory = $derived(
		lesson?.storyId ? GRADED_STORIES.find((s) => s.id === lesson.storyId) || null : null
	);
	let guideChecks = $derived(countMarkdownCheckboxes(lesson?.guide || ''));
	let guideProgressPct = $derived(
		guideChecks.total > 0 ? Math.round((guideChecks.done / guideChecks.total) * 100) : 0
	);
	let guideHtml = $derived(
		lesson?.guide ? renderMarkdown(lesson.guide, { interactiveChecks: true }) : ''
	);
	let lessonVocab = $derived.by(() => {
		if (!lesson) return [];
		if (lesson.vocabIds && lesson.vocabIds.length > 0) {
			return lesson.vocabIds
				.map((vid) => workspace.state.vocab.find((v) => v.id === vid))
				.filter((v): v is NonNullable<typeof v> => Boolean(v));
		}
		return workspace.state.vocab.filter((v) => v.phaseId === lesson.phaseId).slice(0, 8);
	});

	interface StudioToolLink {
		key: string;
		label: string;
		href: string;
		icon?: IconName;
		hanziIcon?: string;
	}

	let allStudioTools = $derived<StudioToolLink[]>([
		{ key: 'pinyin', icon: 'volume', label: 'Pinyin Chart', href: '/practice?tab=pinyin' },
		{ key: 'ear', icon: 'target', label: 'Ear & Tone Trainer', href: '/practice?tab=ear' },
		{ key: 'characters', hanziIcon: '字', label: 'Character Explorer', href: '/practice?tab=characters' },
		{
			key: 'grammar',
			icon: 'bookmark',
			label: 'Grammar Handbook',
			href: `/stories?tab=grammar&phase=${encodeURIComponent(lesson?.phaseId || 'all')}`
		},
		{ key: 'typing', icon: 'keyboard', label: 'Typing & Voice', href: '/practice?tab=typing' },
		{ key: 'flashcards', icon: 'cards', label: 'Flashcards', href: '/practice?tab=flashcards' }
	]);

	let primaryTool = $derived(allStudioTools.find((t) => t.key === lesson?.labTab));
	let secondaryTools = $derived(allStudioTools.filter((t) => t.key !== lesson?.labTab));

	let selectedMaterialToAttach = $state('');
	let draftNotes = $state('');
	let notesDirty = $state(false);
	let notesDebounce: ReturnType<typeof setTimeout> | null = null;
	let loadedLessonId = $state<string | null>(null);

	let saveIndicator = $derived.by(() => {
		if (notesDirty) return 'Saving…';
		if (!workspace.authUser) return 'Saved on this device';
		if (workspace.syncStatus === 'offline') return 'Saved locally (offline)';
		if (workspace.syncStatus === 'syncing') return 'Saving to cloud…';
		if (workspace.syncStatus === 'error') return 'Saved locally (sync pending)';
		return 'Saved to cloud';
	});

	$effect(() => {
		if (lesson && lesson.id !== loadedLessonId) {
			if (!loadedLessonId && typeof document !== 'undefined') {
				previouslyFocusedEl = document.activeElement as HTMLElement | null;
			}
			flushNotes();
			loadedLessonId = lesson.id;
			draftNotes = lesson.userNotes || '';
			notesDirty = false;
			selectedMaterialToAttach = '';
			queueMicrotask(() => {
				if (drawerBodyEl) drawerBodyEl.scrollTop = 0;
				drawerPanelEl?.focus();
			});
		} else if (!lesson && loadedLessonId) {
			flushNotes();
			loadedLessonId = null;
			previouslyFocusedEl?.focus?.();
			previouslyFocusedEl = null;
		}
	});

	// Show notes edited on another device, unless this device is mid-edit
	$effect(() => {
		const remote = lesson?.userNotes ?? '';
		untrack(() => {
			const typing = document.activeElement?.id === 'drawer-notes-input';
			if (lesson?.id === loadedLessonId && !notesDirty && !typing) draftNotes = remote;
		});
	});

	onMount(() => {
		// Runs in the capture phase, before the layout uploads pending changes
		const onHide = () => {
			if (document.visibilityState === 'hidden') flushNotes();
		};
		document.addEventListener('visibilitychange', onHide, true);
		window.addEventListener('pagehide', flushNotes, true);
		return () => {
			document.removeEventListener('visibilitychange', onHide, true);
			window.removeEventListener('pagehide', flushNotes, true);
		};
	});

	onDestroy(() => {
		flushNotes();
	});

	function flushNotes() {
		if (!notesDebounce || !loadedLessonId) return;
		clearTimeout(notesDebounce);
		notesDebounce = null;
		notesDirty = false;
		const id = loadedLessonId;
		const notes = draftNotes;
		void workspace.updateLessonNotes(id, notes);
	}

	function handleNotesInput(e: Event) {
		const target = e.currentTarget as HTMLTextAreaElement;
		draftNotes = target.value;
		notesDirty = true;
		if (notesDebounce) clearTimeout(notesDebounce);
		const targetLessonId = lesson?.id;
		notesDebounce = setTimeout(async () => {
			notesDebounce = null;
			notesDirty = false;
			if (!targetLessonId) return;
			await workspace.updateLessonNotes(targetLessonId, draftNotes);
		}, 450);
	}

	function handleGuideChange(e: Event) {
		const target = e.target as HTMLElement | null;
		if (!lesson || !target || !target.classList.contains('md-check-input')) return;
		const idx = Number((target as HTMLInputElement).dataset.checkIndex);
		if (!Number.isNaN(idx)) {
			void workspace.toggleLessonGuideCheckbox(lesson.id, idx);
		}
	}

	function speak(text: string, slow = false) {
		const ok = speakMandarin(text, { slow });
		if (!ok) ui.showToast('Speech synthesis unavailable in this browser.', 'error');
	}

	function launchRoute(href: string) {
		flushNotes();
		ui.closeLessonDrawer();
		void goto(href);
	}

	function switchLesson(targetId: string) {
		flushNotes();
		ui.openLessonDrawer(targetId);
	}

	async function completeAndNext() {
		if (!lesson) return;
		const current = lesson;
		const upcoming = nextLesson;
		if (current.status !== 'completed') {
			await workspace.setLessonStatus(current.id, 'completed');
		}
		if (upcoming) {
			if (upcoming.status === 'not_started') {
				await workspace.setLessonStatus(upcoming.id, 'in_progress');
			}
			ui.showToast(`Completed "${current.title}"! Moving to next lesson.`, 'success');
			switchLesson(upcoming.id);
		} else {
			ui.showToast(`Completed "${current.title}"! You reached the end of the roadmap!`, 'success');
			closeDrawer();
		}
	}

	function getNotesPlaceholder(phaseId: string): string {
		if (phaseId === 'phase-0')
			return 'Jot down tricky tones, words you want to remember, or practice typing Pinyin...';
		if (phaseId === 'phase-1' || phaseId === 'phase-2')
			return 'Write 3–4 original Mandarin sentences or travel/daily phrases from this lesson...';
		return 'Draft workplace replies, technical terms, or formal/spoken rewrites for this lesson...';
	}

	async function handleStatusChange(e: Event) {
		if (!lesson) return;
		const next = (e.currentTarget as HTMLSelectElement).value as LessonStatus;
		await workspace.setLessonStatus(lesson.id, next);
		ui.showToast(`Lesson marked ${next.replace('_', ' ')}.`);
	}

	async function handleLogTime() {
		if (!lesson) return;
		await workspace.addStudyLog({
			minutes: lesson.durationMin || 30,
			phaseId: lesson.phaseId,
			note: lesson.title
		});
		ui.showToast(`Logged ${lesson.durationMin || 30}m for "${lesson.title}"!`, 'success');
	}

	function handleDeleteLesson() {
		if (!lesson) return;
		const target = lesson;
		ui.openConfirm({
			title: 'Delete Lesson?',
			message: `Remove "${target.title}" and its notes from your curriculum?`,
			confirmLabel: 'Delete Lesson',
			danger: true,
			onConfirm: async () => {
				await workspace.deleteLesson(target.id);
				ui.closeLessonDrawer();
				ui.showToast('Lesson deleted.');
			}
		});
	}

	async function handleAttachMaterial() {
		if (!lesson || !selectedMaterialToAttach) return;
		await workspace.linkMaterialToLesson(lesson.id, selectedMaterialToAttach);
		selectedMaterialToAttach = '';
	}

	function closeDrawer() {
		flushNotes();
		ui.closeLessonDrawer();
	}

	const TONE_QUICK_ITEMS = [
		{ t: '1st · ˉ', zh: '妈', py: 'mā', desc: 'High & flat' },
		{ t: '2nd · ˊ', zh: '麻', py: 'má', desc: 'Rising ("huh?")' },
		{ t: '3rd · ˇ', zh: '马', py: 'mǎ', desc: 'Low & soft' },
		{ t: '4th · ˋ', zh: '骂', py: 'mà', desc: 'Sharp drop' },
		{ t: 'Neutral · ·', zh: '吗', py: 'ma', desc: 'Light tap' }
	];
</script>

{#if lesson}
	<div
		class="drawer-overlay"
		id="drawer-overlay"
		role="presentation"
		{@attach onBackdropPress(closeDrawer)}
	>
		<div
			class="drawer-panel"
			id="drawer-panel"
			role="dialog"
			aria-modal="true"
			aria-labelledby="drawer-title"
			{@attach trapFocus}
			tabindex="-1"
			bind:this={drawerPanelEl}
		>
			<div class="drawer-header">
				<div style="min-width:0;flex:1;">
					<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
						<span class="badge badge-vermilion">
							{phase?.code || ''} · {phase?.hsk || ''}
						</span>
						<span class="badge">{lesson.durationMin || 30} min</span>
						{#each lesson.tags || [] as tag (tag)}
							<span class="badge {tagBadgeClass(tag)}">{tag}</span>
						{/each}
					</div>
					<h2 id="drawer-title" style="margin:8px 0 4px;font-size:19px;line-height:1.3;">{lesson.title}</h2>
					<p class="card-desc">{lesson.summary || ''}</p>
				</div>
				<button
					type="button"
					class="icon-btn"
					id="close-drawer-btn"
					aria-label="Close lesson workspace"
					onclick={closeDrawer}
				>
					<Icon name="close" size={18} />
				</button>
			</div>

			<div class="drawer-body" bind:this={drawerBodyEl}>
				<!-- Compact Status & Time Logging Bar -->
				<div class="drawer-status-bar">
					<div style="display:flex;align-items:center;gap:8px;">
						<label
							for="drawer-status-select"
							style="font-size:12.5px;font-weight:650;color:var(--ink-secondary);"
						>
							Status
						</label>
						<select
							class="select"
							id="drawer-status-select"
							style="padding:5px 10px;"
							value={lesson.status}
							onchange={handleStatusChange}
						>
							<option value="not_started">Not Started</option>
							<option value="in_progress">In Progress</option>
							<option value="completed">Completed</option>
						</select>
					</div>
					<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
						<button type="button" class="btn btn-sm btn-jade" onclick={handleLogTime}>
							+ Log {lesson.durationMin || 30}m
						</button>
						<button
							type="button"
							class="btn btn-sm btn-ghost"
							onclick={() => lesson && ui.openModal({ kind: 'lessonForm', existing: lesson })}
						>
							Edit
						</button>
						<button
							type="button"
							class="icon-btn danger-hover"
							title="Delete lesson"
							aria-label="Delete lesson"
							onclick={handleDeleteLesson}
						>
							<Icon name="trash" size={15} />
						</button>
					</div>
				</div>

				<!-- 1. Step-by-Step Lesson Guide (Hero of the drawer!) -->
				{#if lesson.guide}
					<div>
						<div
							style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;"
						>
							<span class="section-kicker accent">Step-by-Step Lesson Guide</span>
							{#if guideChecks.total > 0}
								<span
									class="badge {guideChecks.done === guideChecks.total ? 'badge-jade' : ''}"
									id="drawer-guide-progress"
								>
									{guideChecks.done}/{guideChecks.total} steps done
								</span>
							{/if}
						</div>
						{#if guideChecks.total > 0}
							<div class="progress-track" style="margin-bottom:10px;">
								<div
									class="progress-fill {guideChecks.done === guideChecks.total ? 'jade' : ''}"
									style="width:{guideProgressPct}%"
								></div>
							</div>
						{/if}
						<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
						<div
							class="md-prose card"
							id="drawer-lesson-guide"
							style="padding:16px 18px;"
							onchange={handleGuideChange}
						>
							{@html guideHtml}
						</div>
					</div>
				{/if}

				<!-- 2. Recommended Tools & Linked Handbooks for THIS lesson -->
				<div>
					<div class="section-kicker" style="margin-bottom:8px;">
						Tools &amp; Handbooks for This Lesson
					</div>

					{#if linkedStory || primaryTool}
						<div class="drawer-tools-primary">
							{#if primaryTool}
								<button
									type="button"
									class="btn btn-sm btn-primary"
									onclick={() => launchRoute(primaryTool.href)}
								>
									{#if primaryTool.icon}
										<Icon name={primaryTool.icon} size={14} />
									{:else if primaryTool.hanziIcon}
										<span lang="zh-CN" style="font-weight:700;">{primaryTool.hanziIcon}</span>
									{/if}
									Open {primaryTool.label}
								</button>
							{/if}
							{#if linkedStory}
								<button
									type="button"
									class="btn btn-sm btn-jade"
									onclick={() => launchRoute(`/stories?story=${encodeURIComponent(linkedStory.id)}`)}
								>
									<Icon name="book" size={14} />
									Read Story: <span lang="zh-CN">{linkedStory.title}</span> ({linkedStory.titleEn})
								</button>
							{/if}
						</div>
					{/if}

					{#if linkedMaterials.length > 0}
						<div class="drawer-materials-grid">
							{#each linkedMaterials as m (m.id)}
								<div class="drawer-mat-chip">
									<div style="min-width:0;flex:1;">
										<div class="drawer-mat-title" title={m.title}>
											{m.title}
										</div>
										<div style="font-size:11.5px;color:var(--ink-muted);">{m.type}</div>
									</div>
									<div style="display:flex;gap:4px;flex-shrink:0;align-items:center;">
										<button
											type="button"
											class="btn btn-xs btn-primary"
											onclick={() => ui.openModal({ kind: 'materialPreview', materialId: m.id })}
										>
											Read
										</button>
										<button
											type="button"
											class="icon-btn danger-hover"
											title="Unlink material"
											aria-label="Unlink {m.title}"
											style="padding:3px 5px;"
											onclick={() => lesson && void workspace.unlinkMaterialFromLesson(lesson.id, m.id)}
										>
											<Icon name="close" size={13} />
										</button>
									</div>
								</div>
							{/each}
						</div>
					{/if}

					<details class="help-details" style="margin-top:8px;">
						<summary>More practice tools &amp; attach study files</summary>
						<div class="drawer-tools-secondary" style="margin-top:10px;">
							{#each secondaryTools as tool (tool.key)}
								<button
									type="button"
									class="btn btn-xs"
									onclick={() => launchRoute(tool.href)}
								>
									{#if tool.icon}
										<Icon name={tool.icon} size={14} />
									{:else if tool.hanziIcon}
										<span lang="zh-CN" style="font-weight:700;">{tool.hanziIcon}</span>
									{/if}
									{tool.label}
								</button>
							{/each}
						</div>
						{#if availableToLink.length > 0}
							<div class="drawer-attach-row">
								<select
									class="select"
									bind:value={selectedMaterialToAttach}
									aria-label="Attach material from Study Vault"
								>
									<option value="">+ Attach handbook, note, or file from Study Vault…</option>
									{#each availableToLink as m (m.id)}
										<option value={m.id}>{m.title} ({m.type})</option>
									{/each}
								</select>
								<button
									type="button"
									class="btn btn-sm"
									style="flex-shrink:0;"
									disabled={!selectedMaterialToAttach}
									onclick={handleAttachMaterial}
								>
									Attach
								</button>
							</div>
						{/if}
					</details>
				</div>

				<!-- 3. Inline 5 Tones Audio Bar -->
				{#if lesson.showToneQuickBar}
					<div>
						<div class="section-kicker" style="margin-bottom:8px;">
							5 Tones Audio Bar (Tap Each Card &amp; Repeat Aloud)
						</div>
						<div class="drawer-tone-bar">
							{#each TONE_QUICK_ITEMS as item (item.t)}
								<button
									type="button"
									class="tone-cell-btn"
									aria-label="Play {item.t}: {item.py} ({item.zh})"
									onclick={() => speak(item.zh)}
								>
									<div class="tone-cell-pair">{item.t}</div>
									<div class="tone-cell-hanzi" lang="zh-CN">{item.zh}</div>
									<div class="tone-cell-pinyin">{item.py}</div>
									<div class="tone-cell-en">{item.desc}</div>
								</button>
							{/each}
						</div>
					</div>
				{/if}

				<!-- 4. Lesson Vocabulary Audio Cards -->
				{#if lessonVocab.length > 0}
					<div>
						<div
							style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"
						>
							<span class="section-kicker">Lesson Vocabulary Audio Cards ({lessonVocab.length})</span>
							<span style="font-size:11.5px;color:var(--ink-muted);">Normal · 0.6x Slow</span>
						</div>
						<div class="drawer-vocab-grid">
							{#each lessonVocab as v (v.id)}
								<div class="drawer-vocab-item">
									<div class="drawer-vocab-head">
										<span class="drawer-vocab-zh" lang="zh-CN">{v.hanzi}</span>
										<div class="speak-group">
											<button
												type="button"
												class="btn btn-xs"
												title="Listen normal speed"
												aria-label="Speak {v.hanzi}"
												onclick={() => speak(v.hanzi, false)}
											>
												<Icon name="volume" size={12} />
											</button>
											<button
												type="button"
												class="btn btn-xs"
												title="Listen slowly (0.6x)"
												aria-label="Speak {v.hanzi} slowly"
												onclick={() => speak(v.hanzi, true)}
											>
												0.6x
											</button>
										</div>
									</div>
									<div class="drawer-vocab-py">{v.pinyin}</div>
									<div class="drawer-vocab-en">{v.meaning}</div>
								</div>
							{/each}
						</div>
					</div>
				{/if}

				<!-- 5. Personal Study Notes -->
				<div>
					<div
						style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"
					>
						<label for="drawer-notes-input" class="section-kicker">
							Your Lesson Notes
						</label>
						<span style="font-size:11.5px;color:var(--ink-muted);" id="notes-save-indicator">
							{saveIndicator}
						</span>
					</div>
					<textarea
						class="textarea"
						id="drawer-notes-input"
						rows="4"
						placeholder={getNotesPlaceholder(lesson.phaseId)}
						value={draftNotes}
						oninput={handleNotesInput}
					></textarea>
				</div>

				<!-- 6. Lesson Completion & Next Step Navigation -->
				<div class="drawer-footer-nav">
					{#if prevLesson}
						<button
							type="button"
							class="btn btn-sm btn-ghost"
							onclick={() => prevLesson && switchLesson(prevLesson.id)}
						>
							<Icon name="arrowLeft" size={13} /> Previous
						</button>
					{:else}
						<span></span>
					{/if}
					<button type="button" class="btn btn-primary" onclick={() => void completeAndNext()}>
						{#if nextLesson}
							{lesson.status === 'completed' ? 'Next Lesson' : 'Complete & Next Lesson'}
							<Icon name="arrowRight" size={14} />
						{:else}
							<Icon name="check" size={14} /> Finish Lesson
						{/if}
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}
