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

const MAX_TOASTS = 4;

export class UiStore {
	toasts = $state<ToastItem[]>([]);
	modal = $state<ActiveModal>(null);
	activeDrawerLessonId = $state<string | null>(null);
	mobileSidebarOpen = $state(false);

	private toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

	hasOpenOverlay = $derived(
		this.modal !== null || this.activeDrawerLessonId !== null || this.mobileSidebarOpen
	);

	showToast(message: string, type: ToastType = 'default', durationMs?: number): void {
		const id = uid('toast');
		const timeout = durationMs ?? (type === 'error' ? 4500 : 3200);
		const next = [...this.toasts, { id, message, type }];
		if (next.length > MAX_TOASTS) {
			const evicted = next.splice(0, next.length - MAX_TOASTS);
			for (const item of evicted) {
				const oldTimer = this.toastTimers.get(item.id);
				if (oldTimer) {
					clearTimeout(oldTimer);
					this.toastTimers.delete(item.id);
				}
			}
		}
		this.toasts = next;

		if (typeof setTimeout !== 'undefined') {
			const timer = setTimeout(() => {
				this.toastTimers.delete(id);
				this.toasts = this.toasts.filter((t) => t.id !== id);
			}, timeout);
			this.toastTimers.set(id, timer);
		}
	}

	dismissToast(id: string): void {
		const timer = this.toastTimers.get(id);
		if (timer) {
			clearTimeout(timer);
			this.toastTimers.delete(id);
		}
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

	destroy(): void {
		for (const timer of this.toastTimers.values()) {
			clearTimeout(timer);
		}
		this.toastTimers.clear();
	}
}
