import { describe, expect, test } from 'bun:test';
import { createInitialState, INITIAL_VOCAB, PHASES } from '../src/lib/data/seed-data';
import {
	buildReviewQueue,
	currentIntervalDays,
	formatInterval,
	isNewCard,
	isVocabDue,
	nextDueAt,
	scheduleReview,
	type SrsRating
} from '../src/lib/utils/srs';
import type { VocabItem } from '../src/lib/types/domain';

const NOW = new Date('2027-01-02T12:00:00.000Z');
const DAY = 86_400_000;
const fresh: VocabItem = { ...INITIAL_VOCAB[3], mastery: 0, nextReview: null };

function review(card: VocabItem, ...ratings: SrsRating[]): VocabItem {
	let at = NOW;
	let current = card;
	for (const rating of ratings) {
		current = { ...current, ...scheduleReview(current, rating, at) };
		at = new Date(current.nextReview as string);
	}
	return current;
}

describe('spaced repetition', () => {
	test('repeated Good answers stretch the interval well past the old 10-day cap', () => {
		const steps: number[] = [];
		let card = fresh;
		for (let i = 0; i < 6; i++) {
			card = review(card, 'good');
			steps.push(card.intervalDays as number);
		}
		expect(steps).toEqual([1, 3, 8, 20, 50, 125]);
		expect(card.mastery).toBe(3);
	});

	test('ratings are ordered: again < hard < good < easy at every stage', () => {
		for (const start of [fresh, review(fresh, 'good'), review(fresh, 'good', 'good', 'good')]) {
			const [again, hard, good, easy] = (['again', 'hard', 'good', 'easy'] as const).map(
				(r) => scheduleReview(start, r, NOW).intervalDays
			);
			expect(again).toBe(0);
			expect(hard).toBeGreaterThan(again);
			expect(good).toBeGreaterThanOrEqual(hard);
			expect(easy).toBeGreaterThan(good);
		}
	});

	test('Again returns in ten minutes and lowers ease; interval and ease stay bounded', () => {
		const known = review(fresh, 'good', 'good', 'good');
		const lapsed = scheduleReview(known, 'again', NOW);
		expect(Date.parse(lapsed.nextReview) - NOW.getTime()).toBe(10 * 60_000);
		expect(lapsed.mastery).toBe(0);
		expect(lapsed.ease).toBeLessThan(2.5);

		expect(review(fresh, ...Array<SrsRating>(20).fill('easy')).intervalDays).toBe(365);
		expect(review(fresh, ...Array<SrsRating>(20).fill('again')).ease).toBe(1.3);
	});

	test('a scheduled word is not due early, even at low mastery', () => {
		const learned = review(fresh, 'good');
		expect(learned.mastery).toBe(1);
		expect(isVocabDue(learned, NOW.getTime())).toBe(false);
		expect(isVocabDue(learned, NOW.getTime() + DAY)).toBe(true);
		expect(isVocabDue({ ...learned, nextReview: '2027-01-02T13:00:00+02:00' }, NOW.getTime())).toBe(
			true
		);
	});

	test('words rated before intervals existed keep their old spacing', () => {
		const legacy = { ...fresh, mastery: 3, nextReview: '2027-01-02T00:00:00.000Z' };
		expect(currentIntervalDays(legacy)).toBe(10);
		expect(scheduleReview(legacy, 'good', NOW).intervalDays).toBe(25);
		// Without the new column, the interval is recovered from the row's own timestamps
		expect(currentIntervalDays({ ...legacy, updatedAt: '2026-11-03T00:00:00.000Z' })).toBe(60);
	});

	test('the daily queue holds due words plus limited new words from reached phases', () => {
		const vocab = structuredClone(INITIAL_VOCAB);
		vocab[30] = { ...vocab[30], nextReview: new Date(NOW.getTime() - DAY).toISOString() };
		vocab[31] = { ...vocab[31], nextReview: new Date(NOW.getTime() - 3 * DAY).toISOString() };
		vocab[32] = { ...vocab[32], nextReview: new Date(NOW.getTime() + DAY).toISOString() };

		const queue = buildReviewQueue(vocab, PHASES, 'phase-0', 10, NOW.getTime());
		expect(queue.due.map((v) => v.id)).toEqual([vocab[31].id, vocab[30].id]);
		expect(queue.fresh).toHaveLength(10);
		expect(queue.fresh.every((v) => v.phaseId === 'phase-0' && isNewCard(v))).toBe(true);
		expect(buildReviewQueue(vocab, PHASES, 'phase-1', 5, NOW.getTime()).fresh[0].phaseId).toBe(
			'phase-1'
		);
		expect(buildReviewQueue(vocab, PHASES, 'phase-0', 0, NOW.getTime()).fresh).toHaveLength(0);
		expect(nextDueAt(vocab, NOW.getTime())).toBe(vocab[32].nextReview);
		expect(nextDueAt(createInitialState().vocab, NOW.getTime())).toBeNull();
	});

	test('formatInterval is compact', () => {
		expect([0, 1, 29, 60, 365].map(formatInterval)).toEqual(['10m', '1d', '29d', '2mo', '1y']);
	});
});
