<script lang="ts">
	import { CHARACTER_ANATOMY, CHARACTER_RADICALS } from '#lib/data/learning-content';
	import { getUi } from '#lib/stores/context.svelte';
	import { speakMandarin } from '#lib/utils/speech';
	import Icon from '#lib/components/Icon.svelte';
	import Term from '#lib/components/Term.svelte';

	const ui = getUi();
	let mode = $state<'anatomy' | 'radicals'>('anatomy');
	let search = $state('');

	let filteredAnatomy = $derived.by(() => {
		const raw = search.trim();
		const q = raw.toLowerCase();
		if (!q) return CHARACTER_ANATOMY;
		return CHARACTER_ANATOMY.filter(
			(c) =>
				c.char.includes(raw) ||
				c.py.toLowerCase().includes(q) ||
				c.meaning.toLowerCase().includes(q) ||
				c.logic.toLowerCase().includes(q)
		);
	});

	let filteredRadicals = $derived.by(() => {
		const raw = search.trim();
		const q = raw.toLowerCase();
		if (!q) return CHARACTER_RADICALS;
		return CHARACTER_RADICALS.filter(
			(r) =>
				r.char.includes(raw) ||
				r.name.toLowerCase().includes(q) ||
				r.meaning.toLowerCase().includes(q) ||
				r.examples.some((ex) => ex.toLowerCase().includes(q))
		);
	});

	let count = $derived(mode === 'radicals' ? filteredRadicals.length : filteredAnatomy.length);
	let total = $derived(mode === 'radicals' ? CHARACTER_RADICALS.length : CHARACTER_ANATOMY.length);

	function play(text: string) {
		const ok = speakMandarin(text);
		if (!ok) ui.showToast('Speech synthesis unavailable in this browser.', 'error');
	}
</script>

<div class="callout" style="margin-bottom:14px;">
	<strong>Characters aren’t random drawings:</strong> most combine a
	<Term id="radical">radical</Term> (a meaning building block, like <strong>氵</strong> for water)
	with a sound hint. Switch between <strong>Character Breakdown</strong> and the
	<strong>18 Core Radicals</strong> below.
</div>

<div class="filter-bar">
	<input
		type="search"
		class="input search-input"
		placeholder="Search character, radical, pinyin, or meaning..."
		bind:value={search}
		aria-label="Search characters and radicals"
	/>
	<button
		type="button"
		class="btn btn-sm {mode === 'anatomy' ? 'btn-primary' : ''}"
		onclick={() => (mode = 'anatomy')}
	>
		Character Breakdown ({CHARACTER_ANATOMY.length})
	</button>
	<button
		type="button"
		class="btn btn-sm {mode === 'radicals' ? 'btn-primary' : ''}"
		onclick={() => (mode = 'radicals')}
	>
		18 Core Semantic Radicals
	</button>
</div>

<div class="results-meta-bar">
	<span>Showing {count} of {total} {mode === 'radicals' ? 'radicals' : 'characters'}</span>
	{#if search.trim()}
		<button type="button" class="btn btn-xs btn-ghost" onclick={() => (search = '')}>
			Clear search
		</button>
	{/if}
</div>

{#if count === 0}
	<div class="empty-state">
		No {mode === 'radicals' ? 'radicals' : 'characters'} match "{search}".
	</div>
{:else if mode === 'radicals'}
	<div class="radical-grid">
		{#each filteredRadicals as r (r.char)}
			<div class="radical-card">
				<div class="radical-char" lang="zh-CN">{r.char}</div>
				<div style="font-weight:700;font-size:13.5px;margin-top:4px;">{r.name}</div>
				<div style="font-size:12.5px;color:var(--ink-secondary);margin-top:2px;">{r.meaning}</div>
				<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:8px;">
					{#each r.examples as ex (ex)}
						<button type="button" class="btn btn-xs" onclick={() => play(ex[0])}>{ex}</button>
					{/each}
				</div>
			</div>
		{/each}
	</div>
{:else}
	<div class="anatomy-grid">
		{#each filteredAnatomy as c (c.char)}
			<div class="vocab-card">
				<div class="vocab-top">
					<div style="display:flex;align-items:baseline;gap:10px;">
						<span class="vocab-hanzi" style="font-size:38px;" lang="zh-CN">{c.char}</span>
						<div>
							<div class="vocab-pinyin">{c.py}</div>
							<div style="font-size:13px;font-weight:650;">{c.meaning}</div>
						</div>
					</div>
					<button
						type="button"
						class="btn btn-xs"
						aria-label="Speak {c.char}"
						onclick={() => play(c.char)}
					>
						<Icon name="volume" size={13} />
					</button>
				</div>
				<div style="display:flex;gap:5px;flex-wrap:wrap;">
					<span class="badge badge-vermilion">{c.type}</span>
					<span class="badge">{c.strokes} strokes</span>
				</div>
				<div style="font-size:12.5px;color:var(--ink-secondary);">
					<div><strong>Meaning part:</strong> {c.meaningPart}</div>
					<div><strong>Sound hint:</strong> {c.soundPart}</div>
					<div style="margin-top:4px;">{c.logic}</div>
				</div>
				<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:auto;padding-top:6px;">
					{#each c.words as w (w)}
						<button type="button" class="btn btn-xs" onclick={() => play(w)}>
							<Icon name="volume" size={11} /> <span lang="zh-CN">{w}</span>
						</button>
					{/each}
				</div>
			</div>
		{/each}
	</div>
{/if}
