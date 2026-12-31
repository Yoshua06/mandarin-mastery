<script lang="ts">
	import { getUi } from '#lib/stores/context.svelte';
	import Icon from '#lib/components/Icon.svelte';

	const ui = getUi();

	interface Props {
		title: string;
		message: string;
		confirmLabel?: string;
		danger?: boolean;
		onConfirm: () => void | Promise<void>;
	}

	let { title, message, confirmLabel = 'Confirm', danger = false, onConfirm }: Props = $props();
	let busy = $state(false);

	async function handleConfirm() {
		if (busy) return;
		busy = true;
		try {
			await onConfirm();
			ui.closeModal();
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Action failed.';
			ui.showToast(msg, 'error');
		} finally {
			busy = false;
		}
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
	<button type="button" class="btn" disabled={busy} onclick={() => ui.closeModal()}>Cancel</button>
	<button
		type="button"
		class="btn {danger ? 'btn-danger' : 'btn-primary'}"
		disabled={busy}
		onclick={handleConfirm}
	>
		{busy ? 'Working...' : confirmLabel}
	</button>
</div>
