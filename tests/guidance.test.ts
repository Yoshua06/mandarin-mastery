import { describe, expect, test } from 'bun:test';
import { GLOSSARY, GLOSSARY_BY_ID } from '../src/lib/data/glossary';
import { INITIAL_LESSONS, WEEKLY_SCHEDULES } from '../src/lib/data/seed-data';
import { findNextLesson, planBlockLink, splitPlanBlock } from '../src/lib/utils/guidance';

describe('guidance helpers & beginner glossary', () => {
	test('findNextLesson prefers in_progress in active phase, then not_started, then any unfinished', () => {
		const lessons = structuredClone(INITIAL_LESSONS);
		expect(findNextLesson(lessons, 'phase-0')?.id).toBe('les-p0-1');

		lessons[0].status = 'completed';
		expect(findNextLesson(lessons, 'phase-0')?.id).toBe('les-p0-2');

		for (const l of lessons.filter((item) => item.phaseId === 'phase-0')) {
			l.status = 'completed';
		}
		expect(findNextLesson(lessons, 'phase-0')?.phaseId).toBe('phase-1');
	});

	test('splitPlanBlock separates time ranges from activity descriptions', () => {
		expect(splitPlanBlock('0–10m: Blind Ear Quiz (Pinyin contrasts)')).toEqual({
			time: '0–10 min',
			task: 'Blind Ear Quiz (Pinyin contrasts)'
		});
		expect(splitPlanBlock('Light review of notes')).toEqual({
			time: '',
			task: 'Light review of notes'
		});
	});

	test('planBlockLink resolves key weekly schedule tasks to valid in-app routes', () => {
		expect(planBlockLink('0–10m: Pinyin Chart (j/q/x)')?.href).toBe('/practice?tab=pinyin');
		expect(planBlockLink('0–10m: Blind Ear & Tone Quiz (15 rounds)')?.href).toBe(
			'/practice?tab=ear'
		);
		expect(planBlockLink('10–22m: Graded Story: 第一杯咖啡 (First Coffee)')?.href).toBe(
			'/stories?tab=stories'
		);
		expect(planBlockLink('22–30m: Flashcards review')?.href).toBe('/practice?tab=flashcards');
		expect(planBlockLink('22–30m: Typing Drill (first 8 words)')?.href).toBe(
			'/practice?tab=typing'
		);
		expect(planBlockLink('22–30m: Character Explorer (6 radicals)')?.href).toBe(
			'/practice?tab=characters'
		);

		// Verify all Stage A blocks map to a clickable destination
		for (const day of WEEKLY_SCHEDULES['stage-a'].days) {
			for (const blk of day.blocks) {
				expect(planBlockLink(blk)).not.toBeNull();
			}
		}
	});

	test('glossary entries are unique and indexed cleanly', () => {
		expect(GLOSSARY.length).toBeGreaterThanOrEqual(12);
		for (const entry of GLOSSARY) {
			expect(GLOSSARY_BY_ID[entry.id]).toEqual(entry);
			expect(entry.short.length).toBeGreaterThan(10);
			expect(entry.long.length).toBeGreaterThan(10);
		}
	});
});
