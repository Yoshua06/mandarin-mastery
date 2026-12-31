import type {
	Lesson,
	LessonStatus,
	Material,
	StudyLog,
	SyncMutationOp,
	VocabItem,
	WorkspaceState
} from '#lib/types/domain';

function parseSortOrder(value: unknown): number {
	if (value == null || value === '') return 1;
	const n = Number(value);
	return Number.isFinite(n) ? Math.min(10_000, Math.max(0, Math.round(n))) : 1;
}

export function lessonToOp(lesson: Lesson): Extract<SyncMutationOp, { op: 'upsert_lesson' }> {
	return {
		op: 'upsert_lesson',
		data: {
			id: lesson.id,
			phase_id: lesson.phaseId || 'phase-0',
			sort_order: parseSortOrder(lesson.order),
			title: lesson.title,
			duration_min: Math.min(240, Math.max(5, Number(lesson.durationMin) || 30)),
			tags: Array.isArray(lesson.tags) ? [...lesson.tags] : [],
			status: lesson.status || 'not_started',
			completed_at: lesson.completedAt || null,
			summary: lesson.summary || '',
			guide: lesson.guide || '',
			user_notes: lesson.userNotes || '',
			material_ids: Array.isArray(lesson.materialIds) ? [...lesson.materialIds] : [],
			vocab_ids: Array.isArray(lesson.vocabIds) ? [...lesson.vocabIds] : [],
			story_id: lesson.storyId || null,
			show_tone_quick_bar: Boolean(lesson.showToneQuickBar)
		}
	};
}

export function rowToLesson(r: Record<string, unknown>): Lesson {
	const rawStatus = String(r.status || 'not_started');
	const status: LessonStatus =
		rawStatus === 'completed' || rawStatus === 'in_progress' ? rawStatus : 'not_started';
	return {
		id: String(r.id),
		phaseId: String(r.phase_id || 'phase-0'),
		order: parseSortOrder(r.sort_order),
		title: String(r.title || ''),
		durationMin: Number(r.duration_min) || 30,
		tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
		status,
		completedAt: r.completed_at ? String(r.completed_at) : null,
		summary: String(r.summary || ''),
		guide: String(r.guide || ''),
		userNotes: String(r.user_notes || ''),
		materialIds: Array.isArray(r.material_ids) ? r.material_ids.map(String) : [],
		vocabIds: Array.isArray(r.vocab_ids) ? r.vocab_ids.map(String) : [],
		storyId: r.story_id ? String(r.story_id) : null,
		showToneQuickBar: Boolean(r.show_tone_quick_bar),
		updatedAt: r.updated_at ? String(r.updated_at) : undefined
	};
}

export function materialToOp(mat: Material): Extract<SyncMutationOp, { op: 'upsert_material' }> {
	return {
		op: 'upsert_material',
		data: {
			id: mat.id,
			title: mat.title,
			phase_id: mat.phaseId || 'phase-0',
			type: mat.type || 'Note / Markdown',
			tags: Array.isArray(mat.tags) ? [...mat.tags] : [],
			favorite: Boolean(mat.favorite),
			notes: mat.notes || '',
			content: mat.content || '',
			file_id: mat.fileId || null,
			storage_path: mat.storagePath || null,
			file_name: mat.fileName || null,
			file_size: mat.fileSize != null ? Number(mat.fileSize) : null,
			file_mime: mat.fileMime || null,
			created_at: mat.createdAt || new Date().toISOString()
		}
	};
}

export function rowToMaterial(r: Record<string, unknown>): Material {
	return {
		id: String(r.id),
		title: String(r.title || ''),
		phaseId: String(r.phase_id || 'phase-0'),
		type: String(r.type || 'Note / Markdown'),
		tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
		favorite: Boolean(r.favorite),
		notes: String(r.notes || ''),
		content: String(r.content || ''),
		fileId: r.file_id ? String(r.file_id) : null,
		storagePath: r.storage_path ? String(r.storage_path) : null,
		fileName: r.file_name ? String(r.file_name) : null,
		fileSize: r.file_size != null ? Number(r.file_size) : null,
		fileMime: r.file_mime ? String(r.file_mime) : null,
		createdAt: r.created_at ? String(r.created_at) : new Date().toISOString(),
		updatedAt: r.updated_at ? String(r.updated_at) : undefined
	};
}

