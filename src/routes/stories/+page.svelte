<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onDestroy, untrack } from 'svelte';
	import { GRADED_STORIES, GRAMMAR_LIBRARY } from '#lib/data/learning-content';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import type { StoriesSubtab } from '#lib/types/domain';
	import {
		speakMandarin,
		speakMandarinSequence,
		stopMandarinSpeech
	} from '#lib/utils/speech';
	import { stableShuffle, tagBadgeClass, uid } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';
	import PageMeta from '#lib/components/PageMeta.svelte';
	import Term from '#lib/components/Term.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let showPinyin = $state(workspace.state.profile.showPinyinByDefault ?? true);
	let userToggledPinyin = $state(false);
	let showEnglish = $state(true);
	let slowMode = $state(false);
	let isPlayingFull = $state(false);
	let activeLineIdx = $state(-1);
	let quizAnswers = $state<Record<string, number>>({});

	let grammarSearch = $state('');
	let grammarPhaseFilter = $state('all');

	$effect(() => {
		if (workspace.hydrated && !userToggledPinyin) {
			showPinyin = workspace.state.profile.showPinyinByDefault ?? true;
		}
	});

	// The URL is the source of truth, so the open story or tab survives reload, Back and sharing
	let storyParam = $derived(page.url.searchParams.get('story'));
	let selectedStoryId = $derived(
		GRADED_STORIES.some((s) => s.id === storyParam) ? (storyParam as string) : GRADED_STORIES[0].id
	);
	let subtab = $derived<StoriesSubtab>(
		page.url.searchParams.get('tab') === 'grammar' ? 'grammar' : 'stories'
	);

	$effect(() => {
		const phaseParam = page.url.searchParams.get('phase');
		if (!phaseParam) return;
		const known = untrack(() => workspace.state.phases.some((p) => p.id === phaseParam));
		if (phaseParam === 'all' || known) grammarPhaseFilter = phaseParam;
	});

	function openTab(next: StoriesSubtab) {
		stopStoryPlayback();
		const query = next === 'grammar' ? '?tab=grammar' : `?story=${selectedStoryId}`;
		void goto(`/stories${query}`, { replace: true, reset: false });
	}

	onDestroy(() => {
		stopStoryPlayback();
	});

	let storyIdx = $derived(
		Math.max(
			0,
			GRADED_STORIES.findIndex((s) => s.id === selectedStoryId)
		)
	);
	let story = $derived(GRADED_STORIES[storyIdx] || GRADED_STORIES[0]);
	let nextStory = $derived(
		storyIdx < GRADED_STORIES.length - 1 ? GRADED_STORIES[storyIdx + 1] : null
	);
	let savedVocabHanzi = $derived(new Set(workspace.state.vocab.map((v) => v.hanzi)));
	let storyVocabItems = $derived(
		story.vocab.map((item) => ({
			item,
			isSaved: savedVocabHanzi.has(item.hanzi)
		}))
	);

	let quizAnsweredCount = $derived(
		story.quiz.filter((_, idx) => quizAnswers[`${story.id}-${idx}`] !== undefined).length
	);
	let quizCorrectCount = $derived(
		story.quiz.filter((q, idx) => quizAnswers[`${story.id}-${idx}`] === q.answer).length
	);

	let filteredGrammar = $derived.by(() => {
		const q = grammarSearch.trim().toLowerCase();
		const rawQ = grammarSearch.trim();
		return GRAMMAR_LIBRARY.filter((g) => {
			if (grammarPhaseFilter !== 'all' && g.phaseId !== grammarPhaseFilter) return false;
			if (!q) return true;
			return (
				g.title.toLowerCase().includes(q) ||
				g.formula.toLowerCase().includes(q) ||
				g.explanation.toLowerCase().includes(q) ||
				g.examples.some((ex) => ex.zh.includes(rawQ) || ex.en.toLowerCase().includes(q))
			);
		});
	});

	let hasGrammarFilter = $derived(Boolean(grammarSearch.trim() || grammarPhaseFilter !== 'all'));

	function stopStoryPlayback() {
		isPlayingFull = false;
		activeLineIdx = -1;
		stopMandarinSpeech();
	}

	function selectStory(id: string) {
		stopStoryPlayback();
		void goto(`/stories?story=${id}`, { replace: true, reset: false });
	}

	function speakLine(text: string, slow = false) {
		if (isPlayingFull) {
			isPlayingFull = false;
			activeLineIdx = -1;
		}
		const ok = speakMandarin(text, { slow });
		if (!ok) ui.showToast('Speech synthesis unavailable in this browser.', 'error');
	}

	function toggleFullStory() {
		if (isPlayingFull) {
			stopStoryPlayback();
			return;
		}
		isPlayingFull = true;
		activeLineIdx = 0;
		const ok = speakMandarinSequence(
			story.lines.map((l) => l.zh),
			{
				slow: slowMode,
				onLineStart: (idx) => {
					activeLineIdx = idx;
					const el = document.getElementById(`story-line-${idx}`);
					el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
				},
				onComplete: () => {
					isPlayingFull = false;
					activeLineIdx = -1;
				}
			}
		);
		if (!ok) {
			isPlayingFull = false;
			activeLineIdx = -1;
			ui.showToast('Speech synthesis unavailable in this browser.', 'error');
		}
	}

	async function saveStoryVocab(v: (typeof story.vocab)[number]) {
		if (workspace.state.vocab.some((existing) => existing.hanzi === v.hanzi)) return;
		const exampleLine = story.lines.find((l) => l.zh.includes(v.hanzi));
		await workspace.upsertVocab({
			id: uid('v'),
			hanzi: v.hanzi,
			pinyin: v.pinyin,
			tones: v.tones || '',
			meaning: v.meaning,
			category: v.category || story.tag || 'Everyday',
			phaseId: story.phaseId,
			example: exampleLine?.zh || '',
			exampleEn: exampleLine?.en || '',
			mastery: 0,
			nextReview: null
		});
		ui.showToast(`Saved "${v.hanzi}" to your Vocab Bank!`, 'success');
	}

	function resetStoryQuiz() {
		const next = { ...quizAnswers };
		story.quiz.forEach((_, idx) => {
			delete next[`${story.id}-${idx}`];
		});
		quizAnswers = next;
	}
