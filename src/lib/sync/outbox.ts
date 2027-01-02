import { CURRICULUM_VERSION, PHASES } from '#lib/data/seed-data';
import type {
	SyncMutationOp,
	VocabItem,
	WorkspaceSnapshotResponse,
	WorkspaceState
} from '#lib/types/domain';
import { hydrateSeedMetadata, sortLessonsByCurriculum } from '#lib/utils/state-utils';
import { rowToLesson, rowToMaterial, rowToStudyLog, rowToVocab } from './mapper';

export function opEntityKey(op: SyncMutationOp): string {
	switch (op.op) {
		case 'upsert_workspace':
			return 'workspace';
		case 'upsert_lesson':
			return `lesson:${op.data.id}`;
		case 'delete_lesson':
			return `lesson:${op.id}`;
		case 'upsert_material':
			return `material:${op.data.id}`;
		case 'delete_material':
			return `material:${op.id}`;
		case 'upsert_vocab':
			return `vocab:${op.data.id}`;
		case 'delete_vocab':
			return `vocab:${op.id}`;
		case 'upsert_study_log':
			return `study_log:${op.data.id}`;
		case 'delete_study_log':
			return `study_log:${op.id}`;
	}
}

/**
 * Coalesces rapid or repeated mutations targeting the same row into a single minimal operation.
 * Preserves relative ordering of the latest state per entity and merges partial workspace updates.
 */
export function coalesceMutationOps(
	existing: SyncMutationOp[],
	incoming: SyncMutationOp[]
): SyncMutationOp[] {
	const merged = new Map<string, SyncMutationOp>();

	const applyOne = (op: SyncMutationOp) => {
		const key = opEntityKey(op);
		const prev = merged.get(key);

		if (op.op === 'upsert_workspace' && prev && prev.op === 'upsert_workspace') {
			merged.set(key, {
				op: 'upsert_workspace',
				data: {
					...prev.data,
					...op.data
				}
			});
			return;
		}

		// Re-insert at the end so flush order reflects latest mutation intent
		merged.delete(key);
		merged.set(key, op);
	};

	for (const op of existing) applyOne(op);
	for (const op of incoming) applyOne(op);

	return Array.from(merged.values());
}

/**
 * Keeps locally known scheduling fields when a server row lacks them (database not migrated yet)
 * but still describes the same review.
 */
function keepSchedule(current: VocabItem[], incoming: VocabItem[]): VocabItem[] {
	if (incoming.every((v) => v.intervalDays != null)) return incoming;
	const known = new Map(current.map((v) => [v.id, v]));
	return incoming.map((v) => {
		const prev = known.get(v.id);
		if (v.intervalDays != null || prev?.intervalDays == null) return v;
		if (!v.nextReview || !prev.nextReview) return v;
		if (Date.parse(v.nextReview) !== Date.parse(prev.nextReview)) return v;
		return { ...v, intervalDays: prev.intervalDays, ease: prev.ease };
	});
}

function upsertById<T extends { id: string }>(
	list: T[],
	incoming: T[],
	prependNew = false
): T[] {
	if (incoming.length === 0) return list;
	const indexMap = new Map(list.map((item, idx) => [item.id, idx]));
	const next = [...list];
	const additions: T[] = [];

	for (const item of incoming) {
		const existingIdx = indexMap.get(item.id);
		if (existingIdx !== undefined) {
			next[existingIdx] = item;
		} else {
			additions.push(item);
		}
	}

	return prependNew ? [...additions, ...next] : [...next, ...additions];
}

/**
 * Applies either a full workspace bootstrap snapshot OR an incremental ?since= delta snapshot
 * (including delete tombstones) onto the current client state.
 */
export function applyWorkspaceSnapshot(
	current: WorkspaceState,
	snapshot: WorkspaceSnapshotResponse
): WorkspaceState | null {
	if (!snapshot.exists) {
		return null;
	}

	if (snapshot.mode === 'full') {
		const ws = snapshot.workspace;
		const phases =
			Array.isArray(ws?.phases) && ws.phases.length > 0 ? ws.phases : structuredClone(PHASES);
		const fullState: WorkspaceState = {
			curriculumVersion: ws?.curriculum_version || CURRICULUM_VERSION,
			profile: {
				script: 'Simplified',
				dailyGoalMin: 30,
				focus: ['Everyday & Travel', 'Business/Tech', 'Work'],
				activePhaseId: 'phase-0',
				showPinyinByDefault: true,
				theme: 'light',
				...(ws?.profile || {})
			},
			phases,
			lessons: sortLessonsByCurriculum((snapshot.lessons || []).map(rowToLesson), phases),
			materials: (snapshot.materials || []).map(rowToMaterial),
			vocab: keepSchedule(current.vocab, (snapshot.vocab || []).map(rowToVocab)),
			studyLogs: (snapshot.study_logs || []).map(rowToStudyLog),
			createdAt: ws?.created_at || current.createdAt,
			updatedAt: ws?.updated_at || snapshot.server_time
		};
		hydrateSeedMetadata(fullState);
		return fullState;
	}

	// Incremental delta merge: only touch rows returned since last cursor + remove tombstones
	const nextPhases =
		snapshot.workspace &&
		Array.isArray(snapshot.workspace.phases) &&
		snapshot.workspace.phases.length > 0
			? snapshot.workspace.phases
			: current.phases;

	const next: WorkspaceState = {
		...current,
		phases: nextPhases,
		lessons: sortLessonsByCurriculum(
			upsertById(current.lessons, (snapshot.lessons || []).map(rowToLesson), false),
			nextPhases
		),
		materials: upsertById(current.materials, (snapshot.materials || []).map(rowToMaterial), true),
		vocab: upsertById(
			current.vocab,
			keepSchedule(current.vocab, (snapshot.vocab || []).map(rowToVocab)),
			true
		),
		studyLogs: upsertById(current.studyLogs, (snapshot.study_logs || []).map(rowToStudyLog), true),
		updatedAt: snapshot.server_time
	};

	if (snapshot.workspace) {
		next.curriculumVersion = snapshot.workspace.curriculum_version || next.curriculumVersion;
		next.profile = { ...next.profile, ...(snapshot.workspace.profile || {}) };
	}

	if (snapshot.tombstones && snapshot.tombstones.length > 0) {
		const delLessons = new Set<string>();
		const delMaterials = new Set<string>();
		const delVocab = new Set<string>();
		const delLogs = new Set<string>();

		for (const t of snapshot.tombstones) {
			if (t.entity_type === 'lesson') delLessons.add(t.entity_id);
			else if (t.entity_type === 'material') delMaterials.add(t.entity_id);
			else if (t.entity_type === 'vocab') delVocab.add(t.entity_id);
			else if (t.entity_type === 'study_log') delLogs.add(t.entity_id);
		}

		if (delLessons.size) next.lessons = next.lessons.filter((l) => !delLessons.has(l.id));
		if (delMaterials.size) next.materials = next.materials.filter((m) => !delMaterials.has(m.id));
		if (delVocab.size) next.vocab = next.vocab.filter((v) => !delVocab.has(v.id));
		if (delLogs.size) next.studyLogs = next.studyLogs.filter((l) => !delLogs.has(l.id));
	}

	hydrateSeedMetadata(next);
	return next;
}

