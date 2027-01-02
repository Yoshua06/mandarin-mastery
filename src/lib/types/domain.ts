export type ThemeMode = 'light' | 'dark';
export type LessonStatus = 'not_started' | 'in_progress' | 'completed';
export type LabTabKey = 'pinyin' | 'ear' | 'characters' | 'grammar' | 'typing' | 'flashcards';
export type PracticeSubtab = 'pinyin' | 'ear' | 'characters' | 'vocab' | 'flashcards' | 'typing';
export type StoriesSubtab = 'stories' | 'grammar';
export type MaterialType = 'Study Guide' | 'Note / Markdown' | 'Uploaded File' | string;
export type SyncStatus = 'local' | 'synced' | 'syncing' | 'offline' | 'error';

export interface TimerSplit {
	label: string;
	minutes: number;
}

export interface ExitChecklistItem {
	id: string;
	text: string;
	done: boolean;
}

export interface Phase {
	id: string;
	index: number;
	code: string;
	title: string;
	hanzi: string;
	hsk: string;
	cefr: string;
	targetWords: number;
	targetChars: number;
	estHours: number;
	timeline30m: string;
	focusTag: string;
	description: string;
	timerSplits: TimerSplit[];
	exitChecklist: ExitChecklistItem[];
}

export interface UserProfile {
	script: string;
	dailyGoalMin: number;
	focus: string[];
	activePhaseId: string;
	showPinyinByDefault: boolean;
	theme: ThemeMode;
}

export interface Lesson {
	id: string;
	phaseId: string;
	order: number;
	title: string;
	durationMin: number;
	tags: string[];
	status: LessonStatus;
	completedAt: string | null;
	summary: string;
	guide: string;
	userNotes: string;
	materialIds: string[];
	vocabIds: string[];
	storyId?: string | null;
	showToneQuickBar?: boolean;
	labTab?: LabTabKey;
	updatedAt?: string;
}

export interface Material {
	id: string;
	title: string;
	phaseId: string;
	type: MaterialType;
	tags: string[];
	favorite: boolean;
	notes: string;
	content: string;
	fileId: string | null;
	storagePath?: string | null;
	fileName?: string | null;
	fileSize?: number | null;
	fileMime?: string | null;
	createdAt: string;
	updatedAt?: string;
}

export interface VocabItem {
	id: string;
	hanzi: string;
	pinyin: string;
	tones: string;
	meaning: string;
	category: string;
	phaseId: string;
	example: string;
	exampleEn: string;
	mastery: number;
	nextReview: string | null;
	/** Current spaced-repetition interval in days (absent on words rated before v4). */
	intervalDays?: number | null;
	/** SM-2 ease factor, 1.3–3.0. */
	ease?: number | null;
	updatedAt?: string;
}

export interface StudyLog {
	id: string;
	date: string;
	minutes: number;
	phaseId: string;
	note: string;
	createdAt: string;
	updatedAt?: string;
}

export interface WorkspaceState {
	curriculumVersion: number;
	profile: UserProfile;
	phases: Phase[];
	lessons: Lesson[];
	materials: Material[];
	vocab: VocabItem[];
	studyLogs: StudyLog[];
	createdAt?: string;
	updatedAt?: string;
}

export interface FileRecord {
	id: string;
	name: string;
	mimeType: string;
	size: number;
	blob: Blob;
	updatedAt: string;
}

