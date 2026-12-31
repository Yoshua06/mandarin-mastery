<script lang="ts">
	import type { VocabItem } from '#lib/types/domain';
	import { workspace } from '#lib/stores/workspace.svelte';
	import { ui } from '#lib/stores/ui.svelte';
	import { uid } from '#lib/utils/state-utils';
	import Icon from '#lib/components/Icon.svelte';

	interface Props {
		existing?: VocabItem;
	}
	let { existing }: Props = $props();

	let isEdit = $derived(Boolean(existing));
	let hanzi = $state('');
	let pinyin = $state('');
	let meaning = $state('');
	let tones = $state('');
	let category = $state('Everyday');
	let phaseId = $state('phase-0');
	let example = $state('');
	let exampleEn = $state('');

	$effect(() => {
		hanzi = existing?.hanzi || '';
		pinyin = existing?.pinyin || '';
		meaning = existing?.meaning || '';
		tones = existing?.tones || '';
		category = existing?.category || 'Everyday';
		phaseId = existing?.phaseId || workspace.state.profile.activePhaseId;
		example = existing?.example || '';
		exampleEn = existing?.exampleEn || '';
	});

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (existing) {
			await workspace.upsertVocab({
				...existing,
				hanzi: hanzi.trim(),
				pinyin: pinyin.trim(),
				meaning: meaning.trim(),
				tones: tones.trim(),
				category,
				phaseId,
				example: example.trim(),
				exampleEn: exampleEn.trim()
			});
		} else {
			await workspace.upsertVocab({
				id: uid('v'),
				hanzi: hanzi.trim(),
				pinyin: pinyin.trim(),
				meaning: meaning.trim(),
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
			<input type="text" class="input" id="voc-hanzi" lang="zh-CN" bind:value={hanzi} required />
		</div>
		<div class="field">
			<label for="voc-pinyin">Pinyin</label>
			<input type="text" class="input" id="voc-pinyin" bind:value={pinyin} required />
		</div>
	</div>
	<div class="form-row-2">
		<div class="field">
			<label for="voc-meaning">English Meaning</label>
			<input type="text" class="input" id="voc-meaning" bind:value={meaning} required />
		</div>
		<div class="field">
			<label for="voc-tones">Tone Pattern</label>
			<input type="text" class="input" id="voc-tones" bind:value={tones} placeholder="e.g., 1+4" />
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
		<input type="text" class="input" id="voc-ex" lang="zh-CN" bind:value={example} />
	</div>
	<div class="field">
		<label for="voc-ex-en">Example Translation (English)</label>
		<input type="text" class="input" id="voc-ex-en" bind:value={exampleEn} />
	</div>
	<div class="modal-footer">
		<button type="button" class="btn" onclick={() => ui.closeModal()}>Cancel</button>
		<button type="submit" class="btn btn-primary">{isEdit ? 'Save Word' : 'Add to Bank'}</button>
	</div>
</form>
