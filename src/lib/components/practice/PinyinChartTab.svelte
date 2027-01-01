<script lang="ts">
	import { PINYIN_GROUPS } from '#lib/data/learning-content';
	import { getUi } from '#lib/stores/context.svelte';
	import { speakMandarin } from '#lib/utils/speech';
	import Icon from '#lib/components/Icon.svelte';

	const ui = getUi();
	let slowMode = $state(false);

	function play(zh: string) {
		const ok = speakMandarin(zh, { slow: slowMode });
		if (!ok) ui.showToast('Speech synthesis unavailable in this browser.', 'error');
	}
</script>

<div class="callout" style="margin-bottom:14px;">
	<strong>New to Pinyin?</strong> Pinyin writes Chinese sounds using the Latin alphabet, plus a mark
	over the vowel for the <strong>4 tones</strong>:
	<strong>ā</strong> (1st · high &amp; flat), <strong>á</strong> (2nd · rising),
	<strong>ǎ</strong> (3rd · low), and <strong>à</strong> (4th · sharp drop). Tap any button below
	to listen and repeat aloud.
</div>

<div
	style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;"
>
	<p class="card-desc" style="font-size:13.5px;">
		Tap any syllable to hear standard Mandarin pronunciation. Dashed cells (—) are tone combinations
		that don’t occur in everyday Chinese.
	</p>
	<button
		type="button"
		class="btn btn-sm {slowMode ? 'btn-primary' : ''}"
		onclick={() => (slowMode = !slowMode)}
	>
		<Icon name="slow" size={14} /> Slow Speed (0.6x): {slowMode ? 'ON' : 'OFF'}
	</button>
</div>

{#each PINYIN_GROUPS as grp (grp.id)}
	<div class="card" style="margin-bottom:16px;">
		<div class="card-header-row" style="align-items:center;">
			<h2 class="card-title">{grp.title}</h2>
			<span class="badge badge-vermilion card-header-action">{grp.badge}</span>
		</div>
		<p class="card-desc" style="margin-top:4px;">{grp.tip}</p>
		<div class="pinyin-grid">
			{#each grp.items as item (item.base)}
				<div class="pinyin-card">
					<div class="pinyin-base">{item.base}</div>
					<div class="pinyin-tone-row">
						{#each item.tones as t, idx (idx)}
							{#if t.gap}
								<button
									type="button"
									class="pinyin-tone-btn is-gap"
									disabled
									title="No common Mandarin syllable for this tone"
									aria-label="No common syllable"
								>
									<span class="pinyin-tone-py">—</span>
									<span class="pinyin-tone-zh">&nbsp;</span>
								</button>
							{:else}
								<button
									type="button"
									class="pinyin-tone-btn"
									title="Play {t.py} ({t.zh})"
									onclick={() => t.zh && play(t.zh)}
								>
									<span class="pinyin-tone-py">{t.py}</span>
									<span class="pinyin-tone-zh" lang="zh-CN">{t.zh}</span>
								</button>
							{/if}
						{/each}
					</div>
				</div>
			{/each}
		</div>
	</div>
{/each}
