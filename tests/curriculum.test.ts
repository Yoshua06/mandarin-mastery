import { describe, expect, test } from 'bun:test';
import { EAR_TRAINER_MODES, GRADED_STORIES } from '../src/lib/data/learning-content';
import {
	createInitialState,
	CURRICULUM_VERSION,
	INITIAL_LESSONS,
	INITIAL_VOCAB,
	WEEKLY_SCHEDULES
} from '../src/lib/data/seed-data';
import { CORE_VOCAB_PACK } from '../src/lib/data/vocab-packs';
import { planBlockLink } from '../src/lib/utils/guidance';
import { migrateStateIfNeeded, stableShuffle, uid } from '../src/lib/utils/state-utils';
import type { WorkspaceState } from '../src/lib/types/domain';

const packIds = new Set(CORE_VOCAB_PACK.map((v) => v.id));

/** A workspace as curriculum v3 stored it. */
function v3State(): WorkspaceState {
	const s = createInitialState();
	s.curriculumVersion = 3;
	s.vocab = s.vocab.filter((v) => !packIds.has(v.id));
	s.lessons = s.lessons.map((l) => ({ ...l, guide: l.guide.replace(/\*\* below(?=[\s.,])/g, '** above') }));
	return s;
}

describe('curriculum migration', () => {
	test('v3 → v4 keeps every learner edit and adds only the new words', () => {
		const s = v3State();
		const note = { ...s.materials[0], id: uid('mat'), type: 'Note / Markdown', title: 'Mine' };
		s.materials = [note, ...s.materials.slice(1)];
		s.lessons[1] = {
			...s.lessons[1],
			status: 'completed',
			userNotes: 'keep me',
			title: 'Renamed by me',
			guide: s.lessons[1].guide.replace('- [ ]', '- [x]')
		};
		const deleted = s.vocab[4].id;
		s.vocab = s.vocab.filter((v) => v.id !== deleted);
		s.vocab.push({ ...s.vocab[0], id: uid('v'), hanzi: '朋友', mastery: 2 });
		const before = structuredClone(s);

		expect(migrateStateIfNeeded(s)).toBe(true);
		expect(s.curriculumVersion).toBe(CURRICULUM_VERSION);
		expect(s.materials).toEqual(before.materials);
		expect(s.lessons[1]).toMatchObject({ status: 'completed', userNotes: 'keep me', title: 'Renamed by me' });
		expect(s.lessons[1].guide).toContain('- [x]');
		expect(s.lessons[1].guide).toContain('Open Ear & Tone Trainer** below');
		expect(s.vocab.some((v) => v.id === deleted)).toBe(false);
		expect(s.vocab.filter((v) => v.hanzi === '朋友')).toHaveLength(1);
		expect(s.vocab).toHaveLength(before.vocab.length + CORE_VOCAB_PACK.length - 1);
		expect(migrateStateIfNeeded(s)).toBe(false);
	});

	test('older workspaces keep user-written notes, favourites and linked materials', () => {
		const s = v3State();
		s.curriculumVersion = 1;
		const note = { ...s.materials[0], id: uid('mat'), type: 'Note / Markdown', title: 'Mine' };
		s.materials = [note, { ...s.materials[0], favorite: true }];
		s.lessons[0] = { ...s.lessons[0], materialIds: [...s.lessons[0].materialIds, note.id] };

		expect(migrateStateIfNeeded(s)).toBe(true);
		expect(s.materials.some((m) => m.id === note.id)).toBe(true);
		expect(s.materials.find((m) => m.id === 'mat-guide-tones')?.favorite).toBe(true);
		expect(s.lessons[0].materialIds).toContain(note.id);
		expect(new Set(s.vocab.map((v) => v.id)).size).toBe(s.vocab.length);
	});
});

describe('learning content', () => {
	test('vocabulary ids and hanzi are unique, and tone patterns match the pinyin marks', () => {
		expect(new Set(INITIAL_VOCAB.map((v) => v.id)).size).toBe(INITIAL_VOCAB.length);
		expect(new Set(INITIAL_VOCAB.map((v) => v.hanzi)).size).toBe(INITIAL_VOCAB.length);

		const MARKS: Record<string, string> = { '\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0300': '4' };
		for (const v of CORE_VOCAB_PACK) {
			const marked = [...v.pinyin.normalize('NFD')].map((c) => MARKS[c] ?? '').join('');
			expect(`${v.hanzi} ${marked}`).toBe(`${v.hanzi} ${v.tones.replace(/[+0]/g, '')}`);
			expect(v.example).toContain(v.hanzi);
			expect(v.exampleEn.length).toBeGreaterThan(0);
		}
	});

	test('single-tone quiz answers match their pinyin', () => {
		const MARKS = ['\u0304', '\u0301', '\u030c', '\u0300'];
		for (const item of EAR_TRAINER_MODES.single_tones) {
			expect(item.py.normalize('NFD')).toContain(MARKS[Number(item.answer) - 1]);
		}
	});

	test('story quiz answers do not sit in one predictable position', () => {
		const positions = GRADED_STORIES.flatMap((s) =>
			s.quiz.map((q, i) =>
				stableShuffle(q.options, `${s.id}-${i}`).findIndex((o) => o.index === q.answer)
			)
		);
		const counts = [0, 1, 2].map((p) => positions.filter((x) => x === p).length);
		expect(Math.max(...counts)).toBeLessThan(positions.length * 0.6);
		expect(stableShuffle([1, 2, 3], 'a')).toEqual(stableShuffle([1, 2, 3], 'a'));
	});

	test('schedule blocks link to the right tool', () => {
		expect(planBlockLink('0–10m: Blind Ear Quiz')?.href).toContain('tab=ear');
		expect(planBlockLink('0–10m: Research a topic')).toBeNull();
		for (const stage of Object.values(WEEKLY_SCHEDULES)) expect(stage.days).toHaveLength(7);
		expect(INITIAL_LESSONS.every((l) => !/\*\* above[\s.,]/.test(l.guide))).toBe(true);
	});
});
