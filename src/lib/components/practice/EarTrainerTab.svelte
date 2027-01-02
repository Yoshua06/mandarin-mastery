<script lang="ts">
	import { onMount } from 'svelte';
	import { EAR_TRAINER_MODES } from '#lib/data/learning-content';
	import { TONE_PAIR_MATRIX } from '#lib/data/seed-data';
	import { getUi } from '#lib/stores/context.svelte';
	import type { EarTrainerItem } from '#lib/types/domain';
	import { isSpeechSupported, speakMandarin } from '#lib/utils/speech';
	import { shuffleArray } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const ui = getUi();

	type EarMode = 'single_tones' | 'tone_pairs' | 'pinyin_traps';

	let earMode = $state<EarMode>('single_tones');
	// Deterministic initial item avoids SSR/client hydration mismatch; randomized on client mount
	let currentItem = $state<EarTrainerItem | null>(EAR_TRAINER_MODES.single_tones[0] || null);
	let answered = $state<string | null>(null);
	let stats = $state({ correct: 0, total: 0, streak: 0 });
	let toneSlowMode = $state(false);

	function pickNextItem(mode: EarMode, prevZh?: string): EarTrainerItem {
		if (mode === 'single_tones') {
			const pool = EAR_TRAINER_MODES.single_tones.filter((i) => i.zh !== prevZh);
			const source = pool.length ? pool : EAR_TRAINER_MODES.single_tones;
			return source[Math.floor(Math.random() * source.length)];
		}
		if (mode === 'pinyin_traps') {
			const pool = EAR_TRAINER_MODES.pinyin_traps.filter((i) => i.zh !== prevZh);
			const source = pool.length ? pool : EAR_TRAINER_MODES.pinyin_traps;
			return source[Math.floor(Math.random() * source.length)];
		}
		const flat = TONE_PAIR_MATRIX.flat();
		const candidates = flat.filter((i) => i.hanzi !== prevZh);
		const source = candidates.length ? candidates : flat;
		const pick = source[Math.floor(Math.random() * source.length)];
		// Tone sandhi makes 3+3 sound exactly like 2+3, so the two can never compete as answers
		const sound = (pair: string) => pair.replace(/^3\+3.*$/, '2+3');
		const distractorPool = shuffleArray(flat.filter((c) => sound(c.pair) !== sound(pick.pair)));
		const distractors: string[] = [];
		for (const cand of distractorPool) {
			if (!distractors.some((d) => sound(d) === sound(cand.pair))) {
				distractors.push(cand.pair);
				if (distractors.length === 3) break;
			}
		}
		const choices = shuffleArray([pick.pair, ...distractors]);
		return { zh: pick.hanzi, py: pick.pinyin, answer: pick.pair, choices, meaning: pick.meaning };
	}

	let choices = $derived.by(() => {
		if (earMode === 'single_tones') {
			return [
				{ val: '1', text: '1st Tone', sub: 'ˉ High & flat' },
				{ val: '2', text: '2nd Tone', sub: 'ˊ Rising' },
				{ val: '3', text: '3rd Tone', sub: 'ˇ Low & soft' },
				{ val: '4', text: '4th Tone', sub: 'ˋ Sharp drop' }
			];
		}
		return (currentItem?.choices || []).map((c) => ({ val: c, text: c, sub: '' }));
	});

	let acc = $derived(stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0);

	function play(text: string, slow = false) {
		const ok = speakMandarin(text, { slow });
		if (!ok) ui.showToast('Speech synthesis unavailable in this browser.', 'error');
	}

	function switchMode(mode: EarMode) {
		earMode = mode;
		answered = null;
		currentItem = pickNextItem(mode, currentItem?.zh);
		if (currentItem) play(currentItem.zh);
	}

	function answerQuestion(val: string) {
		if (answered !== null || !currentItem) return;
		answered = val;
		stats.total += 1;
		if (val === currentItem.answer) {
			stats.correct += 1;
			stats.streak += 1;
		} else {
			stats.streak = 0;
		}
	}

	function nextQuestion() {
		answered = null;
		currentItem = pickNextItem(earMode, currentItem?.zh);
		if (currentItem) play(currentItem.zh);
	}

	onMount(() => {
		currentItem = pickNextItem(earMode);

		const onKeyDown = (e: KeyboardEvent) => {
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			if (ui.hasOpenOverlay) return;
			const tag = (document.activeElement as HTMLElement | null)?.tagName;
			if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

			if (e.key.toLowerCase() === 'r' && currentItem) {
				e.preventDefault();
				play(currentItem.zh);
			} else if (answered === null && ['1', '2', '3', '4'].includes(e.key)) {
				const choice = choices[Number(e.key) - 1];
				if (choice) {
					e.preventDefault();
					answerQuestion(choice.val);
				}
			} else if (answered !== null && e.key === 'Enter') {
				e.preventDefault();
				nextQuestion();
			}
		};
		document.addEventListener('keydown', onKeyDown);
		return () => document.removeEventListener('keydown', onKeyDown);
	});
</script>