</script>

<PageMeta
	title="Graded Chinese Stories &amp; Grammar · HanziPath"
	description="Read and listen to graded Chinese stories with Pinyin, English and line-by-line audio, plus a clear A1–C2 grammar handbook with examples."
/>

<div class="page-header">
	<div class="page-header-copy">
		<h1 class="page-title">Graded Stories &amp; Grammar</h1>
		<p class="page-subtitle">
			Level-matched <Term id="graded-story">graded stories</Term>, real-life dialogues, and
			<Term id="cefr">A1–C2</Term> grammar explanations — every line has built-in audio.
		</p>
	</div>
</div>

<div class="subtabs" role="tablist">
	<button
		type="button"
		role="tab"
		aria-selected={subtab === 'stories'}
		class="subtab {subtab === 'stories' ? 'active' : ''}"
		onclick={() => openTab('stories')}
	>
		<Icon name="book" size={14} /> Graded Stories &amp; Dialogues ({GRADED_STORIES.length})
	</button>
	<button
		type="button"
		role="tab"
		aria-selected={subtab === 'grammar'}
		class="subtab {subtab === 'grammar' ? 'active' : ''}"
		onclick={() => openTab('grammar')}
	>
		<Icon name="bookmark" size={14} /> Grammar Handbook ({GRAMMAR_LIBRARY.length} Units)
	</button>
</div>

