import { formatClock } from '#lib/utils/state-utils';
import type { Phase } from '#lib/types/domain';
import type { UiStore } from './ui.svelte';

function playGentleChime(): void {
	if (typeof window === 'undefined') return;
	try {
		const AudioCtx =
			window.AudioContext ||
			(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AudioCtx) return;
		const ctx = new AudioCtx();
		[523.25, 659.25, 783.99].forEach((freq, i) => {
			const osc = ctx.createOscillator();
			const gain = ctx.createGain();
			osc.type = 'sine';
			osc.frequency.value = freq;
			gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.16);
			gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + i * 0.16 + 0.04);
			gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.16 + 0.55);
			osc.connect(gain);
			gain.connect(ctx.destination);
			osc.start(ctx.currentTime + i * 0.16);
			osc.stop(ctx.currentTime + i * 0.16 + 0.6);
		});
		setTimeout(() => {
			ctx.close().catch(() => {});
		}, 1250);
	} catch {
		// ignore WebAudio autoplay restrictions
	}
}

const STORAGE_KEY = 'hanzipath_timer';
const MAX_RESTORE_AGE_MS = 12 * 60 * 60 * 1000;

interface SavedTimer {
	savedAt: number;
	segmentIndex: number;
	totalSeconds: number;
	remainingSeconds: number;
	elapsedMs: number;
	/** Wall-clock end of the running block, or null while paused. */
	endTimeMs: number | null;
}

export class FocusTimerStore {
	segmentIndex = $state(-1);
	totalSeconds = $state(30 * 60);
	remainingSeconds = $state(30 * 60);
	running = $state(false);
	elapsedSecondsThisRun = $state(0);

	private ui: UiStore;
	private endTimeMs: number | null = null;
	private runStartMs: number | null = null;
	private accumulatedElapsedMs = 0;
	private intervalId: ReturnType<typeof setInterval> | null = null;

	constructor(ui: UiStore) {
		this.ui = ui;
	}

	clockStr = $derived(formatClock(this.remainingSeconds));
	showMini = $derived(
		this.running || (this.elapsedSecondsThisRun > 0 && this.remainingSeconds > 0)
	);
	progressPct = $derived(
		this.totalSeconds > 0
			? Math.min(
					100,
					Math.max(0, ((this.totalSeconds - this.remainingSeconds) / this.totalSeconds) * 100)
				)
			: 0
	);
	statusLabel = $derived(
		this.running ? 'Focusing' : this.elapsedSecondsThisRun > 0 ? 'Paused' : 'Ready'
	);
	statusBadgeClass = $derived(
		this.running
			? 'badge-vermilion'
			: this.elapsedSecondsThisRun > 0
				? 'badge-gold'
				: ''
	);

	resetToSegment(segIdx: number, activePhase: Phase, dailyGoalMin: number): void {
		this.stopInterval();
		this.segmentIndex = segIdx;
		const mins =
			segIdx === -1 ? dailyGoalMin || 30 : activePhase.timerSplits[segIdx]?.minutes || 10;
		this.totalSeconds = mins * 60;
		this.remainingSeconds = mins * 60;
		this.accumulatedElapsedMs = 0;
		this.elapsedSecondsThisRun = 0;
		this.persist();
	}

	/** Resumes a block that was running or paused when the page was closed or reloaded. */
	restoreOrReset(activePhase: Phase, dailyGoalMin: number): void {
		let saved: SavedTimer | null = null;
		try {
			saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as SavedTimer | null;
		} catch {
			// corrupt or blocked storage: start fresh
		}
		const now = Date.now();
		if (!saved || now - saved.savedAt > MAX_RESTORE_AGE_MS) {
			this.resetToSegment(-1, activePhase, dailyGoalMin);
			return;
		}

		this.segmentIndex = saved.segmentIndex;
		this.totalSeconds = saved.totalSeconds;
		this.accumulatedElapsedMs = saved.elapsedMs;
		this.remainingSeconds = saved.remainingSeconds;
		if (saved.endTimeMs) {
			this.accumulatedElapsedMs += Math.max(0, Math.min(now, saved.endTimeMs) - saved.savedAt);
			this.remainingSeconds = Math.max(0, Math.ceil((saved.endTimeMs - now) / 1000));
		}
		this.elapsedSecondsThisRun = Math.floor(this.accumulatedElapsedMs / 1000);
		if (saved.endTimeMs && this.remainingSeconds > 0) this.toggle();
		else this.persist();
	}

