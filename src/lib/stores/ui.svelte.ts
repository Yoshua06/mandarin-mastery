import type { Lesson, Material, VocabItem } from '#lib/types/domain';
import { uid } from '#lib/utils/state-utils';

export type ToastType = 'default' | 'success' | 'error';

export interface ToastItem {
	id: string;
	message: string;
	type: ToastType;
}

export type ActiveModal =
	| { kind: 'cloud' }
	| { kind: 'logSession'; defaultMinutes?: number }
	| { kind: 'lessonForm'; existing?: Lesson; defaultPhaseId?: string }
	| { kind: 'materialForm'; existing?: Material; defaultType?: string }
	| { kind: 'materialPreview'; materialId: string }
	| { kind: 'vocabForm'; existing?: VocabItem }
	| { kind: 'settings' }
	| {
			kind: 'confirm';
			title: string;
			message: string;
			confirmLabel?: string;
			danger?: boolean;
			onConfirm: () => void | Promise<void>;
	  }
	| null;

class UiStore {
	toasts = $state<ToastItem[]>([]);
	modal = $state<ActiveModal>(null);
	activeDrawerLessonId = $state<string | null>(null);
	mobileSidebarOpen = $state(false);

	hasOpenOverlay = $derived(
		this.modal !== null || this.activeDrawerLessonId !== null || this.mobileSidebarOpen
	);

	showToast(message: string, type: ToastType = 'default', durationMs = 3200): void {
		const id = uid('toast');
		this.toasts = [...this.toasts, { id, message, type }];
		setTimeout(() => {
			this.toasts = this.toasts.filter((t) => t.id !== id);
		}, durationMs);
	}

	dismissToast(id: string): void {
		this.toasts = this.toasts.filter((t) => t.id !== id);
	}

	openModal(modal: NonNullable<ActiveModal>): void {
		this.modal = modal;
	}

	closeModal(): void {
		this.modal = null;
	}

	openConfirm(opts: {
		title: string;
		message: string;
		confirmLabel?: string;
		danger?: boolean;
		onConfirm: () => void | Promise<void>;
	}): void {
		this.modal = { kind: 'confirm', ...opts };
	}

	openLessonDrawer(lessonId: string): void {
		this.activeDrawerLessonId = lessonId;
	}

	closeLessonDrawer(): void {
		this.activeDrawerLessonId = null;
	}

	toggleMobileSidebar(): void {
		this.mobileSidebarOpen = !this.mobileSidebarOpen;
	}

	closeMobileSidebar(): void {
		this.mobileSidebarOpen = false;
	}
}

export const ui = new UiStore();