{#if currentItem}
	<div class="quiz-box" style="margin-bottom:20px;">
		<div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin-bottom:14px;">
			<button
				type="button"
				class="btn btn-sm {earMode === 'single_tones' ? 'btn-primary' : ''}"
				onclick={() => switchMode('single_tones')}
			>
				Single 4 Tones
			</button>
			<button
				type="button"
				class="btn btn-sm {earMode === 'tone_pairs' ? 'btn-primary' : ''}"
				onclick={() => switchMode('tone_pairs')}
			>
				20 Tone Pairs
			</button>
			<button
				type="button"
				class="btn btn-sm {earMode === 'pinyin_traps' ? 'btn-primary' : ''}"
				onclick={() => switchMode('pinyin_traps')}
			>
				Pinyin Traps (j/zh/z · ü)
			</button>
		</div>

		<div
			style="display:flex;justify-content:center;align-items:center;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--ink-secondary);margin-bottom:14px;"
		>
			<span>Accuracy: <strong>{acc}%</strong> ({stats.correct}/{stats.total})</span>
			<span>Streak: <strong>{stats.streak}</strong></span>
			{#if stats.total > 0}
				<button
					type="button"
					class="btn btn-xs btn-ghost"
					onclick={() => (stats = { correct: 0, total: 0, streak: 0 })}
				>
					Reset
				</button>
			{/if}
		</div>

		<div style="display:flex;justify-content:center;gap:10px;margin:14px 0;flex-wrap:wrap;">
			<button
				type="button"
				class="btn btn-primary"
				style="padding:11px 22px;font-size:15px;"
				onclick={() => currentItem && play(currentItem.zh, false)}
			>
				<Icon name="volume" size={16} /> Play Blind Audio
			</button>
			<button
				type="button"
				class="btn"
				onclick={() => currentItem && play(currentItem.zh, true)}
			>
				<Icon name="slow" size={15} /> Slow (0.6x)
			</button>
		</div>

		{#if answered}
			<div
				style="margin:12px 0;padding:11px 14px;border-radius:var(--radius-sm);background:var(--bg-subtle);"
			>
				<span
					style="font-family:var(--font-hanzi);font-size:24px;font-weight:700;margin-right:8px;"
					lang="zh-CN"
				>
					{currentItem.zh}
				</span>
				<strong style="color:var(--accent);">{currentItem.py}</strong> — {currentItem.meaning}
			</div>
		{:else}
			<div style="font-size:12.5px;color:var(--ink-muted);margin:10px 0;">
				Listen first, then choose what you heard · Shortcuts: <code>R</code> replay ·
				<code>1–{choices.length}</code> answer
			</div>
		{/if}

		<div class="quiz-choices">
			{#each choices as c, idx (c.val)}
				<button
					type="button"
					class="quiz-choice-btn {answered !== null
						? c.val === currentItem.answer
							? 'correct'
							: c.val === answered
								? 'wrong'
								: ''
						: ''}"
					disabled={answered !== null}
					onclick={() => answerQuestion(c.val)}
				>
					<span class="quiz-choice-main">
						<span class="quiz-key-badge">{idx + 1}</span>
						<span>{c.text}</span>
					</span>
					{#if c.sub}
						<span class="quiz-choice-sub">{c.sub}</span>
					{/if}
				</button>
			{/each}
		</div>

		{#if answered !== null}
			<div style="margin-top:16px;">
				<button type="button" class="btn btn-primary" onclick={nextQuestion}>
					Next Question (Enter) <Icon name="arrowRight" size={14} />
				</button>
			</div>
		{/if}
	</div>
{/if}

<div class="card">
	<div class="card-header-row" style="margin-bottom:12px;align-items:center;">
		<div class="card-header-copy">
			<h2 class="card-title">20 Tone-Pair Matrix</h2>
			<p class="card-desc">
				Most Mandarin words are 2 syllables. Tap any cell to hear how two tones flow together
				{#if !isSpeechSupported()}(audio unavailable in this browser){/if}.
			</p>
		</div>
		<button
			type="button"
			class="btn btn-sm card-header-action {toneSlowMode ? 'btn-primary' : ''}"
			onclick={() => (toneSlowMode = !toneSlowMode)}
		>
			<Icon name="slow" size={14} /> Slow: {toneSlowMode ? 'ON' : 'OFF'}
		</button>
	</div>
	<div class="tone-matrix-scroll-hint">Swipe horizontally to see all 5 tone columns →</div>
	<div class="tone-matrix-wrap">
		<table class="tone-matrix">
			<thead>
				<tr>
					<th>1st ↓ / 2nd →</th>
					<th>+ Tone 1</th>
					<th>+ Tone 2</th>
					<th>+ Tone 3</th>
					<th>+ Tone 4</th>
					<th>+ Neutral</th>
				</tr>
			</thead>
			<tbody>
				{#each TONE_PAIR_MATRIX as row, rIdx (rIdx)}
					<tr>
						<th>Tone {rIdx + 1}</th>
						{#each row as cell (cell.pair)}
							<td>
								<button
									type="button"
									class="tone-cell-btn"
									onclick={() => play(cell.hanzi, toneSlowMode)}
								>
									<div class="tone-cell-pair">{cell.pair}</div>
									<div class="tone-cell-hanzi" lang="zh-CN">{cell.hanzi}</div>
									<div class="tone-cell-pinyin">{cell.pinyin}</div>
									<div class="tone-cell-en">{cell.meaning}</div>
								</button>
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>
