<script lang="ts">
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import type { VocabItem } from '#lib/types/domain';
	import { speakMandarin } from '#lib/utils/speech';
	import { tagBadgeClass } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	let search = $state('');
	let categoryFilter = $state('all');
	let phaseFilter = $state('all');
	let showPinyin = $state(true);

	let filtered = $derived.by(() => {
		const raw = search.trim();
		const q = raw.toLowerCase();
		return workspace.state.vocab.filter((v) => {
			if (categoryFilter !== 'all' && v.category !== categoryFilter) return false;
			if (phaseFilter !== 'all' && v.phaseId !== phaseFilter) return false;
			if (!q) return true;
			return (
				v.hanzi.includes(raw) ||
				(v.pinyin || '').toLowerCase().includes(q) ||
				(v.meaning || '').toLowerCase().includes(q)
			);
		});
	});

	let hasFilter = $derived(
		Boolean(search.trim() || categoryFilter !== 'all' || phaseFilter !== 'all')
	);

	function play(text: string, slow = false) {
		const ok = speakMandarin(text, { slow });
		if (!ok) ui.showToast('Speech synthesis unavailable in this browser.', 'error');
	}

	function confirmDelete(v: VocabItem) {
		ui.openConfirm({
			title: 'Delete Vocabulary Word?',
			message: `Remove "${v.hanzi} (${v.pinyin})" from your Vocabulary Bank?`,
			confirmLabel: 'Delete Word',
			danger: true,
			onConfirm: async () => {
				await workspace.deleteVocab(v.id);
				ui.showToast(`Removed "${v.hanzi}" from Vocab Bank.`);
			}
		});
	}
</script>

<div class="filter-bar">
	<input
		type="search"
		class="input search-input"
		id="vocab-search"
		placeholder="Search Hanzi, Pinyin, or English..."
		bind:value={search}
		aria-label="Search vocabulary"
	/>
	<select class="select" bind:value={categoryFilter} aria-label="Filter by category">
		<option value="all">All Categories</option>
		<option value="Everyday">Everyday</option>
		<option value="Travel">Travel</option>
		<option value="Work">Work</option>
		<option value="Business/Tech">Business/Tech</option>
	</select>
	<select class="select" bind:value={phaseFilter} aria-label="Filter by phase">
		<option value="all">All Phases</option>
		{#each workspace.state.phases as p (p.id)}
			<option value={p.id}>{p.code}</option>
		{/each}
	</select>
	<button
		type="button"
		class="btn btn-sm {showPinyin ? '' : 'btn-primary'}"
		onclick={() => (showPinyin = !showPinyin)}
	>
		{showPinyin ? 'Hide Pinyin (Test Recall)' : 'Show Pinyin'}
	</button>
</div>

<div class="results-meta-bar">
	<span>Showing {filtered.length} of {workspace.state.vocab.length} words</span>
	{#if hasFilter}
		<button
			type="button"
			class="btn btn-xs btn-ghost"
			onclick={() => {
				search = '';
				categoryFilter = 'all';
				phaseFilter = 'all';
			}}
		>
			Clear filters
		</button>
	{/if}
</div>

{#if filtered.length === 0}
	<div class="empty-state">No vocabulary words match your filters.</div>
{:else}
	<div class="vocab-grid">
		{#each filtered as v (v.id)}
			<div class="vocab-card">
				<div class="vocab-top">
					<div>
						<div class="vocab-hanzi" lang="zh-CN">{v.hanzi}</div>
						{#if showPinyin}
							<div class="vocab-pinyin">{v.pinyin}</div>
						{:else}
							<div class="vocab-pinyin" style="color:var(--ink-muted);font-weight:500;">
								(Pinyin hidden)
							</div>
						{/if}
					</div>
					<div class="speak-group">
						<button
							type="button"
							class="btn btn-xs"
							aria-label="Speak {v.hanzi}"
							onclick={() => play(v.hanzi, false)}
						>
							<Icon name="volume" size={12} />
						</button>
						<button
							type="button"
							class="btn btn-xs"
							aria-label="Speak {v.hanzi} slowly"
							onclick={() => play(v.hanzi, true)}
						>
							0.6x
						</button>
					</div>
				</div>

				<div class="vocab-meaning">{v.meaning}</div>

				<div style="display:flex;gap:5px;flex-wrap:wrap;">
					<span class="badge {tagBadgeClass(v.category)}">{v.category}</span>
					{#if v.tones}
						<span
							class="badge"
							title="Tone pattern (1 = high flat, 2 = rising, 3 = low, 4 = falling, 0 = neutral)"
						>
							Tones: {v.tones}
						</span>
					{/if}
					{#if v.mastery >= 2}
						<span class="badge badge-jade">Mastered</span>
					{:else if v.mastery === 1}
						<span class="badge badge-gold">Learning</span>
					{:else}
						<span class="badge">New</span>
					{/if}
				</div>

				{#if v.example}
					<div class="vocab-example">
						<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
							<div class="vocab-example-zh" lang="zh-CN">{v.example}</div>
							<button
								type="button"
								class="icon-btn"
								aria-label="Speak example sentence"
								onclick={() => play(v.example, false)}
							>
								<Icon name="volume" size={13} />
							</button>
						</div>
						{#if v.exampleEn}
							<div class="vocab-example-en">{v.exampleEn}</div>
						{/if}
					</div>
				{/if}

				<div style="display:flex;justify-content:flex-end;gap:6px;margin-top:auto;padding-top:4px;">
					<button
						type="button"
						class="btn btn-xs"
						onclick={() => ui.openModal({ kind: 'vocabForm', existing: v })}
					>
						Edit
					</button>
					<button
						type="button"
						class="btn btn-xs btn-ghost"
						onclick={() => confirmDelete(v)}
					>
						Delete
					</button>
				</div>
			</div>
		{/each}
	</div>
{/if}