{#if subtab === 'stories'}
	<div class="mobile-story-picker">
		<label for="mobile-story-select" class="section-kicker" style="display:block;margin-bottom:6px;">
			Select Graded Story ({GRADED_STORIES.length})
		</label>
		<select
			class="select"
			id="mobile-story-select"
			style="width:100%;"
			value={story.id}
			onchange={(e) => selectStory((e.currentTarget as HTMLSelectElement).value)}
		>
			{#each GRADED_STORIES as s (s.id)}
				<option value={s.id}>{s.level} · {s.title} — {s.titleEn}</option>
			{/each}
		</select>
	</div>

	<div class="story-layout">
		<div class="story-list" aria-label="Graded stories list">
			{#each GRADED_STORIES as s (s.id)}
				<button
					type="button"
					class="story-list-item {s.id === story.id ? 'active' : ''}"
					onclick={() => selectStory(s.id)}
				>
					<div style="display:flex;gap:5px;align-items:center;margin-bottom:4px;">
						<span class="badge badge-vermilion">{s.level}</span>
						<span class="badge {tagBadgeClass(s.tag)}">{s.tag}</span>
					</div>
					<div style="font-family:var(--font-hanzi);font-weight:700;font-size:15.5px;" lang="zh-CN">
						{s.title}
					</div>
					<div style="font-size:12px;color:var(--ink-secondary);margin-top:2px;">{s.titleEn}</div>
				</button>
			{/each}
		</div>

		<div class="card">
			<div
				style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid var(--border);margin-bottom:14px;"
			>
				<div style="flex:1 1 280px;min-width:0;">
					<div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap;">
						<span class="badge badge-vermilion">{story.level}</span>
						<span class="badge {tagBadgeClass(story.tag)}">{story.tag}</span>
					</div>
					<h2 style="margin:0;font-family:var(--font-hanzi);font-size:24px;" lang="zh-CN">
						{story.title}
					</h2>
					<div style="font-size:14px;color:var(--ink-secondary);margin-top:2px;font-weight:600;">
						{story.titleEn}
					</div>
					<p class="card-desc" style="margin-top:6px;">{story.summary}</p>
				</div>

				<div style="display:flex;gap:6px;flex-wrap:wrap;max-width:100%;">
					<button
						type="button"
						class="btn btn-sm {isPlayingFull ? 'btn-danger' : 'btn-primary'}"
						id="story-play-all-btn"
						onclick={toggleFullStory}
					>
						{#if isPlayingFull}
							<Icon name="stop" size={13} /> Stop Audio
						{:else}
							<Icon name="volume" size={14} /> Play Full Story
						{/if}
					</button>
					<button
						type="button"
						class="btn btn-sm {slowMode ? 'btn-primary' : ''}"
						title="Slow playback for full story"
						onclick={() => (slowMode = !slowMode)}
					>
						<Icon name="slow" size={13} /> {slowMode ? '0.6x' : '1.0x'}
					</button>
					<button
						type="button"
						class="btn btn-sm {showPinyin ? 'btn-jade' : ''}"
						onclick={() => {
							userToggledPinyin = true;
							showPinyin = !showPinyin;
						}}
					>
						Pinyin: {showPinyin ? 'ON' : 'OFF'}
					</button>
					<button
						type="button"
						class="btn btn-sm {showEnglish ? 'btn-jade' : ''}"
						onclick={() => (showEnglish = !showEnglish)}
					>
						English: {showEnglish ? 'ON' : 'OFF'}
					</button>
				</div>
			</div>

			<div class="callout" style="margin-bottom:14px;">
				<strong>How to study this story:</strong> Listen once with Pinyin &amp; English ON, then
				toggle <strong>Pinyin OFF</strong> on your second read to practice reading real characters.
			</div>

			<div>
				{#each story.lines as line, idx (idx)}
					<div
						class="story-line {isPlayingFull && activeLineIdx === idx ? 'speaking' : ''}"
						id="story-line-{idx}"
					>
						<div style="min-width:0;flex:1;">
							<div class="story-speaker">{line.speaker}</div>
							<div class="story-zh" lang="zh-CN">{line.zh}</div>
							{#if showPinyin}
								<div class="story-py">{line.py}</div>
							{/if}
							{#if showEnglish}
								<div class="story-en">{line.en}</div>
							{/if}
						</div>
						<div class="speak-group" style="flex-shrink:0;">
							<button
								type="button"
								class="btn btn-xs"
								title="Listen normal speed"
								aria-label="Speak line {idx + 1}"
								onclick={() => speakLine(line.zh, false)}
							>
								<Icon name="volume" size={13} />
							</button>
							<button
								type="button"
								class="btn btn-xs"
								title="Listen slowly (0.6x)"
								aria-label="Speak line {idx + 1} slowly"
								onclick={() => speakLine(line.zh, true)}
							>
								0.6x
							</button>
						</div>
					</div>
				{/each}
			</div>

			<div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);">
				<div class="section-kicker" style="margin-bottom:8px;">
					Key Story Vocabulary (Save to Vocab Bank)
				</div>
				<div class="drawer-vocab-grid">
					{#each storyVocabItems as { item: v, isSaved } (v.hanzi)}
						<div class="drawer-vocab-item">
							<div class="drawer-vocab-head">
								<span class="drawer-vocab-zh" lang="zh-CN">{v.hanzi}</span>
								<div class="speak-group">
									<button
										type="button"
										class="btn btn-xs"
										aria-label="Speak {v.hanzi}"
										onclick={() => speakLine(v.hanzi, false)}
									>
										<Icon name="volume" size={12} />
									</button>
									<button
										type="button"
										class="btn btn-xs {isSaved ? 'btn-jade' : 'btn-primary'}"
										disabled={isSaved}
										onclick={() => void saveStoryVocab(v)}
									>
										{isSaved ? 'Saved' : '+ Save'}
									</button>
								</div>
							</div>
							<div class="drawer-vocab-py">{v.pinyin}</div>
							<div class="drawer-vocab-en">{v.meaning}</div>
						</div>
					{/each}
				</div>
			</div>

			<div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border);">
				<div
					style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;"
				>
					<span class="section-kicker">Comprehension Check</span>
					{#if quizAnsweredCount > 0}
						<div style="display:flex;align-items:center;gap:8px;">
							<span
								class="badge {quizCorrectCount === story.quiz.length ? 'badge-jade' : 'badge-gold'}"
							>
								{quizCorrectCount}/{story.quiz.length} Correct
							</span>
							<button type="button" class="btn btn-xs btn-ghost" onclick={resetStoryQuiz}>
								Reset
							</button>
						</div>
					{/if}
				</div>

				{#each story.quiz as qItem, qIdx (qIdx)}
					<div
						style="background:var(--bg-subtle);padding:12px 14px;border-radius:var(--radius-sm);margin-bottom:10px;"
					>
						<div style="font-weight:650;font-size:13.5px;margin-bottom:8px;">
							{qIdx + 1}. {qItem.q}
						</div>
						<div style="display:flex;gap:8px;flex-wrap:wrap;">
							{#each stableShuffle(qItem.options, `${story.id}-${qIdx}`) as { item: opt, index: optIdx } (optIdx)}
								<button
									type="button"
									class="quiz-choice-btn {quizAnswers[`${story.id}-${qIdx}`] !== undefined
										? optIdx === qItem.answer
											? 'correct'
											: optIdx === quizAnswers[`${story.id}-${qIdx}`]
												? 'wrong'
												: ''
										: ''}"
									style="padding:7px 12px;font-size:13px;"
									onclick={() => {
										quizAnswers = { ...quizAnswers, [`${story.id}-${qIdx}`]: optIdx };
									}}
								>
									{opt}
								</button>
							{/each}
						</div>
					</div>
				{/each}
			</div>

			{#if nextStory}
				<div
					style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;"
				>
					<button
						type="button"
						class="btn btn-primary btn-sm"
						onclick={() => nextStory && selectStory(nextStory.id)}
					>
						Next Story: <span lang="zh-CN">{nextStory.title}</span> ({nextStory.titleEn})
						<Icon name="arrowRight" size={13} />
					</button>
				</div>
			{/if}
		</div>
	</div>
{:else}
	<div class="filter-bar">
		<input
			type="search"
			class="input search-input"
			id="grammar-search"
			placeholder="Search grammar (e.g., 把, 了, 就, 书面语)..."
			bind:value={grammarSearch}
			aria-label="Search grammar units"
		/>
		<select
			class="select"
			id="grammar-phase-filter"
			bind:value={grammarPhaseFilter}
			aria-label="Filter grammar by phase"
		>
			<option value="all">All Phases (A1–C2)</option>
			{#each workspace.state.phases as p (p.id)}
				<option value={p.id}>{p.code} ({p.hsk})</option>
			{/each}
		</select>
	</div>

	<div class="results-meta-bar">
		<span>Showing {filteredGrammar.length} of {GRAMMAR_LIBRARY.length} grammar units</span>
		{#if hasGrammarFilter}
			<button
				type="button"
				class="btn btn-xs btn-ghost"
				onclick={() => {
					grammarSearch = '';
					grammarPhaseFilter = 'all';
				}}
			>
				Clear filters
			</button>
		{/if}
	</div>

	{#if filteredGrammar.length === 0}
		<div class="empty-state">
			No grammar units match "{grammarSearch}". Try searching for 把, 了, 就, or switch to All
			Phases.
		</div>
	{:else}
		{#each filteredGrammar as g (g.id)}
			<article class="grammar-card">
				<div class="card-header-row" style="align-items:center;">
					<h3 style="margin:0;font-size:17px;">{g.title}</h3>
					<span class="badge badge-vermilion card-header-action">{g.level}</span>
				</div>
				<div class="grammar-formula">{g.formula}</div>
				<p style="margin:6px 0 10px;color:var(--ink-secondary);font-size:13.5px;">{g.explanation}</p>
				<div class="callout" style="margin-bottom:12px;">
					<strong>Watch Out:</strong>
					{g.mistake}
				</div>
				<div style="display:flex;flex-direction:column;gap:7px;">
					{#each g.examples as ex, idx (idx)}
						<div class="log-row">
							<div style="min-width:0;">
								<div style="font-family:var(--font-hanzi);font-size:16px;font-weight:600;" lang="zh-CN">
									{ex.zh}
								</div>
								<div style="font-size:12.5px;color:var(--accent);">{ex.py}</div>
								<div style="font-size:12.5px;color:var(--ink-secondary);">{ex.en}</div>
							</div>
							<div class="speak-group" style="flex-shrink:0;">
								<button
									type="button"
									class="btn btn-xs"
									aria-label="Speak example"
									onclick={() => speakLine(ex.zh, false)}
								>
									<Icon name="volume" size={12} />
								</button>
								<button
									type="button"
									class="btn btn-xs"
									aria-label="Speak example slowly"
									onclick={() => speakLine(ex.zh, true)}
								>
									0.6x
								</button>
							</div>
						</div>
					{/each}
				</div>
			</article>
		{/each}
	{/if}
{/if}
