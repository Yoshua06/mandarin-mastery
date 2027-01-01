<script lang="ts">
	import { onMount } from 'svelte';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { speakMandarin } from '#lib/utils/speech';
	import { isVocabDueForPractice, shuffleArray } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let deckFilter = $state('all');
	let index = $state(0);
	let flipped = $state(false);
	let showFrontPinyin = $state(workspace.state.profile.activePhaseId === 'phase-0');
	let userToggledFrontPinyin = $state(false);
	let shuffledOrder = $state<string[] | null>(null);

	$effect(() => {
		if (workspace.hydrated && !userToggledFrontPinyin) {
			showFrontPinyin = workspace.state.profile.activePhaseId === 'phase-0';
		}
	});

	let needsPracticeCount = $derived.by(() => {
		const nowIso = new Date().toISOString();
		return workspace.state.vocab.filter((v) => isVocabDueForPractice(v, nowIso)).length;
	});

	let deck = $derived.by(() => {
		const nowIso = new Date().toISOString();
		const base = workspace.state.vocab.filter((v) => {
			if (deckFilter === 'all') return true;
			if (deckFilter === 'needs_practice') {
				return isVocabDueForPractice(v, nowIso);
			}
			return v.category === deckFilter;
		});
		if (!shuffledOrder) return base;
		const orderIndex = new Map(shuffledOrder.map((id, i) => [id, i]));
		return [...base].sort(
			(a, b) => (orderIndex.get(a.id) ?? 99999) - (orderIndex.get(b.id) ?? 99999)
		);
	});

	let safeIndex = $derived(deck.length === 0 ? 0 : ((index % deck.length) + deck.length) % deck.length);
	let card = $derived(deck[safeIndex] || null);
	let nextMasteredLevel = $derived(card && (card.mastery || 0) >= 2 ? 3 : 2);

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

	async function rateCurrentCard(newMastery: number) {
		const current = card;
		if (!current) return;
		await workspace.rateVocabCard(current.id, newMastery);
		const remains = deck.some((c) => c.id === current.id);
		flipped = false;
		if (deck.length === 0) {
			index = 0;
		} else if (remains) {
			index = (safeIndex + 1) % deck.length;
		} else {
			index = safeIndex % deck.length;
		}
	}

	onMount(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			if (ui.hasOpenOverlay) return;
			const tag = (document.activeElement as HTMLElement | null)?.tagName;
			if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

			if (e.code === 'Space') {
				e.preventDefault();
				flipCard();
			} else if (flipped && ['1', '2', '3'].includes(e.key)) {
				e.preventDefault();
				const rating = e.key === '3' ? nextMasteredLevel : Number(e.key) - 1;
				void rateCurrentCard(rating);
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
			index = 0;
			flipped = false;
		}}
	>
		<option value="all">All Words ({workspace.state.vocab.length})</option>
		<option value="needs_practice">Needs Practice ({needsPracticeCount})</option>
		<option value="Everyday">Everyday</option>
		<option value="Travel">Travel</option>
		<option value="Work">Work</option>
		<option value="Business/Tech">Business/Tech</option>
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
	<button
		type="button"
		class="btn btn-sm {shuffledOrder ? 'btn-primary' : ''}"
		onclick={toggleShuffle}
	>
		<Icon name="shuffle" size={13} /> {shuffledOrder ? 'Shuffled' : 'Shuffle'}
	</button>
</div>

{#if !card}
	<div class="empty-state">
		All cards in this deck are mastered! Switch to <strong>All Words</strong> to review everything.
	</div>
{:else}
	<div class="flashcard-wrap">
		<div class="flashcard-meta">
			<span style="display:inline-flex;align-items:center;gap:8px;">
				<span>Card {safeIndex + 1} of {deck.length} · {card.category}</span>
				<span class="mastery-dots" title="Mastery level {card.mastery || 0}/3">
					<span class="mastery-dot {(card.mastery || 0) >= 1 ? 'filled' : ''}"></span>
					<span class="mastery-dot {(card.mastery || 0) >= 2 ? 'filled' : ''}"></span>
					<span class="mastery-dot {(card.mastery || 0) >= 3 ? 'filled' : ''}"></span>
				</span>
			</span>
			<span>Shortcuts: Space = flip · 1 / 2 / 3 = rate</span>
		</div>

		<div
			class="flashcard"
			id="flashcard-surface"
			role="button"
			tabindex="0"
			aria-label="Flip flashcard"
			onclick={flipCard}
			onkeydown={(e) => {
				if (e.key === 'Enter') flipCard();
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
			<button
				type="button"
				class="btn btn-sm btn-ghost"
				aria-label="Previous card"
				onclick={() => {
					flipped = false;
					index = (safeIndex - 1 + deck.length) % Math.max(1, deck.length);
				}}
			>
				<Icon name="arrowLeft" size={14} />
			</button>

			{#if flipped}
				<button type="button" class="btn btn-danger" onclick={() => void rateCurrentCard(0)}>
					1 · Again
				</button>
				<button type="button" class="btn" onclick={() => void rateCurrentCard(1)}>
					2 · Learning (+1d)
				</button>
				<button
					type="button"
					class="btn btn-jade"
					onclick={() => void rateCurrentCard(nextMasteredLevel)}
				>
					{nextMasteredLevel === 3 ? '3 · Easy (+10d)' : '3 · Mastered (+4d)'}
				</button>
			{:else}
				<button
					type="button"
					class="btn btn-primary"
					onclick={() => {
						flipped = true;
						if (card) play(card.hanzi);
					}}
				>
					Reveal Answer (Space)
				</button>
			{/if}

			<button
				type="button"
				class="btn btn-sm btn-ghost"
				aria-label="Next card"
				onclick={() => {
					flipped = false;
					index = (safeIndex + 1) % Math.max(1, deck.length);
				}}
			>
				<Icon name="arrowRight" size={14} />
			</button>
		</div>

		<p class="card-desc" style="text-align:center;margin-top:10px;font-size:12px;">
			Cards you rate <strong>Again</strong> return soon; cards rated <strong>Mastered</strong> return
			after 4–10 days so you remember them long-term.
		</p>
	</div>
{/if}
