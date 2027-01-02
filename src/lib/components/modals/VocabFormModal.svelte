<script lang="ts">
	import { untrack } from 'svelte';
	import type { VocabItem } from '#lib/types/domain';
	import { getUi, getWorkspace } from '#lib/stores/context.svelte';
	import { uid } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	const workspace = getWorkspace();
	const ui = getUi();

	interface Props {
		existing?: VocabItem;
	}
	let { existing }: Props = $props();

	const initial = untrack(() => ({
		hanzi: existing?.hanzi || '',
		pinyin: existing?.pinyin || '',
		meaning: existing?.meaning || '',
		tones: existing?.tones || '',
		category: existing?.category || 'Everyday',
		phaseId: existing?.phaseId || workspace.state.profile.activePhaseId,
		example: existing?.example || '',
		exampleEn: existing?.exampleEn || ''
	}));

	let isEdit = $derived(Boolean(existing));
	let hanzi = $state(initial.hanzi);
	let pinyin = $state(initial.pinyin);
	let meaning = $state(initial.meaning);
	let tones = $state(initial.tones);
	let category = $state(initial.category);
	let phaseId = $state(initial.phaseId);
	let example = $state(initial.example);
	let exampleEn = $state(initial.exampleEn);

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		const cleanHanzi = hanzi.trim();
		const cleanPinyin = pinyin.trim();
		const cleanMeaning = meaning.trim();
		if (!cleanHanzi || !cleanPinyin || !cleanMeaning) {
			ui.showToast('Please enter Hanzi, Pinyin, and English meaning.', 'error');
			return;
		}
		if (existing) {
			await workspace.upsertVocab({
				...existing,
				hanzi: cleanHanzi,
				pinyin: cleanPinyin,
				meaning: cleanMeaning,
				tones: tones.trim(),
				category,
				phaseId,
				example: example.trim(),
				exampleEn: exampleEn.trim()
			});
		} else {
			await workspace.upsertVocab({
				id: uid('v'),
				hanzi: cleanHanzi,
				pinyin: cleanPinyin,
				meaning: cleanMeaning,
				tones: tones.trim(),
				category,
				phaseId,
				example: example.trim(),
				exampleEn: exampleEn.trim(),
				mastery: 0,
				nextReview: null
			});
		}
		ui.closeModal();
		ui.showToast(isEdit ? 'Word updated.' : 'Added word to Vocab Bank!', 'success');
	}
</script>

<div class="modal-head">
	<h3>{isEdit ? 'Edit Word' : 'Add Vocabulary Word'}</h3>
	<button type="button" class="icon-btn" aria-label="Close dialog" onclick={() => ui.closeModal()}>
		<Icon name="close" size={16} />
	</button>
</div>

<form class="form-grid" onsubmit={handleSubmit}>
	<div class="form-row-2">
		<div class="field">
			<label for="voc-hanzi">Simplified Hanzi</label>
			<input type="text" class="input" id="voc-hanzi" lang="zh-CN" maxlength={120} bind:value={hanzi} required />
		</div>
		<div class="field">
			<label for="voc-pinyin">Pinyin</label>
			<input type="text" class="input" id="voc-pinyin" maxlength={200} bind:value={pinyin} required />
		</div>
	</div>
	<div class="form-row-2">
		<div class="field">
			<label for="voc-meaning">English Meaning</label>
			<input type="text" class="input" id="voc-meaning" maxlength={400} bind:value={meaning} required />
		</div>
		<div class="field">
			<label for="voc-tones">Tone Pattern</label>
			<input type="text" class="input" id="voc-tones" maxlength={40} bind:value={tones} placeholder="e.g., 1+4" />
		</div>
	</div>
	<div class="form-row-2">
		<div class="field">
			<label for="voc-cat">Category</label>
			<select class="select" id="voc-cat" bind:value={category}>
				<option value="Everyday">Everyday</option>
				<option value="Travel">Travel</option>
				<option value="Work">Work</option>
				<option value="Business/Tech">Business/Tech</option>
			</select>
		</div>
		<div class="field">
			<label for="voc-phase">Phase</label>
			<select class="select" id="voc-phase" bind:value={phaseId}>
				{#each workspace.state.phases as p (p.id)}
					<option value={p.id}>{p.code}</option>
				{/each}
			</select>
		</div>
	</div>
	<div class="field">
		<label for="voc-ex">Example Sentence (Hanzi)</label>
		<input type="text" class="input" id="voc-ex" lang="zh-CN" maxlength={600} bind:value={example} />
	</div>
	<div class="field">
		<label for="voc-ex-en">Example Translation (English)</label>
		<input type="text" class="input" id="voc-ex-en" maxlength={600} bind:value={exampleEn} />
	</div>
	<div class="modal-footer">
		<button type="button" class="btn" onclick={() => ui.closeModal()}>Cancel</button>
		<button type="submit" class="btn btn-primary">{isEdit ? 'Save Word' : 'Add to Bank'}</button>
	</div>
</form>
