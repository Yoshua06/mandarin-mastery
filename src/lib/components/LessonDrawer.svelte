<script lang="ts">
	import { goto } from '$app/navigation';
	import { onDestroy } from 'svelte';
	import { GRADED_STORIES } from '#lib/data/learning-content';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import type { LessonStatus } from '#lib/types/domain';
	import { countMarkdownCheckboxes, renderMarkdown } from '#lib/utils/markdown';
	import { speakMandarin } from '#lib/utils/speech';
	import { tagBadgeClass } from '#lib/utils/state-utils';
	import Icon, { type IconName } from './Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let drawerPanelEl: HTMLDivElement | undefined = $state();
	let previouslyFocusedEl: HTMLElement | null = null;

	let lesson = $derived(
		ui.activeDrawerLessonId
			? workspace.state.lessons.find((l) => l.id === ui.activeDrawerLessonId) || null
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
		if (notesDirty) return 'Saving...';
		if (!workspace.authUser) return 'Saved locally';
		if (workspace.syncStatus === 'offline') return 'Saved locally (offline)';
		if (workspace.syncStatus === 'syncing') return 'Syncing to Supabase...';
		if (workspace.syncStatus === 'error') return 'Saved locally (sync pending)';
		return 'Auto-saved to Supabase';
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
			queueMicrotask(() => drawerPanelEl?.focus());
		} else if (!lesson && loadedLessonId) {
			flushNotes();
			loadedLessonId = null;
			previouslyFocusedEl?.focus?.();
			previouslyFocusedEl = null;
		}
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

	function getNotesPlaceholder(phaseId: string): string {
		if (phaseId === 'phase-0')
			return 'Practice typing nihao, qingwen, xiexie, or jot down tricky tone pairs...';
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
		{ t: '1st (55)', zh: '妈', py: 'mā', desc: 'High flat' },
		{ t: '2nd (35)', zh: '麻', py: 'má', desc: 'Rising' },
		{ t: '3rd (21)', zh: '马', py: 'mǎ', desc: 'Low flat' },
		{ t: '4th (51)', zh: '骂', py: 'mà', desc: 'Sharp fall' },
		{ t: 'Neutral', zh: '吗', py: 'ma', desc: 'Light tap' }
	];
</script>

{#if lesson}
	<div
		class="drawer-overlay"
		id="drawer-overlay"
		role="presentation"
		onclick={(e) => {
			if (e.target === e.currentTarget) closeDrawer();
		}}
	>
		<div
			class="drawer-panel"
			id="drawer-panel"
			role="dialog"
			aria-modal="true"
			aria-label="Lesson workspace"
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
					<h2 style="margin:8px 0 4px;font-size:19px;line-height:1.3;">{lesson.title}</h2>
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

			<div class="drawer-body">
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
					<div style="display:flex;gap:6px;flex-wrap:wrap;">
						<button type="button" class="btn btn-sm btn-jade" onclick={handleLogTime}>
							+ Log {lesson.durationMin || 30}m
						</button>
						<button
							type="button"
							class="btn btn-sm"
							onclick={() => lesson && ui.openModal({ kind: 'lessonForm', existing: lesson })}
						>
							Edit
						</button>
						<button type="button" class="btn btn-sm btn-danger" onclick={handleDeleteLesson}>
							Delete
						</button>
					</div>
				</div>

				<!-- Recommended Tools & Handbooks -->
				<div>
					<div class="section-kicker accent" style="margin-bottom:8px;">
						Recommended Tools &amp; Handbooks
					</div>

					<div class="drawer-tools-primary">
						{#if linkedStory}
							<button
								type="button"
								class="btn btn-sm btn-primary"
								onclick={() => launchRoute(`/stories?story=${encodeURIComponent(linkedStory.id)}`)}
							>
								<Icon name="book" size={14} />
								Open Story: <span lang="zh-CN">{linkedStory.title}</span>
							</button>
						{/if}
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
					</div>

					<div class="drawer-tools-secondary">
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

					{#if linkedMaterials.length > 0}
						<div class="drawer-materials-grid">
							{#each linkedMaterials as m (m.id)}
								<div class="drawer-mat-chip">
									<div style="min-width:0;flex:1;">
										<div
											style="font-weight:650;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"
											title={m.title}
										>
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

					{#if availableToLink.length > 0}
						<div class="drawer-attach-row">
							<select
								class="select"
								bind:value={selectedMaterialToAttach}
								aria-label="Attach material from Vault"
							>
								<option value="">+ Attach handbook, note, or file from Vault...</option>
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
				</div>

				{#if lesson.guide}
					<div>
						<div
							style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;"
						>
							<span class="section-kicker">Lesson Guide (Check Off Steps)</span>
							{#if guideChecks.total > 0}
								<span
									class="badge {guideChecks.done === guideChecks.total ? 'badge-jade' : ''}"
									id="drawer-guide-progress"
								>
									{guideChecks.done}/{guideChecks.total} done
								</span>
							{/if}
						</div>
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

				{#if lesson.showToneQuickBar}
					<div>
						<div class="section-kicker" style="margin-bottom:8px;">
							Built-In Audio Practice: 4 Tones + Neutral (Click to Hear)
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

				<div>
					<div
						style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"
					>
						<label for="drawer-notes-input" class="section-kicker">
							Your Lesson Notes (Markdown)
						</label>
						<span style="font-size:11.5px;color:var(--ink-muted);" id="notes-save-indicator">
							{saveIndicator}
						</span>
					</div>
					<textarea
						class="textarea"
						id="drawer-notes-input"
						rows="5"
						placeholder={getNotesPlaceholder(lesson.phaseId)}
						value={draftNotes}
						oninput={handleNotesInput}
					></textarea>
				</div>
			</div>
		</div>
	</div>
{/if}
