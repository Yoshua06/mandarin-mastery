<script lang="ts">
	import { getUi } from '#lib/stores/context.svelte';
	import Icon from './Icon.svelte';

	const ui = getUi();
</script>

<div class="toast-container" id="toast-container" aria-live="polite" aria-atomic="false">
	{#each ui.toasts as toast (toast.id)}
		<div class="toast {toast.type}" role={toast.type === 'error' ? 'alert' : 'status'}>
			<span class="toast-msg">{toast.message}</span>
			<button
				type="button"
				class="toast-close"
				aria-label="Dismiss notification"
				onclick={() => ui.dismissToast(toast.id)}
			>
				<Icon name="close" size={13} />
			</button>
		</div>
	{/each}
</div>
