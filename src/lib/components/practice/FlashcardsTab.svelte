<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { speakMandarin } from '#lib/utils/speech';
	import type { VocabItem } from '#lib/types/domain';
	import {
		buildReviewQueue,
		formatInterval,
		isNewCard,
		NEW_CARDS_PER_DAY,
		nextDueAt,
		scheduleReview,
		type SrsRating
	} from '#lib/utils/srs';
	import { shuffleArray } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	const RATINGS: Array<{ key: string; rating: SrsRating; label: string; cls: string }> = [
		{ key: '1', rating: 'again', label: 'Again', cls: 'btn-danger' },
		{ key: '2', rating: 'hard', label: 'Hard', cls: '' },
		{ key: '3', rating: 'good', label: 'Good', cls: 'btn-jade' },
		{ key: '4', rating: 'easy', label: 'Easy', cls: '' }
	];
	/** How many cards later a forgotten word comes back within the same session. */
	const REQUEUE_GAP = 4;

	let deckFilter = $state('today');
	let index = $state(0);
	let flipped = $state(false);
	let showFrontPinyin = $state(workspace.state.profile.activePhaseId === 'phase-0');
	let userToggledFrontPinyin = $state(false);
	let shuffledOrder = $state<string[] | null>(null);

	// Today's Review is a fixed session queue: cards leave when learned and return when forgotten.
	let session = $state<string[]>([]);
	let sessionReady = $state(false);
	let reviewedCount = $state(0);

	let isToday = $derived(deckFilter === 'today');
	let categories = $derived([...new Set(workspace.state.vocab.map((v) => v.category))].sort());

	$effect(() => {
		if (workspace.hydrated && !userToggledFrontPinyin) {
			showFrontPinyin = workspace.state.profile.activePhaseId === 'phase-0';
		}
	});

	$effect(() => {
		if (workspace.hydrated && !sessionReady) untrack(startSession);
	});

	function startSession() {
		const { due, fresh } = workspace.reviewQueue;
		session = [...due, ...fresh].map((v) => v.id);
		sessionReady = true;
		flipped = false;
	}

	function learnMore() {
		workspace.allowMoreNewCards();
		reviewedCount = 0;
		startSession();
	}

	let vocabById = $derived(new Map(workspace.state.vocab.map((v) => [v.id, v])));

	let deck = $derived.by(() => {
		if (isToday) {
			return session.map((id) => vocabById.get(id)).filter((v): v is VocabItem => Boolean(v));
		}
		const base = workspace.state.vocab.filter(
			(v) => deckFilter === 'all' || v.category === deckFilter
		);
		if (!shuffledOrder) return base;
		const orderIndex = new Map(shuffledOrder.map((id, i) => [id, i]));
		return [...base].sort(
			(a, b) => (orderIndex.get(a.id) ?? 99999) - (orderIndex.get(b.id) ?? 99999)
		);
	});

	let safeIndex = $derived(
		isToday || deck.length === 0 ? 0 : ((index % deck.length) + deck.length) % deck.length
	);
	let card = $derived(deck[safeIndex] || null);
	let previews = $derived(
		card
			? RATINGS.map((r) => ({
					...r,
					interval: formatInterval(scheduleReview(card, r.rating).intervalDays)
				}))
			: []
	);

	let moreNewAvailable = $derived(
		buildReviewQueue(
			workspace.state.vocab,
			workspace.state.phases,
			workspace.state.profile.activePhaseId,
			NEW_CARDS_PER_DAY,
			workspace.clock
		).fresh.length
	);
	let nextDue = $derived.by(() => {
		const iso = nextDueAt(workspace.state.vocab, workspace.clock);
		if (!iso) return '';
		const minutes = Math.max(1, Math.round((Date.parse(iso) - workspace.clock) / 60_000));
		if (minutes < 60) return `in ${minutes} min`;
		if (minutes < 60 * 24) return `in ${Math.round(minutes / 60)} h`;
		const days = Math.round(minutes / 1440);
		return days === 1 ? 'tomorrow' : `in ${days} days`;
	});

	function play(text: string, slow = false) {
		const ok = speakMandarin(text, { slow });
		if (!ok) ui.showToast('Speech synthesis unavailable in this browser.', 'error');
	}

	function flipCard() {
		if (!card) return;
		flipped = !flipped;
		if (flipped) play(card.hanzi);
	}

	function toggleShuffle() {
		if (shuffledOrder) {
			shuffledOrder = null;
		} else {
			shuffledOrder = shuffleArray(workspace.state.vocab.map((v) => v.id));
		}
		index = 0;
		flipped = false;
	}

	async function rateCurrentCard(rating: SrsRating) {
		const current = card;
		if (!current) return;
		flipped = false;
		if (isToday) {
			const rest = session.filter((id) => id !== current.id);
			if (rating === 'again') rest.splice(Math.min(REQUEUE_GAP, rest.length), 0, current.id);
			else reviewedCount += 1;
			session = rest;
		} else {
			index = safeIndex + 1;
		}
		await workspace.rateVocabCard(current.id, rating);
	}

	function step(delta: number) {
		flipped = false;
		index = safeIndex + delta;
	}

	onMount(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			if (ui.hasOpenOverlay) return;
			const tag = (document.activeElement as HTMLElement | null)?.tagName;
			if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

			if (e.code === 'Space') {
				// Let a focused button or link keep its native Space behaviour
				if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return;
				e.preventDefault();
				flipCard();
			} else if (flipped) {
				const match = RATINGS.find((r) => r.key === e.key);
				if (!match) return;
				e.preventDefault();
				void rateCurrentCard(match.rating);
			}
		};
		document.addEventListener('keydown', onKeyDown);
		return () => document.removeEventListener('keydown', onKeyDown);
	});
