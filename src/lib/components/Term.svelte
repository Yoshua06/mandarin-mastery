<script lang="ts">
	import type { Snippet } from 'svelte';
	import { GLOSSARY_BY_ID } from '#lib/data/glossary';

	interface Props {
		/** Glossary entry id from `#lib/data/glossary`. */
		id: string;
		children?: Snippet;
	}

	let { id, children }: Props = $props();
	let entry = $derived(GLOSSARY_BY_ID[id]);
	const uid = $props.id();
	const tipId = `term-tip-${uid}`;
</script>

{#if entry}
	<span class="term"><button type="button" class="term-trigger" aria-describedby={tipId}>{#if children}{@render children()}{:else}{entry.term}{/if}</button><span class="term-tip" role="tooltip" id={tipId}><strong>{entry.term}</strong>{entry.short}<a href="/guide#glossary-{entry.id}" class="term-tip-link">More in the glossary →</a></span></span>&#8288;
{:else if children}
	{@render children()}
{/if}
