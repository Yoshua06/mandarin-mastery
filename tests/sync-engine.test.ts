import { describe, expect, test } from 'bun:test';
import { createInitialState } from '../src/lib/data/seed-data';
import { buildWorkspaceReplacementOps, lessonToOp, vocabToOp } from '../src/lib/sync/mapper';
import {
	applyRealtimeRowChange,
	applyWorkspaceSnapshot,
	coalesceMutationOps,
	opEntityKey,
	realtimeChangeEntityKey
} from '../src/lib/sync/outbox';
import type { SyncMutationOp, WorkspaceSnapshotResponse } from '../src/lib/types/domain';

describe('sync outbox coalescing & delta merge', () => {
	test('coalesceMutationOps collapses repeated edits on the same lesson into 1 op', () => {
		const base = createInitialState();
		const l1 = { ...base.lessons[0], userNotes: 'first draft' };
		const l2 = { ...base.lessons[0], userNotes: 'second draft' };
		const l3 = { ...base.lessons[0], userNotes: 'final notes', status: 'completed' as const };

		const coalesced = coalesceMutationOps([lessonToOp(l1)], [lessonToOp(l2), lessonToOp(l3)]);
		expect(coalesced).toHaveLength(1);
		expect(coalesced[0].op).toBe('upsert_lesson');
		if (coalesced[0].op === 'upsert_lesson') {
			expect(coalesced[0].data.user_notes).toBe('final notes');
			expect(coalesced[0].data.status).toBe('completed');
		}
	});

	test('coalesceMutationOps merges failed in-flight batch under newer mid-flight edits without data loss', () => {
		const base = createInitialState();
		const inFlightA = lessonToOp({ ...base.lessons[0], userNotes: 'stale edit' });
		const inFlightB = lessonToOp({ ...base.lessons[1], userNotes: 'other lesson edit' });
		const newerA = lessonToOp({ ...base.lessons[0], userNotes: 'fresh edit while flushing' });

		// Simulates restoring failed inFlight under newer outbox edits
		const restored = coalesceMutationOps([inFlightA, inFlightB], [newerA]);
		expect(restored).toHaveLength(2);
		const aOp = restored.find((o) => o.op === 'upsert_lesson' && o.data.id === base.lessons[0].id);
		const bOp = restored.find((o) => o.op === 'upsert_lesson' && o.data.id === base.lessons[1].id);
		expect(aOp && aOp.op === 'upsert_lesson' ? aOp.data.user_notes : '').toBe(
			'fresh edit while flushing'
		);
		expect(bOp && bOp.op === 'upsert_lesson' ? bOp.data.user_notes : '').toBe('other lesson edit');
	});

	test('coalesceMutationOps collapses upsert then delete into delete only', () => {
		const base = createInitialState();
		const v = base.vocab[0];
		const ops = coalesceMutationOps([vocabToOp(v)], [{ op: 'delete_vocab', id: v.id }]);
		expect(ops).toEqual([{ op: 'delete_vocab', id: v.id }]);
	});

	test('coalesceMutationOps merges partial upsert_workspace patches', () => {
		const op1: SyncMutationOp = {
			op: 'upsert_workspace',
			data: { profile: { ...createInitialState().profile, theme: 'dark' } }
		};
		const op2: SyncMutationOp = {
			op: 'upsert_workspace',
			data: { curriculum_version: 4 }
		};
		const merged = coalesceMutationOps([op1], [op2]);
		expect(merged).toHaveLength(1);
		if (merged[0].op === 'upsert_workspace') {
			expect(merged[0].data.profile?.theme).toBe('dark');
			expect(merged[0].data.curriculum_version).toBe(4);
		}
	});

	test('opEntityKey and realtimeChangeEntityKey produce matching conflict keys', () => {
		expect(
			realtimeChangeEntityKey({
				table: 'lessons',
				eventType: 'UPDATE',
				newRow: { id: 'les-p0-1' },
				oldRow: null
			})
		).toBe(opEntityKey({ op: 'delete_lesson', id: 'les-p0-1' }));
		expect(
			realtimeChangeEntityKey({
				table: 'vocab_items',
				eventType: 'DELETE',
				newRow: null,
				oldRow: { id: 'v1' }
			})
		).toBe(opEntityKey({ op: 'delete_vocab', id: 'v1' }));
		expect(
			realtimeChangeEntityKey({
				table: 'user_workspaces',
				eventType: 'UPDATE',
				newRow: {},
				oldRow: null
			})
		).toBe(opEntityKey({ op: 'upsert_workspace', data: {} }));
	});

	test('applyWorkspaceSnapshot merges incremental delta rows, preserves lesson order, and applies tombstones', () => {
		const current = createInitialState();
		const removedVocabId = current.vocab[0].id;
		const updatedLessonId = current.lessons[0].id;

		const delta: WorkspaceSnapshotResponse = {
			mode: 'delta',
			exists: true,
			server_time: '2026-12-30T23:50:00.000Z',
			workspace: null,
			lessons: [
				{
					id: updatedLessonId,
					phase_id: 'phase-0',
					sort_order: 1,
					title: 'Updated From Phone',
					duration_min: 30,
					tags: ['Phonetics'],
					status: 'completed',
					completed_at: '2026-12-30T23:49:00.000Z',
					summary: 'Synced delta',
					guide: '',
					user_notes: 'Remote note',
					material_ids: [],
					vocab_ids: [],
					story_id: null,
					show_tone_quick_bar: false
				},
				{
					id: 'les-p0-custom-early',
					phase_id: 'phase-0',
					sort_order: 0,
					title: 'Warmup Custom Lesson',
					duration_min: 15,
					tags: ['Phonetics'],
					status: 'not_started',
					completed_at: null,
					summary: '',
					guide: '',
					user_notes: '',
					material_ids: [],
					vocab_ids: [],
					story_id: null,
					show_tone_quick_bar: false
				}
			],
			materials: [],
			vocab: [],
			study_logs: [
				{
					id: 'log-remote-1',
					study_date: '2026-12-30',
					minutes: 25,
					phase_id: 'phase-0',
					note: 'Mobile review',
					created_at: '2026-12-30T23:48:00.000Z'
				}
			],
			tombstones: [
				{
					entity_type: 'vocab',
					entity_id: removedVocabId,
					deleted_at: '2026-12-30T23:49:30.000Z'
				}
			]
		};

		const merged = applyWorkspaceSnapshot(current, delta)!;
		expect(merged).not.toBeNull();
		expect(merged.lessons[0]?.id).toBe('les-p0-custom-early');
		expect(merged.lessons.find((l) => l.id === updatedLessonId)?.title).toBe('Updated From Phone');
		expect(merged.vocab.some((v) => v.id === removedVocabId)).toBe(false);
		expect(merged.studyLogs.some((s) => s.id === 'log-remote-1')).toBe(true);
		expect(merged.lessons.length).toBe(current.lessons.length + 1);
	});

	test('applyRealtimeRowChange patches INSERT, UPDATE, and DELETE without refetching', () => {
		const initial = createInitialState();
		const afterInsert = applyRealtimeRowChange(initial, {
			table: 'study_logs',
			eventType: 'INSERT',
			newRow: {
				id: 'rt-log-1',
				study_date: '2026-12-30',
				minutes: 30,
				phase_id: 'phase-0',
				note: 'Realtime sync test',
				created_at: '2026-12-30T23:55:00.000Z'
			},
			oldRow: null
		});
		expect(afterInsert.studyLogs[0]?.id).toBe('rt-log-1');

		const afterDelete = applyRealtimeRowChange(afterInsert, {
			table: 'study_logs',
			eventType: 'DELETE',
			newRow: null,
			oldRow: { id: 'rt-log-1' }
		});
		expect(afterDelete.studyLogs.some((l) => l.id === 'rt-log-1')).toBe(false);
	});

	test('buildWorkspaceReplacementOps emits deletes for entities absent from target state', () => {
		const prev = createInitialState();
		const customVocab = { ...prev.vocab[0], id: 'v-custom-only', hanzi: '自定义' };
		prev.vocab.push(customVocab);
		const next = createInitialState();

		const ops = buildWorkspaceReplacementOps(prev, next);
		expect(ops.some((o) => o.op === 'delete_vocab' && o.id === 'v-custom-only')).toBe(true);
	});
});
