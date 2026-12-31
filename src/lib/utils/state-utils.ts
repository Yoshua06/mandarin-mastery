import {
	CURRICULUM_VERSION,
	INITIAL_LESSONS,
	INITIAL_MATERIALS,
	INITIAL_VOCAB,
	PHASES
} from '#lib/data/seed-data';
import type { Lesson, Phase, StudyLog, VocabItem, WorkspaceState } from '#lib/types/domain';

export function uid(prefix = 'id'): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
	}
	return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function shuffleArray<T>(items: readonly T[]): T[] {
	const arr = [...items];
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[arr[i], arr[j]] = [arr[j], arr[i]];
	}
	return arr;
}

export function sortLessonsByCurriculum(lessons: Lesson[], phases: Phase[]): Lesson[] {
	const phaseOrder = new Map(phases.map((p) => [p.id, p.index]));
	return [...lessons].sort((a, b) => {
		const pa = phaseOrder.get(a.phaseId) ?? 99;
		const pb = phaseOrder.get(b.phaseId) ?? 99;
		return pa !== pb ? pa - pb : (a.order || 0) - (b.order || 0);
	});
}

export function isVocabDueForPractice(v: VocabItem, nowIso = new Date().toISOString()): boolean {
	return (v.mastery || 0) < 2 || Boolean(v.nextReview && v.nextReview <= nowIso);
}

export function todayIso(now = new Date()): string {
	return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function formatClock(seconds: number): string {
	const s = Math.max(0, Math.floor(seconds));
	return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function formatBytes(bytes?: number | null): string {
	if (!bytes || bytes <= 0) return '0 B';
	const units = ['B', 'KB', 'MB', 'GB'];
	const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
	return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function stageIdForPhase(phaseId: string): string {
	if (phaseId === 'phase-0') return 'stage-a';
	if (phaseId === 'phase-1' || phaseId === 'phase-2') return 'stage-b';
	if (phaseId === 'phase-3') return 'stage-c';
	return 'stage-d';
}

export function calculateStreak(logs: StudyLog[], now = new Date()): number {
	const dates = new Set(
		(logs || []).filter((l) => (Number(l.minutes) || 0) > 0).map((l) => l.date)
	);
	if (dates.size === 0) return 0;
	let streak = 0;
	const cursor = new Date(now);
	if (!dates.has(todayIso(now))) cursor.setDate(cursor.getDate() - 1);
	while (true) {
		const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
		if (dates.has(key)) {
			streak++;
			cursor.setDate(cursor.getDate() - 1);
		} else {
			break;
		}
	}
	return streak;
}

export function getMinutesForDate(logs: StudyLog[], dateStr: string): number {
	return (logs || [])
		.filter((l) => l.date === dateStr)
		.reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
}

export function getTotalStudyMinutes(logs: StudyLog[]): number {
	return (logs || []).reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
}

export function tagBadgeClass(tag: string): string {
	if (tag === 'Business/Tech' || tag === 'Work') return 'badge-indigo';
	if (tag === 'Travel') return 'badge-gold';
	if (tag === 'Phonetics') return 'badge-vermilion';
	return 'badge-jade';
}

export function computeNextReviewIso(mastery: number, now = new Date()): string {
	const next = new Date(now);
	const days = mastery >= 3 ? 10 : mastery === 2 ? 4 : mastery === 1 ? 1 : 0;
	next.setDate(next.getDate() + days);
	return next.toISOString();
}

export function buildVocabAnkiCsv(vocabList: VocabItem[]): string {
	const rows = (vocabList || []).map((v) =>
		[v.hanzi, v.pinyin, v.meaning, v.example || '', v.exampleEn || '', v.category || '']
			.map((field) => `"${String(field).replace(/"/g, '""')}"`)
			.join(',')
	);
	return '\uFEFF' + ['Hanzi,Pinyin,Meaning,Example,ExampleEn,Tags', ...rows].join('\n');
}

export function hydrateSeedMetadata(saved: WorkspaceState | null | undefined): void {
	if (!saved) return;
	const existingProfile: Partial<WorkspaceState['profile']> = saved.profile || {};
	saved.profile = {
		script: 'Simplified',
		dailyGoalMin: 30,
		focus: ['Everyday & Travel', 'Business/Tech', 'Work'],
		activePhaseId: 'phase-0',
		showPinyinByDefault: true,
		theme: 'light',
		...existingProfile
	};
	if (!Array.isArray(saved.phases) || saved.phases.length === 0) {
		saved.phases = structuredClone(PHASES);
	}
	if (!Array.isArray(saved.lessons)) saved.lessons = [];
	if (!Array.isArray(saved.materials)) saved.materials = [];
	if (!Array.isArray(saved.vocab)) saved.vocab = [];
	if (!Array.isArray(saved.studyLogs)) saved.studyLogs = [];

	const seedLessonMap = new Map(INITIAL_LESSONS.map((l) => [l.id, l]));
	for (const lesson of saved.lessons) {
		const seed = seedLessonMap.get(lesson.id);
		if (seed && !lesson.labTab && seed.labTab) {
			lesson.labTab = seed.labTab;
		}
	}
}

export function migrateStateIfNeeded(saved: WorkspaceState | null | undefined): boolean {
	if (!saved) return false;
	hydrateSeedMetadata(saved);

	if ((saved.curriculumVersion || 1) >= CURRICULUM_VERSION) {
		return false;
	}

	const oldCheckMap = new Map<string, boolean>();
	for (const ph of saved.phases) {
		for (const c of ph.exitChecklist || []) oldCheckMap.set(c.id, Boolean(c.done));
	}
	saved.phases = structuredClone(PHASES).map((ph) => ({
		...ph,
		exitChecklist: ph.exitChecklist.map((c) => ({ ...c, done: oldCheckMap.get(c.id) || false }))
	}));

	const oldLessonMap = new Map(saved.lessons.map((l) => [l.id, l]));
	const seedIds = new Set(INITIAL_LESSONS.map((l) => l.id));
	const migratedSeedLessons = structuredClone(INITIAL_LESSONS).map((fresh) => {
		const prev = oldLessonMap.get(fresh.id);
		if (!prev) return fresh;
		return {
			...fresh,
			status: prev.status || fresh.status,
			completedAt: prev.completedAt || null,
			userNotes: prev.userNotes || ''
		};
	});
	const customLessons = saved.lessons.filter(
		(l) => !seedIds.has(l.id) && !l.id.startsWith('les-p')
	);
	saved.lessons = [...migratedSeedLessons, ...customLessons];

	const userCustomMaterials = saved.materials.filter(
		(m) => m.type === 'Uploaded File' || !m.id.startsWith('mat-')
	);
	saved.materials = [...structuredClone(INITIAL_MATERIALS), ...userCustomMaterials];

	const existingVocabIds = new Set(saved.vocab.map((v) => v.id));
	for (const v of INITIAL_VOCAB) {
		if (!existingVocabIds.has(v.id)) saved.vocab.push(structuredClone(v));
	}

	saved.curriculumVersion = CURRICULUM_VERSION;
	return true;
}
