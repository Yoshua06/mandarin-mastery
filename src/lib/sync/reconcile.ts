import { INITIAL_LESSONS, INITIAL_VOCAB } from '#lib/data/seed-data';
import type { Lesson, SyncMutationOp, VocabItem, WorkspaceState } from '#lib/types/domain';
import { currentIntervalDays } from '#lib/utils/srs';
import {
	isUserCreatedMaterial,
	patchSeedGuideText,
	sortLessonsByCurriculum
} from '#lib/utils/state-utils';
import { buildChangedRowOps } from './mapper';
import { applyRealtimeRowChange, type RealtimeRowChange } from './outbox';

function opToRowChange(op: SyncMutationOp): RealtimeRowChange {
	const upsert = (table: RealtimeRowChange['table'], data: object): RealtimeRowChange => ({
		table,
		eventType: 'UPDATE',
		newRow: data as Record<string, unknown>,
		oldRow: null
	});
	const remove = (table: RealtimeRowChange['table'], id: string): RealtimeRowChange => ({
		table,
		eventType: 'DELETE',
		newRow: null,
		oldRow: { id }
	});

	switch (op.op) {
		case 'upsert_workspace':
			return upsert('user_workspaces', op.data);
		case 'upsert_lesson':
			return upsert('lessons', op.data);
		case 'upsert_material':
			return upsert('materials', op.data);
		case 'upsert_vocab':
			return upsert('vocab_items', op.data);
		case 'upsert_study_log':
			return upsert('study_logs', op.data);
		case 'delete_lesson':
			return remove('lessons', op.id);
		case 'delete_material':
			return remove('materials', op.id);
		case 'delete_vocab':
			return remove('vocab_items', op.id);
		case 'delete_study_log':
			return remove('study_logs', op.id);
	}
}

/**
 * Re-applies unsynced local mutations on top of a server snapshot, so a pull can never
 * roll back an edit that has not reached the server yet.
 */
export function replayPendingOps(state: WorkspaceState, ops: SyncMutationOp[]): WorkspaceState {
	return ops.reduce((acc, op) => applyRealtimeRowChange(acc, opToRowChange(op)), state);
}

export interface IsolatedFlushResult<T> {
	lastResult: T | null;
	rejected: SyncMutationOp[];
}

/**
 * Sends a batch, and when the server rejects it as invalid, bisects to find the offending rows.
 * One bad row is reported instead of blocking every later change. If nothing at all is accepted
 * the original error is rethrown, because that points at a systemic problem, not a bad row.
 */
export async function flushIsolatingRejects<T>(
	ops: SyncMutationOp[],
	send: (batch: SyncMutationOp[]) => Promise<T>,
	isRejection: (err: unknown) => boolean
): Promise<IsolatedFlushResult<T>> {
	let lastResult: T | null = null;
	let firstError: unknown = null;
	const rejected: SyncMutationOp[] = [];

	const attempt = async (batch: SyncMutationOp[]): Promise<void> => {
		try {
			lastResult = await send(batch);
		} catch (err) {
			if (!isRejection(err)) throw err;
			firstError ??= err;
			if (batch.length === 1) {
				rejected.push(batch[0]);
				return;
			}
			const mid = Math.ceil(batch.length / 2);
			await attempt(batch.slice(0, mid));
			await attempt(batch.slice(mid));
		}
	};

	await attempt(ops);
	if (lastResult === null && firstError) throw firstError;
	return { lastResult, rejected };
}

const STATUS_RANK = { not_started: 0, in_progress: 1, completed: 2 } as const;
const SEED_LESSON_IDS = new Set(INITIAL_LESSONS.map((l) => l.id));
const SEED_VOCAB_IDS = new Set(INITIAL_VOCAB.map((v) => v.id));

const stripChecks = (guide: string) => patchSeedGuideText(guide).replace(/- \[[xX]\]/g, '- [ ]');

function mergeChecklists(cloud: string, local: string): string {
	if (stripChecks(cloud) !== stripChecks(local)) return cloud;
	const localChecks = [...local.matchAll(/- \[([ xX])\]/g)].map((m) => m[1] !== ' ');
	let i = 0;
	return cloud.replace(/- \[([ xX])\]/g, (box, mark: string) =>
		localChecks[i++] || mark !== ' ' ? '- [x]' : box
	);
}

function mergeNotes(cloud: string, local: string): string {
	const mine = local.trim();
	if (!mine || cloud.includes(mine)) return cloud;
	return cloud.trim() ? `${cloud.trimEnd()}\n\n---\n\n${mine}` : local;
}