export function vocabToOp(v: VocabItem): Extract<SyncMutationOp, { op: 'upsert_vocab' }> {
	return {
		op: 'upsert_vocab',
		data: {
			id: v.id,
			hanzi: v.hanzi,
			pinyin: v.pinyin,
			tones: v.tones || '',
			meaning: v.meaning,
			category: v.category || 'Everyday',
			phase_id: v.phaseId || 'phase-0',
			example: v.example || '',
			example_en: v.exampleEn || '',
			mastery: Math.min(3, Math.max(0, Number(v.mastery) || 0)),
			next_review: v.nextReview || null
		}
	};
}

export function rowToVocab(r: Record<string, unknown>): VocabItem {
	return {
		id: String(r.id),
		hanzi: String(r.hanzi || ''),
		pinyin: String(r.pinyin || ''),
		tones: String(r.tones || ''),
		meaning: String(r.meaning || ''),
		category: String(r.category || 'Everyday'),
		phaseId: String(r.phase_id || 'phase-0'),
		example: String(r.example || ''),
		exampleEn: String(r.example_en || ''),
		mastery: Number(r.mastery) || 0,
		nextReview: r.next_review ? String(r.next_review) : null,
		updatedAt: r.updated_at ? String(r.updated_at) : undefined
	};
}

export function studyLogToOp(l: StudyLog): Extract<SyncMutationOp, { op: 'upsert_study_log' }> {
	return {
		op: 'upsert_study_log',
		data: {
			id: l.id,
			study_date: l.date,
			minutes: Math.min(1440, Math.max(1, Number(l.minutes) || 30)),
			phase_id: l.phaseId || 'phase-0',
			note: l.note || '',
			created_at: l.createdAt || new Date().toISOString()
		}
	};
}

export function rowToStudyLog(r: Record<string, unknown>): StudyLog {
	return {
		id: String(r.id),
		date: String(r.study_date || ''),
		minutes: Number(r.minutes) || 30,
		phaseId: String(r.phase_id || 'phase-0'),
		note: String(r.note || ''),
		createdAt: r.created_at ? String(r.created_at) : new Date().toISOString(),
		updatedAt: r.updated_at ? String(r.updated_at) : undefined
	};
}

export function workspaceToOp(
	state: WorkspaceState
): Extract<SyncMutationOp, { op: 'upsert_workspace' }> {
	return {
		op: 'upsert_workspace',
		data: {
			profile: JSON.parse(JSON.stringify(state.profile)),
			phases: JSON.parse(JSON.stringify(state.phases)),
			curriculum_version: state.curriculumVersion || 3
		}
	};
}

export function buildFullWorkspaceSeedOps(state: WorkspaceState): SyncMutationOp[] {
	const ops: SyncMutationOp[] = [workspaceToOp(state)];
	for (const l of state.lessons || []) ops.push(lessonToOp(l));
	for (const m of state.materials || []) ops.push(materialToOp(m));
	for (const v of state.vocab || []) ops.push(vocabToOp(v));
	for (const log of state.studyLogs || []) ops.push(studyLogToOp(log));
	return ops;
}

/**
 * Generates minimal differential mutation ops to transition cloud state from `previous` to `next`
 * (used for backup import or full curriculum reset).
 */
export function buildWorkspaceReplacementOps(
	previous: WorkspaceState,
	next: WorkspaceState
): SyncMutationOp[] {
	const ops: SyncMutationOp[] = buildFullWorkspaceSeedOps(next);

	const nextLessonIds = new Set(next.lessons.map((l) => l.id));
	for (const old of previous.lessons) {
		if (!nextLessonIds.has(old.id)) ops.push({ op: 'delete_lesson', id: old.id });
	}

	const nextMaterialIds = new Set(next.materials.map((m) => m.id));
	for (const old of previous.materials) {
		if (!nextMaterialIds.has(old.id)) ops.push({ op: 'delete_material', id: old.id });
	}

	const nextVocabIds = new Set(next.vocab.map((v) => v.id));
	for (const old of previous.vocab) {
		if (!nextVocabIds.has(old.id)) ops.push({ op: 'delete_vocab', id: old.id });
	}

	const nextLogIds = new Set(next.studyLogs.map((l) => l.id));
	for (const old of previous.studyLogs) {
		if (!nextLogIds.has(old.id)) ops.push({ op: 'delete_study_log', id: old.id });
	}

	return ops;
}