</script>

<div class="filter-bar" style="justify-content:center;">
	<select
		class="select"
		aria-label="Select flashcard deck"
		value={deckFilter}
		onchange={(e) => {
			deckFilter = (e.currentTarget as HTMLSelectElement).value;
			if (deckFilter === 'today') startSession();
			index = 0;
			flipped = false;
		}}
	>
		<option value="today">Today’s Review ({workspace.reviewCount})</option>
		<option value="all">Browse: All Words ({workspace.state.vocab.length})</option>
		{#each categories as cat (cat)}
			<option value={cat}>Browse: {cat}</option>
		{/each}
	</select>
	<button
		type="button"
		class="btn btn-sm {showFrontPinyin ? 'btn-primary' : ''}"
		onclick={() => {
			userToggledFrontPinyin = true;
			showFrontPinyin = !showFrontPinyin;
		}}
	>
		Front Pinyin: {showFrontPinyin ? 'ON' : 'OFF'}
	</button>
	{#if !isToday}
		<button
			type="button"
			class="btn btn-sm {shuffledOrder ? 'btn-primary' : ''}"
			onclick={toggleShuffle}
		>
			<Icon name="shuffle" size={13} /> {shuffledOrder ? 'Shuffled' : 'Shuffle'}
		</button>
	{/if}
</div>

{#if !card && isToday}
	<div class="empty-state" role="status">
		{#if !workspace.hydrated}
			Loading your cards…
		{:else}
			<strong>{reviewedCount > 0 ? 'Done for today!' : 'Nothing due right now.'}</strong><br />
			{#if reviewedCount > 0}
				You reviewed {reviewedCount} {reviewedCount === 1 ? 'word' : 'words'}.
			{/if}
			{#if nextDue}Next review {nextDue}.{/if}
			<div class="flashcard-actions">
				{#if moreNewAvailable > 0}
					<button type="button" class="btn btn-primary" onclick={learnMore}>
						Learn {moreNewAvailable} more new {moreNewAvailable === 1 ? 'word' : 'words'}
					</button>
				{/if}
				<a class="btn" href="/stories">Read a story</a>
			</div>
		{/if}
	</div>
{:else if !card}
	<div class="empty-state">No words in this deck yet.</div>
{:else}
	<div class="flashcard-wrap">
		<div class="flashcard-meta">
			<span style="display:inline-flex;align-items:center;gap:8px;">
				<span>
					{#if isToday}
						{deck.length} left · {isNewCard(card) ? 'New word' : 'Review'}
					{:else}
						Card {safeIndex + 1} of {deck.length} · {card.category}
					{/if}
				</span>
				<span class="mastery-dots" title="Mastery level {card.mastery || 0}/3">
					<span class="mastery-dot {(card.mastery || 0) >= 1 ? 'filled' : ''}"></span>
					<span class="mastery-dot {(card.mastery || 0) >= 2 ? 'filled' : ''}"></span>
					<span class="mastery-dot {(card.mastery || 0) >= 3 ? 'filled' : ''}"></span>
				</span>
			</span>
			<span class="keyboard-hint">Space = flip · 1–4 = rate</span>
		</div>

		<div
			class="flashcard"
			id="flashcard-surface"
			role="button"
			tabindex="0"
			aria-label="Flip flashcard"
			onclick={flipCard}
			onkeydown={(e) => {
				if (e.key === 'Enter' && e.target === e.currentTarget) flipCard();
			}}
		>
			<div class="flashcard-hanzi" lang="zh-CN">{card.hanzi}</div>
			{#if showFrontPinyin || flipped}
				<div class="flashcard-pinyin">
					{card.pinyin}
					{#if card.tones}· Tones {card.tones}{/if}
				</div>
			{/if}

			{#if flipped}
				<div class="flashcard-meaning">{card.meaning}</div>
				{#if card.example}
					<div class="vocab-example" style="margin-top:16px;max-width:440px;width:100%;">
						<div class="vocab-example-zh" lang="zh-CN">{card.example}</div>
						<div class="vocab-example-en">{card.exampleEn || ''}</div>
					</div>
				{/if}
				<div class="speak-group" style="margin-top:14px;">
					<button
						type="button"
						class="btn btn-sm"
						onclick={(e) => {
							e.stopPropagation();
							card && play(card.hanzi, false);
						}}
					>
						<Icon name="volume" size={13} /> Word
					</button>
					<button
						type="button"
						class="btn btn-sm"
						onclick={(e) => {
							e.stopPropagation();
							card && play(card.hanzi, true);
						}}
					>
						<Icon name="slow" size={13} /> Slow
					</button>
					{#if card.example}
						<button
							type="button"
							class="btn btn-sm"
							onclick={(e) => {
								e.stopPropagation();
								card && play(card.example, false);
							}}
						>
							<Icon name="volume" size={13} /> Sentence
						</button>
					{/if}
				</div>
			{:else}
				<div class="speak-group" style="margin-top:14px;">
					<button
						type="button"
						class="btn btn-sm"
						onclick={(e) => {
							e.stopPropagation();
							card && play(card.hanzi, false);
						}}
					>
						<Icon name="volume" size={13} /> Listen
					</button>
					<button
						type="button"
						class="btn btn-sm"
						onclick={(e) => {
							e.stopPropagation();
							card && play(card.hanzi, true);
						}}
					>
						<Icon name="slow" size={13} /> 0.6x
					</button>
				</div>
				<div style="margin-top:14px;font-size:13px;color:var(--ink-muted);">
					Tap card or press Space to check the meaning
				</div>
			{/if}
		</div>

		<div class="flashcard-actions">
			{#if !isToday}
				<button
					type="button"
					class="btn btn-sm btn-ghost"
					aria-label="Previous card"
					onclick={() => step(-1)}
				>
					<Icon name="arrowLeft" size={14} />
				</button>
			{/if}

			{#if flipped}
				{#each previews as p (p.rating)}
					<button
						type="button"
						class="btn rating-btn {p.cls}"
						onclick={() => void rateCurrentCard(p.rating)}
					>
						<span>{p.label}</span>
						<small>{p.interval}</small>
					</button>
				{/each}
			{:else}
				<button
					type="button"
					class="btn btn-primary"
					onclick={() => {
						flipped = true;
						if (card) play(card.hanzi);
					}}
				>
					Show answer
				</button>
			{/if}

			{#if !isToday}
				<button
					type="button"
					class="btn btn-sm btn-ghost"
					aria-label="Next card"
					onclick={() => step(1)}
				>
					<Icon name="arrowRight" size={14} />
				</button>
			{/if}
		</div>

		<p class="card-desc" style="text-align:center;margin-top:10px;font-size:12px;">
			Rate honestly: words you know come back after longer and longer gaps, words you forget return
			in a few minutes.
		</p>
	</div>
{/if}
