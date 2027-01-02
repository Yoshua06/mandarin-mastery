<script lang="ts">
	import { getUi } from '#lib/stores/context.svelte';
	import { onBackdropPress, trapFocus } from '#lib/utils/focus-trap';
	import CloudSyncModal from './CloudSyncModal.svelte';
	import LogSessionModal from './LogSessionModal.svelte';
	import LessonFormModal from './LessonFormModal.svelte';
	import MaterialFormModal from './MaterialFormModal.svelte';
	import MaterialPreviewModal from './MaterialPreviewModal.svelte';
	import VocabFormModal from './VocabFormModal.svelte';
	import SettingsModal from './SettingsModal.svelte';
	import ConfirmModal from './ConfirmModal.svelte';

	const ui = getUi();

	let dialogEl: HTMLDivElement | undefined = $state();
	let previouslyFocusedEl: HTMLElement | null = null;

	let sizeClass = $derived.by(() => {
		if (!ui.modal) return '';
		if (ui.modal.kind === 'materialForm' || ui.modal.kind === 'materialPreview') return 'wide';
		if (ui.modal.kind === 'confirm') return 'compact';
		return '';
	});

	let modalKey = $derived.by(() => {
		const m = ui.modal;
		if (!m) return '';
		if (m.kind === 'lessonForm') return `lessonForm:${m.existing?.id || 'new'}:${m.defaultPhaseId || ''}`;
		if (m.kind === 'materialForm') return `materialForm:${m.existing?.id || 'new'}:${m.defaultType || ''}`;
		if (m.kind === 'materialPreview') return `materialPreview:${m.materialId}`;
		if (m.kind === 'vocabForm') return `vocabForm:${m.existing?.id || 'new'}`;
		if (m.kind === 'logSession') return `logSession:${m.defaultMinutes ?? ''}`;
		if (m.kind === 'confirm') return `confirm:${m.title}`;
		return m.kind;
	});

	$effect(() => {
		const active = ui.modal;
		if (active) {
			if (!previouslyFocusedEl && typeof document !== 'undefined') {
				previouslyFocusedEl = document.activeElement as HTMLElement | null;
			}
			queueMicrotask(() => {
				const heading = dialogEl?.querySelector('h1, h2, h3');
				if (heading) heading.id = 'modal-title';
				const autoTarget = dialogEl?.querySelector<HTMLElement>(
					'input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), select:not(:disabled), button:not(:disabled)'
				);
				(autoTarget || dialogEl)?.focus();
			});
		} else if (previouslyFocusedEl) {
			previouslyFocusedEl.focus?.();
			previouslyFocusedEl = null;
		}
	});
</script>

{#if ui.modal}
	<div
		class="modal-overlay"
		id="modal-overlay"
		role="presentation"
		{@attach onBackdropPress(() => ui.closeModal())}
	>
		<div
			class="modal-dialog {sizeClass}"
			id="modal-dialog"
			role="dialog"
			aria-modal="true"
			aria-labelledby="modal-title"
			{@attach trapFocus}
			tabindex="-1"
			bind:this={dialogEl}
		>
			{#key modalKey}
				{#if ui.modal.kind === 'cloud'}
					<CloudSyncModal />
				{:else if ui.modal.kind === 'logSession'}
					<LogSessionModal defaultMinutes={ui.modal.defaultMinutes} />
				{:else if ui.modal.kind === 'lessonForm'}
					<LessonFormModal existing={ui.modal.existing} defaultPhaseId={ui.modal.defaultPhaseId} />
				{:else if ui.modal.kind === 'materialForm'}
					<MaterialFormModal existing={ui.modal.existing} defaultType={ui.modal.defaultType} />
				{:else if ui.modal.kind === 'materialPreview'}
					<MaterialPreviewModal materialId={ui.modal.materialId} />
				{:else if ui.modal.kind === 'vocabForm'}
					<VocabFormModal existing={ui.modal.existing} />
				{:else if ui.modal.kind === 'settings'}
					<SettingsModal />
				{:else if ui.modal.kind === 'confirm'}
					<ConfirmModal
						title={ui.modal.title}
						message={ui.modal.message}
						confirmLabel={ui.modal.confirmLabel}
						danger={ui.modal.danger}
						onConfirm={ui.modal.onConfirm}
					/>
				{/if}
			{/key}
		</div>
	</div>
{/if}
