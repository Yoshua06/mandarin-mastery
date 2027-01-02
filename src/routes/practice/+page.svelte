<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import type { PracticeSubtab } from '#lib/types/domain';
	import { downloadBlob } from '#lib/utils/download';
	import { stopMandarinSpeech } from '#lib/utils/speech';
	import { buildVocabAnkiCsv, todayIso } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';
	import PageMeta from '#lib/components/PageMeta.svelte';
	import Term from '#lib/components/Term.svelte';
	import PinyinChartTab from '#lib/components/practice/PinyinChartTab.svelte';
	import EarTrainerTab from '#lib/components/practice/EarTrainerTab.svelte';
	import CharacterExplorerTab from '#lib/components/practice/CharacterExplorerTab.svelte';
	import VocabBankTab from '#lib/components/practice/VocabBankTab.svelte';
	import FlashcardsTab from '#lib/components/practice/FlashcardsTab.svelte';
	import TypingVoiceTab from '#lib/components/practice/TypingVoiceTab.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	const VALID_TABS: PracticeSubtab[] = [
		'pinyin',
		'ear',
		'characters',
		'vocab',
		'flashcards',
		'typing'
	];

	// The URL is the source of truth, so a tab survives reload, Back and sharing
	let subtab = $derived.by<PracticeSubtab>(() => {
		const tabParam = page.url.searchParams.get('tab') as PracticeSubtab | null;
		return tabParam && VALID_TABS.includes(tabParam) ? tabParam : 'pinyin';
	});

	function switchTab(next: PracticeSubtab) {
		stopMandarinSpeech();
		void goto(`/practice?tab=${next}`, { replace: true, reset: false });
	}

	function exportAnkiCsv() {
		const csv = buildVocabAnkiCsv(workspace.state.vocab);
		downloadBlob(
			new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
			`hanzipath-vocab-${todayIso()}.csv`
		);
		ui.showToast(`Exported ${workspace.state.vocab.length} words to CSV!`, 'success');
	}
</script>

<PageMeta
	title="Chinese Flashcards, Tones &amp; Pinyin Practice · HanziPath"
	description="Practise Mandarin tones, Pinyin sounds, characters and vocabulary with an ear trainer, spaced-repetition flashcards, typing drills and voice shadowing."
/>

<div class="page-header">
	<div class="page-header-copy">
		<h1 class="page-title">Practice Studio</h1>
		<p class="page-subtitle">
			Train your ear, pronunciation, <Term id="pinyin">Pinyin</Term>,
			<Term id="hanzi">characters</Term>, <Term id="srs">flashcards</Term>, typing, and
			<Term id="shadowing">voice shadowing</Term>.
		</p>
	</div>
	<div class="header-actions">
		<button
			type="button"
			class="btn"
			id="add-vocab-btn"
			onclick={() => ui.openModal({ kind: 'vocabForm' })}
		>
			<Icon name="plus" size={14} /> Add Word
		</button>
		<button type="button" class="btn btn-ghost" id="export-anki-btn" onclick={exportAnkiCsv}>
			Export CSV
		</button>
	</div>
</div>

<div class="subtabs" role="tablist">
	<button
		type="button"
		role="tab"
		aria-selected={subtab === 'pinyin'}
		class="subtab {subtab === 'pinyin' ? 'active' : ''}"
		onclick={() => switchTab('pinyin')}
	>
		<Icon name="volume" size={14} /> Pinyin Chart
	</button>
	<button
		type="button"
		role="tab"
		aria-selected={subtab === 'ear'}
		class="subtab {subtab === 'ear' ? 'active' : ''}"
		onclick={() => switchTab('ear')}
	>
		<Icon name="target" size={14} /> Ear &amp; Tone Trainer
	</button>
	<button
		type="button"
		role="tab"
		aria-selected={subtab === 'characters'}
		class="subtab {subtab === 'characters' ? 'active' : ''}"
		onclick={() => switchTab('characters')}
	>
		<span lang="zh-CN" style="font-weight:700;">字</span> Characters &amp; Radicals
	</button>
	<button
		type="button"
		role="tab"
		aria-selected={subtab === 'vocab'}
		class="subtab {subtab === 'vocab' ? 'active' : ''}"
		onclick={() => switchTab('vocab')}
	>
		Vocab Bank ({workspace.state.vocab.length})
	</button>
	<button
		type="button"
		role="tab"
		aria-selected={subtab === 'flashcards'}
		class="subtab {subtab === 'flashcards' ? 'active' : ''}"
		onclick={() => switchTab('flashcards')}
	>
		<Icon name="cards" size={14} /> Flashcards
	</button>
	<button
		type="button"
		role="tab"
		aria-selected={subtab === 'typing'}
		class="subtab {subtab === 'typing' ? 'active' : ''}"
		onclick={() => switchTab('typing')}
	>
		<Icon name="keyboard" size={14} /> Typing &amp; Voice
	</button>
</div>

{#if subtab === 'pinyin'}
	<PinyinChartTab />
{:else if subtab === 'ear'}
	<EarTrainerTab />
{:else if subtab === 'characters'}
	<CharacterExplorerTab />
{:else if subtab === 'vocab'}
	<VocabBankTab />
{:else if subtab === 'flashcards'}
	<FlashcardsTab />
{:else}
	<TypingVoiceTab />
{/if}