export interface RealtimeRowChange {
	table: 'user_workspaces' | 'lessons' | 'materials' | 'vocab_items' | 'study_logs';
	eventType: 'INSERT' | 'UPDATE' | 'DELETE';
	newRow: Record<string, unknown> | null;
	oldRow: Record<string, unknown> | null;
}

export function realtimeChangeEntityKey(change: RealtimeRowChange): string | null {
	if (change.table === 'user_workspaces') return 'workspace';
	const rawId = change.eventType === 'DELETE' ? change.oldRow?.id : change.newRow?.id;
	if (!rawId) return null;
	const id = String(rawId);
	switch (change.table) {
		case 'lessons':
			return `lesson:${id}`;
		case 'materials':
			return `material:${id}`;
		case 'vocab_items':
			return `vocab:${id}`;
		case 'study_logs':
			return `study_log:${id}`;
	}
}

/**
 * Zero-refetch Realtime row patcher: applies a single Postgres Change WebSocket payload
 * directly to WorkspaceState in O(N) memory without any HTTP requests.
 */
export function applyRealtimeRowChange(
	current: WorkspaceState,
	change: RealtimeRowChange
): WorkspaceState {
	const next: WorkspaceState = { ...current };

	if (change.table === 'user_workspaces') {
		if ((change.eventType === 'INSERT' || change.eventType === 'UPDATE') && change.newRow) {
			const row = change.newRow;
			if (row.profile && typeof row.profile === 'object') {
				next.profile = { ...next.profile, ...(row.profile as Partial<WorkspaceState['profile']>) };
			}
			if (Array.isArray(row.phases) && row.phases.length > 0) {
				next.phases = row.phases as WorkspaceState['phases'];
			}
			if (typeof row.curriculum_version === 'number') {
				next.curriculumVersion = row.curriculum_version;
			}
			next.updatedAt = String(row.updated_at || new Date().toISOString());
		}
		return next;
	}

	if (change.table === 'lessons') {
		if (change.eventType === 'DELETE') {
			const id = change.oldRow?.id ? String(change.oldRow.id) : null;
			if (id) next.lessons = current.lessons.filter((l) => l.id !== id);
		} else if (change.newRow) {
			const mapped = rowToLesson(change.newRow);
			next.lessons = sortLessonsByCurriculum(upsertById(current.lessons, [mapped], false), next.phases);
			hydrateSeedMetadata(next);
		}
		return next;
	}

	if (change.table === 'materials') {
		if (change.eventType === 'DELETE') {
			const id = change.oldRow?.id ? String(change.oldRow.id) : null;
			if (id) next.materials = current.materials.filter((m) => m.id !== id);
		} else if (change.newRow) {
			const mapped = rowToMaterial(change.newRow);
			next.materials = upsertById(current.materials, [mapped], true);
		}
		return next;
	}

	if (change.table === 'vocab_items') {
		if (change.eventType === 'DELETE') {
			const id = change.oldRow?.id ? String(change.oldRow.id) : null;
			if (id) next.vocab = current.vocab.filter((v) => v.id !== id);
		} else if (change.newRow) {
			const mapped = rowToVocab(change.newRow);
			next.vocab = upsertById(current.vocab, keepSchedule(current.vocab, [mapped]), true);
		}
		return next;
	}

	if (change.table === 'study_logs') {
		if (change.eventType === 'DELETE') {
			const id = change.oldRow?.id ? String(change.oldRow.id) : null;
			if (id) next.studyLogs = current.studyLogs.filter((l) => l.id !== id);
		} else if (change.newRow) {
			const mapped = rowToStudyLog(change.newRow);
			next.studyLogs = upsertById(current.studyLogs, [mapped], true);
		}
		return next;
	}

	return next;
}