	private persist(): void {
		if (typeof localStorage === 'undefined') return;
		try {
			if (!this.running && this.elapsedSecondsThisRun === 0) {
				localStorage.removeItem(STORAGE_KEY);
				return;
			}
			const now = Date.now();
			const runMs =
				this.runStartMs && this.endTimeMs
					? Math.max(0, Math.min(now, this.endTimeMs) - this.runStartMs)
					: 0;
			const saved: SavedTimer = {
				savedAt: now,
				segmentIndex: this.segmentIndex,
				totalSeconds: this.totalSeconds,
				remainingSeconds: this.remainingSeconds,
				elapsedMs: this.accumulatedElapsedMs + runMs,
				endTimeMs: this.endTimeMs
			};
			localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
		} catch {
			// private browsing quota: the timer still works for this page view
		}
	}

	private stopInterval(): void {
		this.running = false;
		this.endTimeMs = null;
		this.runStartMs = null;
		if (this.intervalId) {
			clearInterval(this.intervalId);
			this.intervalId = null;
		}
	}

	private tick = (): void => {
		if (!this.running || !this.endTimeMs || !this.runStartMs) return;
		const now = Date.now();
		const activeRunMs = Math.max(0, Math.min(now, this.endTimeMs) - this.runStartMs);
		const totalElapsedMs = this.accumulatedElapsedMs + activeRunMs;
		this.elapsedSecondsThisRun = Math.floor(totalElapsedMs / 1000);

		const remaining = Math.max(0, Math.ceil((this.endTimeMs - now) / 1000));
		this.remainingSeconds = remaining;

		if (remaining <= 0) {
			this.accumulatedElapsedMs = totalElapsedMs;
			this.remainingSeconds = 0;
			this.stopInterval();
			this.persist();
			playGentleChime();
			this.ui.showToast('Study block complete! Great work — log your minutes.', 'success');
		}
	};

	toggle(): void {
		if (this.running) {
			const now = Date.now();
			if (this.runStartMs && this.endTimeMs) {
				this.accumulatedElapsedMs += Math.max(0, Math.min(now, this.endTimeMs) - this.runStartMs);
				this.elapsedSecondsThisRun = Math.floor(this.accumulatedElapsedMs / 1000);
				this.remainingSeconds = Math.max(0, Math.ceil((this.endTimeMs - now) / 1000));
			}
			this.stopInterval();
		} else {
			if (this.remainingSeconds <= 0) {
				this.remainingSeconds = this.totalSeconds;
				this.accumulatedElapsedMs = 0;
				this.elapsedSecondsThisRun = 0;
			}
			const now = Date.now();
			this.running = true;
			this.runStartMs = now;
			this.endTimeMs = now + this.remainingSeconds * 1000;
			this.intervalId = setInterval(this.tick, 500);
		}
		this.persist();
	}

	getSuggestedLogMinutes(): number {
		if (this.elapsedSecondsThisRun >= 60) {
			return Math.max(1, Math.round(this.elapsedSecondsThisRun / 60));
		}
		return Math.max(1, Math.round(this.totalSeconds / 60));
	}

	clearElapsedAfterLog(): void {
		this.accumulatedElapsedMs = 0;
		this.elapsedSecondsThisRun = 0;
		if (this.running) {
			this.runStartMs = Date.now();
		}
		this.persist();
	}

	destroy(): void {
		this.stopInterval();
	}
}
