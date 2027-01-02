import type { Phase, VocabItem } from '#lib/types/domain';

/**
 * Compact SM-2 style scheduler. Each word keeps an interval (days) and an ease factor;
 * the 0–3 `mastery` dots shown in the UI are derived from the interval.
 */
export type SrsRating = 'again' | 'hard' | 'good' | 'easy';

export const NEW_CARDS_PER_DAY = 10;
export const DEFAULT_EASE = 2.5;
const MIN_EASE = 1.3;
const MAX_EASE = 3;
const MAX_INTERVAL_DAYS = 365;
const RELEARN_MINUTES = 10;
const DAY_MS = 86_400_000;

/** Intervals used before per-word scheduling existed (mastery → days). */
const LEGACY_INTERVALS = [0, 1, 4, 10];

export function isNewCard(v: VocabItem): boolean {
	return !v.nextReview;
}

export function isVocabDue(v: VocabItem, nowMs = Date.now()): boolean {
	if (!v.nextReview) return false;
	const due = Date.parse(v.nextReview);
	return Number.isNaN(due) || due <= nowMs;
}

export function currentIntervalDays(v: VocabItem): number {
	if (isNewCard(v)) return 0;
	if (typeof v.intervalDays === 'number' && v.intervalDays >= 0) return v.intervalDays;
	const legacy = LEGACY_INTERVALS[Math.min(3, Math.max(0, Math.round(v.mastery || 0)))];
	// Databases without the interval column still hold it implicitly: rows are stamped when rated.
	const implied = v.updatedAt
		? Math.round((Date.parse(v.nextReview || '') - Date.parse(v.updatedAt)) / DAY_MS)
		: 0;
	return implied > legacy ? Math.min(MAX_INTERVAL_DAYS, implied) : legacy;
}

export function masteryForInterval(days: number): number {
	if (days <= 0) return 0;
	if (days < 4) return 1;
	return days < 21 ? 2 : 3;
}

export interface SrsSchedule {
	mastery: number;
	nextReview: string;
	intervalDays: number;
	ease: number;
}

export function scheduleReview(v: VocabItem, rating: SrsRating, now = new Date()): SrsSchedule {
	const prev = currentIntervalDays(v);
	let ease = Math.min(MAX_EASE, Math.max(MIN_EASE, v.ease || DEFAULT_EASE));
	let days: number;

	if (rating === 'again') {
		ease -= 0.2;
		days = 0;
	} else if (rating === 'hard') {
		ease -= 0.15;
		days = prev < 1 ? 1 : Math.max(prev + 1, prev * 1.2);
	} else if (rating === 'good') {
		// First two successes use fixed steps (1 day, then 3), later ones grow by the ease factor.
		days = prev < 1 ? 1 : prev < 3 ? 3 : prev * ease;
	} else {
		days = prev < 1 ? 4 : Math.max(4, prev * ease * 1.3);
		ease += 0.15;
	}

	days = Math.min(MAX_INTERVAL_DAYS, Math.round(days));
	ease = Math.round(Math.min(MAX_EASE, Math.max(MIN_EASE, ease)) * 100) / 100;
	const nextMs = now.getTime() + (days === 0 ? RELEARN_MINUTES * 60_000 : days * DAY_MS);

	return {
		mastery: masteryForInterval(days),
		nextReview: new Date(nextMs).toISOString(),
		intervalDays: days,
		ease
	};
}

export function formatInterval(days: number): string {
	if (days <= 0) return `${RELEARN_MINUTES}m`;
	if (days < 30) return `${days}d`;
	if (days < 365) return `${Math.round(days / 30)}mo`;
	return '1y';
}

export interface ReviewQueue {
	due: VocabItem[];
	fresh: VocabItem[];
}

/**
 * Today's study queue: every overdue word (most overdue first) plus a capped number of new words
 * from phases the learner has reached, so beginners are not shown Phase 6 idioms on day one.
 */
export function buildReviewQueue(
	vocab: VocabItem[],
	phases: Phase[],
	activePhaseId: string,
	newRemaining: number,
	nowMs = Date.now()
): ReviewQueue {
	const order = new Map(phases.map((p) => [p.id, p.index]));
	const activeIndex = order.get(activePhaseId) ?? 0;

	const due = vocab
		.filter((v) => isVocabDue(v, nowMs))
		.sort((a, b) => Date.parse(a.nextReview || '') - Date.parse(b.nextReview || ''));

	const fresh = vocab
		.filter((v) => isNewCard(v) && (order.get(v.phaseId) ?? 0) <= activeIndex)
		.map((v, i) => ({ v, i, phase: order.get(v.phaseId) ?? 0 }))
		.sort((a, b) => b.phase - a.phase || a.i - b.i)
		.map((x) => x.v)
		.slice(0, Math.max(0, newRemaining));

	return { due, fresh };
}

export function nextDueAt(vocab: VocabItem[], nowMs = Date.now()): string | null {
	let best: number | null = null;
	for (const v of vocab) {
		if (!v.nextReview) continue;
		const t = Date.parse(v.nextReview);
		if (t > nowMs && (best === null || t < best)) best = t;
	}
	return best === null ? null : new Date(best).toISOString();
}
