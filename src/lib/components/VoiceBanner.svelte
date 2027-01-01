<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { detectChineseVoice, type ChineseVoiceStatus } from '#lib/utils/speech';
	import Icon from './Icon.svelte';

	const DISMISS_KEY = 'hanzipath_voice_banner_dismissed';

	let status = $state<ChineseVoiceStatus | null>(null);
	let dismissed = $state(true);

	onMount(() => {
		try {
			dismissed = localStorage.getItem(DISMISS_KEY) === '1';
		} catch {
			dismissed = false;
		}
		if (!dismissed) {
			void detectChineseVoice(2500).then((info) => (status = info.status));
		}
	});

	function dismiss() {
		dismissed = true;
		try {
			localStorage.setItem(DISMISS_KEY, '1');
		} catch {
			// ignore storage errors (private mode)
		}
	}

	// The guide page already shows the full voice check, so don't duplicate the warning there.
	let visible = $derived(
		!dismissed &&
			(status === 'missing' || status === 'unsupported') &&
			!page.url.pathname.startsWith('/guide')
	);
</script>

{#if visible}
	<div class="app-banner warn" role="status">
		<Icon name="info" size={16} />
		<div class="app-banner-text">
			{#if status === 'unsupported'}
				<strong>Audio isn’t available in this browser.</strong> Pronunciation buttons won’t play
				sound. Try a recent Chrome, Edge or Safari.
			{:else}
				<strong>No Chinese voice found on this device.</strong> Audio may be silent or sound wrong
				until you install one — it takes about 2 minutes.
			{/if}
		</div>
		<a class="btn btn-xs btn-primary" href="/guide#audio">Fix audio</a>
		<button type="button" class="icon-btn" aria-label="Dismiss audio warning" onclick={dismiss}>
			<Icon name="close" size={14} />
		</button>
	</div>
{/if}
