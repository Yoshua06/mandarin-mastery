import { describe, expect, test } from 'bun:test';
import { createInitialState } from '../src/lib/data/seed-data';
import { buildChangedRowOps, lessonToOp, materialToOp, vocabToOp } from '../src/lib/sync/mapper';
import { applyWorkspaceSnapshot } from '../src/lib/sync/outbox';
import {
	flushIsolatingRejects,
	mergeGuestProgress,
	replayPendingOps
} from '../src/lib/sync/reconcile';
import type {
	Material,
	SyncMutationOp,
	VocabItem,
	WorkspaceSnapshotResponse,
	WorkspaceState
} from '../src/lib/types/domain';
import { scheduleReview } from '../src/lib/utils/srs';
import { uid } from '../src/lib/utils/state-utils';
import { mutationBatchSchema } from '../src/lib/utils/validation';

const note = (over: Partial<Material> = {}): Material => ({
	id: uid('mat'),
	title: 'My notes',
	phaseId: 'phase-0',
	type: 'Note / Markdown',
	tags: [],
	favorite: false,
	notes: '',
	content: 'mine',
	fileId: null,
	createdAt: '2027-01-01T00:00:00.000Z',
	...over
});
const word = (over: Partial<VocabItem> = {}): VocabItem => ({
	...createInitialState().vocab[0],
	id: uid('v'),
	hanzi: '猫',
	...over
});
const snapshotOf = (s: WorkspaceState): WorkspaceSnapshotResponse => ({
	mode: 'full',
	exists: true,
	server_time: '2027-01-02T00:00:00.000Z',
	workspace: {
		user_id: 'u',
		profile: s.profile,
		phases: s.phases,
		curriculum_version: s.curriculumVersion,
		created_at: '2027-01-01T00:00:00Z',
		updated_at: '2027-01-01T00:00:00Z'
	},
	lessons: s.lessons.map((l) => lessonToOp(l).data),
	materials: s.materials.map((m) => materialToOp(m).data),
	vocab: s.vocab.map((v) => vocabToOp(v).data),
	study_logs: [],
	tombstones: []
});

describe('mergeGuestProgress', () => {
	test('an untouched guest workspace changes nothing in the account', () => {
		const { ops } = mergeGuestProgress(createInitialState(), createInitialState());
		expect(ops).toEqual([]);
	});

	test('guest lessons, notes, words, logs and milestones survive signing in', () => {
		const local = createInitialState();
		const cloud = createInitialState();
		local.lessons[0] = {
			...local.lessons[0],
			status: 'completed',
			completedAt: '2027-01-01T00:00:00.000Z',
			userNotes: 'guest note',
			guide: local.lessons[0].guide.replace('- [ ]', '- [x]')
		};
		cloud.lessons[0] = { ...cloud.lessons[0], status: 'in_progress', userNotes: 'cloud note' };
		cloud.lessons[1] = { ...cloud.lessons[1], status: 'completed' };
		const mine = note();
		local.materials.unshift(mine);
		local.vocab[3] = { ...local.vocab[3], ...scheduleReview(local.vocab[3], 'easy') };
		local.vocab.unshift(word());
		local.studyLogs = [
			{ id: 'log-a', date: '2027-01-01', minutes: 30, phaseId: 'phase-0', note: '', createdAt: '2027-01-01T00:00:00Z' }
		];
		local.phases[0].exitChecklist[0].done = true;

		const { state, ops } = mergeGuestProgress(local, cloud);
		expect(state.lessons[0].status).toBe('completed');
		expect(state.lessons[0].userNotes).toContain('cloud note');
		expect(state.lessons[0].userNotes).toContain('guest note');
		expect(state.lessons[0].guide).toContain('- [x]');
		expect(state.lessons[1].status).toBe('completed');
		expect(state.materials.some((m) => m.id === mine.id)).toBe(true);
		expect(state.vocab.find((v) => v.id === local.vocab[4].id)?.mastery).toBe(2);
		expect(state.vocab.filter((v) => v.hanzi === '猫')).toHaveLength(1);
		expect(state.studyLogs).toHaveLength(1);
		expect(state.phases[0].exitChecklist[0].done).toBe(true);
		expect(ops.every((o) => o.op.startsWith('upsert'))).toBe(true);
		expect(ops).toHaveLength(6);
		expect(mutationBatchSchema.safeParse({ ops }).success).toBe(true);
	});

	test('merging twice adds nothing, and cloud deletions or better progress are respected', () => {
		const local = createInitialState();
		const cloud = createInitialState();
		local.lessons[0].userNotes = 'guest note';
		cloud.vocab = cloud.vocab.slice(1);
		cloud.lessons = cloud.lessons.slice(0, -1);
		cloud.vocab[0] = { ...cloud.vocab[0], mastery: 3, intervalDays: 40, nextReview: '2027-03-01T00:00:00Z' };

		const first = mergeGuestProgress(local, cloud).state;
		expect(first.vocab).toHaveLength(cloud.vocab.length);
		expect(first.lessons).toHaveLength(cloud.lessons.length);
		expect(first.vocab[0].intervalDays).toBe(40);
		expect(mergeGuestProgress(local, first).ops).toEqual([]);
	});

	test('a word added on both sides under different ids is not duplicated', () => {
		const local = createInitialState();
		const cloud = createInitialState();
		local.vocab.unshift(word());
		cloud.vocab.unshift(word());
		expect(mergeGuestProgress(local, cloud).state.vocab.filter((v) => v.hanzi === '猫')).toHaveLength(1);
	});
});

