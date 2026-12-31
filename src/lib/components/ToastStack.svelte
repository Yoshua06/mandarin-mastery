<script lang="ts">
	import { ui } from '#lib/stores/ui.svelte';
</script>

<div class="toast-container" id="toast-container" aria-live="polite" aria-atomic="true">
	{#each ui.toasts as toast (toast.id)}
		<div class="toast {toast.type}" role="status">
			{toast.message}
		</div>
	{/each}
</div>
