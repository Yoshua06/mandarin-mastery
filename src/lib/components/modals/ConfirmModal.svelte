<script lang="ts">
	import { ui } from '#lib/stores/ui.svelte';
	import Icon from '#lib/components/Icon.svelte';

	interface Props {
		title: string;
		message: string;
		confirmLabel?: string;
		danger?: boolean;
		onConfirm: () => void | Promise<void>;
	}

	let { title, message, confirmLabel = 'Confirm', danger = false, onConfirm }: Props = $props();

	async function handleConfirm() {
		ui.closeModal();
		await onConfirm();
	}
</script>

<div class="modal-head">
	<h3>{title}</h3>
	<button type="button" class="icon-btn" aria-label="Close dialog" onclick={() => ui.closeModal()}>
		<Icon name="close" size={16} />
	</button>
</div>
<p style="margin:0;color:var(--ink-secondary);font-size:14px;line-height:1.55;">{message}</p>
<div class="modal-footer">
	<button type="button" class="btn" onclick={() => ui.closeModal()}>Cancel</button>
	<button
		type="button"
		class="btn {danger ? 'btn-danger' : 'btn-primary'}"
		onclick={handleConfirm}
	>
		{confirmLabel}
	</button>
</div>