describe('replayPendingOps', () => {
	test('a stale server snapshot cannot roll back unsynced edits, adds or deletes', () => {
		const local = createInitialState();
		const server = snapshotOf(local);
		const pending: SyncMutationOp[] = [
			lessonToOp({ ...local.lessons[0], userNotes: 'typed offline' }),
			vocabToOp(word()),
			{ op: 'delete_vocab', id: local.vocab[5].id }
		];
		const pulled = applyWorkspaceSnapshot(local, server) as WorkspaceState;
		const state = replayPendingOps(pulled, pending);
		expect(state.lessons[0].userNotes).toBe('typed offline');
		expect(state.lessons[0].labTab === local.lessons[0].labTab).toBe(true);
		expect(state.vocab.some((v) => v.hanzi === '猫')).toBe(true);
		expect(state.vocab.some((v) => v.id === local.vocab[5].id)).toBe(false);
	});

	test('a database without interval columns does not erase the local schedule', () => {
		const local = createInitialState();
		local.vocab[0] = {
			...local.vocab[0],
			mastery: 3,
			intervalDays: 90,
			ease: 2.7,
			nextReview: '2027-04-01T00:00:00.000Z'
		};
		const server = snapshotOf(local);
		server.vocab = server.vocab.map(({ interval_days: _i, ease: _e, ...row }) => ({
			...row,
			next_review: row.next_review ? '2027-04-01T00:00:00+00:00' : null
		}));
		const pulled = applyWorkspaceSnapshot(local, server) as WorkspaceState;
		expect(pulled.vocab[0].intervalDays).toBe(90);
		expect(pulled.vocab[0].ease).toBe(2.7);
	});
});

describe('flushIsolatingRejects', () => {
	const ops = Array.from({ length: 9 }, (_, i): SyncMutationOp => ({ op: 'delete_vocab', id: `v${i}` }));
	const bad = new Error('400');
	const isRejection = (e: unknown) => e === bad;

	test('one invalid row is reported and every other row still syncs', async () => {
		const sent: string[] = [];
		const res = await flushIsolatingRejects(
			ops,
			async (batch) => {
				if (batch.some((o) => 'id' in o && o.id === 'v4')) throw bad;
				for (const o of batch) if ('id' in o) sent.push(o.id);
				return 'ok';
			},
			isRejection
		);
		expect(res.rejected).toEqual([ops[4]]);
		expect(sent).toHaveLength(8);
	});

	test('network failures and blanket rejections keep the whole batch queued', async () => {
		const offline = new Error('offline');
		expect(flushIsolatingRejects(ops, () => Promise.reject(offline), isRejection)).rejects.toBe(offline);
		expect(flushIsolatingRejects(ops, () => Promise.reject(bad), isRejection)).rejects.toBe(bad);
	});
});

describe('mapper limits', () => {
	test('oversized fields are trimmed to what the server accepts', () => {
		const s = createInitialState();
		const long = 'x'.repeat(300_000);
		const ops = [
			lessonToOp({ ...s.lessons[0], title: long, summary: long, guide: long, tags: Array(40).fill(long), durationMin: 12.6 }),
			materialToOp(note({ title: long, notes: long, content: long, fileName: long, fileSize: 1.5 })),
			vocabToOp(word({ meaning: long, example: long, tones: long, mastery: 1.4 }))
		];
		expect(mutationBatchSchema.safeParse({ ops }).success).toBe(true);
	});

	test('buildChangedRowOps only sends rows that differ', () => {
		const a = createInitialState();
		const b = { ...a, vocab: a.vocab.map((v, i) => (i === 2 ? { ...v, mastery: 2 } : v)) };
		expect(buildChangedRowOps(a, b).map((o) => o.op)).toEqual(['upsert_vocab']);
	});
});
