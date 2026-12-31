<script lang="ts">
	import { ui } from '#lib/stores/ui.svelte';
	import CloudSyncModal from './CloudSyncModal.svelte';
	import LogSessionModal from './LogSessionModal.svelte';
	import LessonFormModal from './LessonFormModal.svelte';
	import MaterialFormModal from './MaterialFormModal.svelte';
	import MaterialPreviewModal from './MaterialPreviewModal.svelte';
	import VocabFormModal from './VocabFormModal.svelte';
	import SettingsModal from './SettingsModal.svelte';
	import ConfirmModal from './ConfirmModal.svelte';

	let sizeClass = $derived.by(() => {
		if (!ui.modal) return '';
		if (ui.modal.kind === 'materialForm' || ui.modal.kind === 'materialPreview') return 'wide';
		if (ui.modal.kind === 'confirm') return 'compact';
		return '';
	});
</script>

{#if ui.modal}
	<div
		class="modal-overlay"
		id="modal-overlay"
		role="presentation"
		onclick={(e) => {
			if (e.target === e.currentTarget) ui.closeModal();
		}}
	>
		<div class="modal-dialog {sizeClass}" id="modal-dialog" role="dialog" aria-modal="true" aria-label="Dialog">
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
		</div>
	</div>
{/if}