// Granular Sync Operations (coalesced in IndexedDB outbox & executed atomically via Postgres RPC)
export type SyncMutationOp =
	| {
			op: 'upsert_workspace';
			data: {
				profile?: UserProfile;
				phases?: Phase[];
				curriculum_version?: number;
			};
	  }
	| {
			op: 'upsert_lesson';
			data: {
				id: string;
				phase_id: string;
				sort_order: number;
				title: string;
				duration_min: number;
				tags: string[];
				status: LessonStatus;
				completed_at: string | null;
				summary: string;
				guide: string;
				user_notes: string;
				material_ids: string[];
				vocab_ids: string[];
				story_id: string | null;
				show_tone_quick_bar: boolean;
			};
	  }
	| { op: 'delete_lesson'; id: string }
	| {
			op: 'upsert_material';
			data: {
				id: string;
				title: string;
				phase_id: string;
				type: string;
				tags: string[];
				favorite: boolean;
				notes: string;
				content: string;
				file_id: string | null;
				storage_path: string | null;
				file_name: string | null;
				file_size: number | null;
				file_mime: string | null;
				created_at: string;
			};
	  }
	| { op: 'delete_material'; id: string }
	| {
			op: 'upsert_vocab';
			data: {
				id: string;
				hanzi: string;
				pinyin: string;
				tones: string;
				meaning: string;
				category: string;
				phase_id: string;
				example: string;
				example_en: string;
				mastery: number;
				next_review: string | null;
				interval_days?: number | null;
				ease?: number | null;
			};
	  }
	| { op: 'delete_vocab'; id: string }
	| {
			op: 'upsert_study_log';
			data: {
				id: string;
				study_date: string;
				minutes: number;
				phase_id: string;
				note: string;
				created_at: string;
			};
	  }
	| { op: 'delete_study_log'; id: string };

export interface SyncTombstone {
	entity_type: 'lesson' | 'material' | 'vocab' | 'study_log';
	entity_id: string;
	deleted_at: string;
}

export interface WorkspaceSnapshotResponse {
	mode: 'full' | 'delta';
	exists: boolean;
	server_time: string;
	workspace: {
		user_id: string;
		profile: Partial<UserProfile>;
		phases: Phase[];
		curriculum_version: number;
		created_at: string;
		updated_at: string;
	} | null;
	lessons: Array<Record<string, unknown>>;
	materials: Array<Record<string, unknown>>;
	vocab: Array<Record<string, unknown>>;
	study_logs: Array<Record<string, unknown>>;
	tombstones: SyncTombstone[];
}

export interface TonePairCell {
	pair: string;
	hanzi: string;
	pinyin: string;
	meaning: string;
}

export interface WeeklyScheduleStage {
	id: string;
	label: string;
	subtitle: string;
	days: Array<{
		day: string;
		blocks: string[];
	}>;
}

export interface PinyinToneEntry {
	py?: string;
	zh?: string;
	gap?: boolean;
}

export interface PinyinGroup {
	id: string;
	title: string;
	badge: string;
	tip: string;
	items: Array<{
		base: string;
		tones: PinyinToneEntry[];
	}>;
}

export interface EarTrainerItem {
	zh: string;
	py: string;
	answer: string;
	label?: string;
	meaning: string;
	choices?: string[];
}

export interface CharacterRadical {
	char: string;
	name: string;
	meaning: string;
	examples: string[];
}

export interface CharacterAnatomy {
	char: string;
	py: string;
	meaning: string;
	type: string;
	strokes: number;
	meaningPart: string;
	soundPart: string;
	logic: string;
	words: string[];
}

export interface GradedStory {
	id: string;
	phaseId: string;
	level: string;
	tag: string;
	title: string;
	titleEn: string;
	summary: string;
	lines: Array<{
		speaker: string;
		zh: string;
		py: string;
		en: string;
	}>;
	vocab: Array<{
		hanzi: string;
		pinyin: string;
		meaning: string;
		tones?: string;
		category?: string;
	}>;
	quiz: Array<{
		q: string;
		options: string[];
		answer: number;
	}>;
}

export interface GrammarUnit {
	id: string;
	phaseId: string;
	level: string;
	title: string;
	formula: string;
	explanation: string;
	mistake: string;
	examples: Array<{
		zh: string;
		py: string;
		en: string;
	}>;
}

export interface TypingDrill {
	id: string;
	phaseId: string;
	prompt: string;
	hint: string;
	pinyin: string;
	expected: string;
}

export interface ShadowPrompt {
	zh: string;
	py: string;
	en: string;
}