function mergeLesson(cloud: Lesson, local: Lesson, ownMaterialIds: Set<string>): Lesson {
	const ahead = STATUS_RANK[local.status] > STATUS_RANK[cloud.status];
	return {
		...cloud,
		status: ahead ? local.status : cloud.status,
		completedAt: ahead ? local.completedAt : cloud.completedAt,
		userNotes: mergeNotes(cloud.userNotes || '', local.userNotes || ''),
		guide: mergeChecklists(cloud.guide || '', local.guide || ''),
		materialIds: [
			...new Set([...cloud.materialIds, ...local.materialIds.filter((id) => ownMaterialIds.has(id))])
		]
	};
}

function mergeVocab(cloud: VocabItem, local: VocabItem): VocabItem {
	if (!local.nextReview || currentIntervalDays(local) <= currentIntervalDays(cloud)) return cloud;
	return {
		...cloud,
		mastery: local.mastery,
		nextReview: local.nextReview,
		intervalDays: local.intervalDays,
		ease: local.ease
	};
}

function hasLessonProgress(l: Lesson): boolean {
	return l.status !== 'not_started' || Boolean(l.userNotes?.trim());
}

/**
 * Folds progress made before signing in into an existing cloud workspace.
 * The cloud copy wins on conflicts; guest work only ever adds to it.
 */
export function mergeGuestProgress(
	local: WorkspaceState,
	cloud: WorkspaceState
): { state: WorkspaceState; ops: SyncMutationOp[] } {
	const ownMaterialIds = new Set(local.materials.filter(isUserCreatedMaterial).map((m) => m.id));
	const localLessons = new Map(local.lessons.map((l) => [l.id, l]));
	const cloudLessonIds = new Set(cloud.lessons.map((l) => l.id));
	const lessons = cloud.lessons.map((c) => {
		const mine = localLessons.get(c.id);
		return mine ? mergeLesson(c, mine, ownMaterialIds) : c;
	});
	for (const l of local.lessons) {
		if (cloudLessonIds.has(l.id)) continue;
		// A built-in lesson missing from the cloud was deleted there: only revive it if it holds work.
		if (!SEED_LESSON_IDS.has(l.id) || hasLessonProgress(l)) lessons.push(l);
	}

	const localMaterials = new Map(local.materials.map((m) => [m.id, m]));
	const cloudMaterialIds = new Set(cloud.materials.map((m) => m.id));
	const materials = [
		...local.materials
			.filter((m) => !cloudMaterialIds.has(m.id) && isUserCreatedMaterial(m))
			.map((m) => ({ ...m, storagePath: null })),
		...cloud.materials.map((c) =>
			localMaterials.get(c.id)?.favorite && !c.favorite ? { ...c, favorite: true } : c
		)
	];
	const materialIds = new Set(materials.map((m) => m.id));

	const localById = new Map(local.vocab.map((v) => [v.id, v]));
	const localByHanzi = new Map(local.vocab.map((v) => [v.hanzi, v]));
	const cloudVocabIds = new Set(cloud.vocab.map((v) => v.id));
	const cloudHanzi = new Set(cloud.vocab.map((v) => v.hanzi));
	const vocab = [
		...local.vocab.filter(
			(v) =>
				!cloudVocabIds.has(v.id) &&
				!cloudHanzi.has(v.hanzi) &&
				(!SEED_VOCAB_IDS.has(v.id) || Boolean(v.nextReview))
		),
		...cloud.vocab.map((c) => {
			const mine = localById.get(c.id) ?? localByHanzi.get(c.hanzi);
			return mine ? mergeVocab(c, mine) : c;
		})
	];

	const cloudLogIds = new Set(cloud.studyLogs.map((l) => l.id));
	const studyLogs = [...local.studyLogs.filter((l) => !cloudLogIds.has(l.id)), ...cloud.studyLogs];

	const doneLocally = new Set(
		local.phases.flatMap((p) => p.exitChecklist.filter((c) => c.done).map((c) => c.id))
	);
	const phases = cloud.phases.map((p) => ({
		...p,
		exitChecklist: p.exitChecklist.map((c) => ({ ...c, done: c.done || doneLocally.has(c.id) }))
	}));

	const state: WorkspaceState = {
		...cloud,
		phases,
		lessons: sortLessonsByCurriculum(
			lessons.map((l) => {
				const kept = l.materialIds.filter((id) => materialIds.has(id));
				return kept.length === l.materialIds.length ? l : { ...l, materialIds: kept };
			}),
			phases
		),
		materials,
		vocab,
		studyLogs
	};
	return { state, ops: buildChangedRowOps(cloud, state) };
}
