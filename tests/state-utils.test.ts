import { describe, expect, test } from 'bun:test';
import { GRADED_STORIES, GRAMMAR_LIBRARY } from '../src/lib/data/learning-content';
import {
	INITIAL_LESSONS,
	INITIAL_MATERIALS,
	INITIAL_VOCAB,
	PHASES
} from '../src/lib/data/seed-data';
import {
	buildVocabAnkiCsv,
	calculateStreak,
	computeNextReviewIso,
	formatBytes,
	formatClock,
	getMinutesForDate,
	getTotalStudyMinutes,
	isVocabDueForPractice,
	migrateStateIfNeeded,
	shuffleArray,
	stageIdForPhase,
	todayIso,
	uid
} from '../src/lib/utils/state-utils';
import type { StudyLog, VocabItem, WorkspaceState } from '../src/lib/types/domain';

describe('state-utils', () => {
	test('formatClock formats mm:ss accurately and clamps negatives', () => {
		expect(formatClock(1800)).toBe('30:00');
		expect(formatClock(65)).toBe('01:05');
		expect(formatClock(0)).toBe('00:00');
		expect(formatClock(-15)).toBe('00:00');
	});

	test('formatBytes formats human-readable byte sizes', () => {
		expect(formatBytes(0)).toBe('0 B');
		expect(formatBytes(512)).toBe('512 B');
		expect(formatBytes(2048)).toBe('2.0 KB');
		expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
	});

	test('stageIdForPhase maps all phases to correct weekly schedule stage', () => {
		expect(stageIdForPhase('phase-0')).toBe('stage-a');
		expect(stageIdForPhase('phase-1')).toBe('stage-b');
		expect(stageIdForPhase('phase-2')).toBe('stage-b');
		expect(stageIdForPhase('phase-3')).toBe('stage-c');
		expect(stageIdForPhase('phase-4')).toBe('stage-d');
		expect(stageIdForPhase('phase-6')).toBe('stage-d');
	});

	test('calculateStreak counts consecutive study days including yesterday grace period', () => {
		const ref = new Date('2026-12-30T12:00:00Z');
		const logs: StudyLog[] = [
			{ id: '1', date: '2026-12-30', minutes: 30, phaseId: 'phase-0', note: '', createdAt: '' },
			{ id: '2', date: '2026-12-29', minutes: 20, phaseId: 'phase-0', note: '', createdAt: '' },
			{ id: '3', date: '2026-12-28', minutes: 15, phaseId: 'phase-0', note: '', createdAt: '' },
			{ id: '4', date: '2026-12-26', minutes: 30, phaseId: 'phase-0', note: '', createdAt: '' }
		];
		expect(calculateStreak(logs, ref)).toBe(3);
		expect(getMinutesForDate(logs, '2026-12-30')).toBe(30);
		expect(getTotalStudyMinutes(logs)).toBe(95);

		// Streak stays alive if yesterday was studied even before today's session
		expect(calculateStreak(logs.slice(1), ref)).toBe(2);
		expect(todayIso(ref)).toBe('2026-12-30');
	});

	test('computeNextReviewIso schedules SRS intervals by mastery level', () => {
		const base = new Date('2026-12-30T00:00:00.000Z');
		expect(computeNextReviewIso(0, base)).toBe('2026-12-30T00:00:00.000Z');
		expect(computeNextReviewIso(1, base)).toBe('2026-12-31T00:00:00.000Z');
		expect(computeNextReviewIso(2, base)).toBe('2027-01-03T00:00:00.000Z');
		expect(computeNextReviewIso(3, base)).toBe('2027-01-09T00:00:00.000Z');
	});

	test('isVocabDueForPractice unifies mastery < 2 and due nextReview checks', () => {
		const now = '2026-12-30T12:00:00.000Z';
		const base: VocabItem = {
			id: 'v1',
			hanzi: '你好',
			pinyin: 'nǐ hǎo',
			tones: '3+3',
			meaning: 'Hello',
			category: 'Everyday',
			phaseId: 'phase-0',
			example: '',
			exampleEn: '',
			mastery: 2,
			nextReview: '2027-01-05T00:00:00.000Z'
		};
		expect(isVocabDueForPractice(base, now)).toBe(false);
		expect(isVocabDueForPractice({ ...base, nextReview: '2026-12-29T00:00:00.000Z' }, now)).toBe(
			true
		);
		expect(isVocabDueForPractice({ ...base, mastery: 1 }, now)).toBe(true);
	});

	test('uid generates unique IDs and shuffleArray preserves elements without mutating input', () => {
		const ids = new Set(Array.from({ length: 100 }, () => uid('item')));
		expect(ids.size).toBe(100);

		const original = [1, 2, 3, 4, 5, 6, 7, 8];
		const shuffled = shuffleArray(original);
		expect(original).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
		expect([...shuffled].sort((a, b) => a - b)).toEqual(original);
	});

	test('migrateStateIfNeeded safely handles partial legacy objects missing arrays', () => {
		const legacy = {
			curriculumVersion: 1,
			profile: { activePhaseId: 'phase-1' },
			phases: [],
			lessons: []
		} as unknown as WorkspaceState;
		expect(migrateStateIfNeeded(legacy)).toBe(true);
		expect(legacy.vocab.length).toBeGreaterThan(0);
		expect(legacy.materials.length).toBeGreaterThan(0);
		expect(Array.isArray(legacy.studyLogs)).toBe(true);
	});

	test('buildVocabAnkiCsv emits UTF-8 BOM and properly escapes quotes', () => {
		const vocab: VocabItem[] = [
			{
				id: 'v1',
				hanzi: '你好',
				pinyin: 'nǐ hǎo',
				tones: '3+3',
				meaning: 'Hello, "hi"',
				category: 'Everyday',
				phaseId: 'phase-0',
				example: '你好！',
				exampleEn: 'Hello!',
				mastery: 1,
				nextReview: null
			}
		];
		const csv = buildVocabAnkiCsv(vocab);
		expect(csv.startsWith('\uFEFFHanzi,Pinyin,Meaning,Example,ExampleEn,Tags\n')).toBe(true);
		expect(csv).toContain('"你好","nǐ hǎo","Hello, ""hi""","你好！","Hello!","Everyday"');
	});

	test('curriculum data has zero dangling IDs and every phase 0-6 has lessons, stories, grammar, and vocab', () => {
		const phaseIds = new Set(PHASES.map((p) => p.id));
		const matIds = new Set(INITIAL_MATERIALS.map((m) => m.id));
		const vocabIds = new Set(INITIAL_VOCAB.map((v) => v.id));
		const storyIds = new Set(GRADED_STORIES.map((s) => s.id));

		for (const l of INITIAL_LESSONS) {
			expect(phaseIds.has(l.phaseId)).toBe(true);
			if (l.storyId) expect(storyIds.has(l.storyId)).toBe(true);
			for (const mid of l.materialIds) expect(matIds.has(mid)).toBe(true);
			for (const vid of l.vocabIds) expect(vocabIds.has(vid)).toBe(true);
		}

		for (const p of PHASES) {
			expect(INITIAL_LESSONS.some((l) => l.phaseId === p.id)).toBe(true);
			expect(GRADED_STORIES.some((s) => s.phaseId === p.id)).toBe(true);
			expect(GRAMMAR_LIBRARY.some((g) => g.phaseId === p.id)).toBe(true);
			expect(INITIAL_VOCAB.some((v) => v.phaseId === p.id)).toBe(true);
		}
	});
});
