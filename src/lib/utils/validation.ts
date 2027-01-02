import { z } from 'zod';
import { isValidCalendarDate } from './state-utils';

export const authCredentialsSchema = z.object({
	email: z.string().trim().email('Please enter a valid email address.').max(254),
	password: z
		.string()
		.min(6, 'Password must be at least 6 characters.')
		.max(128, 'Password is too long.')
});

const lessonStatusSchema = z.enum(['not_started', 'in_progress', 'completed']);

const timerSplitSchema = z.object({
	label: z.string().max(120),
	minutes: z.number().int().min(1).max(240)
});

const exitChecklistItemSchema = z.object({
	id: z.string().min(1).max(120),
	text: z.string().max(400),
	done: z.boolean()
});

const phaseSchema = z.object({
	id: z.string().min(1).max(64),
	index: z.number().int().min(0).max(100),
	code: z.string().max(64),
	title: z.string().max(200),
	hanzi: z.string().max(120),
	hsk: z.string().max(64),
	cefr: z.string().max(32),
	targetWords: z.number().int().min(0),
	targetChars: z.number().int().min(0),
	estHours: z.number().min(0),
	timeline30m: z.string().max(80),
	focusTag: z.string().max(64),
	description: z.string().max(1000),
	timerSplits: z.array(timerSplitSchema).max(12),
	exitChecklist: z.array(exitChecklistItemSchema).max(50)
});

const profileSchema = z.object({
	script: z.string().max(40).optional(),
	dailyGoalMin: z.number().int().min(5).max(240).optional(),
	focus: z.array(z.string().max(64)).max(12).optional(),
	activePhaseId: z.string().max(64).optional(),
	showPinyinByDefault: z.boolean().optional(),
	theme: z.enum(['light', 'dark']).optional()
});

const idSchema = z.string().trim().min(1).max(160);

const isoTimestampSchema = z
	.string()
	.trim()
	.min(1)
	.max(64)
	.refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO timestamp');

const nullableIsoTimestampSchema = isoTimestampSchema.nullable();

export { isValidCalendarDate };

const calendarDateSchema = z
	.string()
	.trim()
	.refine(isValidCalendarDate, 'study_date must be a valid YYYY-MM-DD calendar date');

export const syncMutationOpSchema = z.discriminatedUnion('op', [
	z.object({
		op: z.literal('upsert_workspace'),
		data: z.object({
			profile: profileSchema.optional(),
			phases: z.array(phaseSchema).max(30).optional(),
			curriculum_version: z.number().int().min(1).max(100).optional()
		})
	}),
	z.object({
		op: z.literal('upsert_lesson'),
		data: z.object({
			id: idSchema,
			phase_id: z.string().trim().min(1).max(64),
			sort_order: z.number().int().min(0).max(10000),
			title: z.string().trim().min(1).max(300),
			duration_min: z.number().int().min(5).max(240),
			tags: z.array(z.string().max(64)).max(20),
			status: lessonStatusSchema,
			completed_at: nullableIsoTimestampSchema,
			summary: z.string().max(2000),
			guide: z.string().max(100000),
			user_notes: z.string().max(100000),
			material_ids: z.array(idSchema).max(100),
			vocab_ids: z.array(idSchema).max(200),
			story_id: z.string().max(120).nullable(),
			show_tone_quick_bar: z.boolean()
		})
	}),
	z.object({
		op: z.literal('delete_lesson'),
		id: idSchema
	}),
	z.object({
		op: z.literal('upsert_material'),
		data: z.object({
			id: idSchema,
			title: z.string().trim().min(1).max(300),
			phase_id: z.string().trim().min(1).max(64),
			type: z.string().trim().min(1).max(80),
			tags: z.array(z.string().max(64)).max(20),
			favorite: z.boolean(),
			notes: z.string().max(2000),
			content: z.string().max(250000),
			file_id: z.string().max(160).nullable(),
			storage_path: z.string().max(500).nullable(),
			file_name: z.string().max(300).nullable(),
			file_size: z.number().int().min(0).max(500 * 1024 * 1024).nullable(),
			file_mime: z.string().max(160).nullable(),
			created_at: isoTimestampSchema
		})
	}),
	z.object({
		op: z.literal('delete_material'),
		id: idSchema
	}),
	z.object({
		op: z.literal('upsert_vocab'),
		data: z.object({
			id: idSchema,
			hanzi: z.string().trim().min(1).max(120),
			pinyin: z.string().trim().min(1).max(200),
			tones: z.string().max(40),
			meaning: z.string().trim().min(1).max(400),
			category: z.string().trim().min(1).max(80),
			phase_id: z.string().trim().min(1).max(64),
			example: z.string().max(600),
			example_en: z.string().max(600),
			mastery: z.number().int().min(0).max(3),
			next_review: nullableIsoTimestampSchema,
			interval_days: z.number().int().min(0).max(3650).nullable().optional(),
			ease: z.number().min(1).max(5).nullable().optional()
		})
	}),
	z.object({
		op: z.literal('delete_vocab'),
		id: idSchema
	}),
	z.object({
		op: z.literal('upsert_study_log'),
		data: z.object({
			id: idSchema,
			study_date: calendarDateSchema,
			minutes: z.number().int().min(1).max(1440),
			phase_id: z.string().trim().min(1).max(64),
			note: z.string().max(500),
			created_at: isoTimestampSchema
		})
	}),
	z.object({
		op: z.literal('delete_study_log'),
		id: idSchema
	})
]);

export const mutationBatchSchema = z.object({
	ops: z.array(syncMutationOpSchema).min(1).max(500)
});

export const sinceTimestampSchema = z
	.string()
	.trim()
	.min(1)
	.max(64)
	.refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO timestamp for since cursor');

export function isSafeUserStoragePath(userId: string, storagePath: string): boolean {
	if (!userId || !storagePath || storagePath.length > 500) return false;
	if (
		storagePath.includes('..') ||
		storagePath.startsWith('/') ||
		storagePath.includes('\\') ||
		storagePath.includes('\0')
	) {
		return false;
	}
	return storagePath.startsWith(`${userId}/`) && storagePath.length > userId.length + 1;
}

const backupLessonSchema = z.object({
	id: idSchema,
	phaseId: z.string().trim().min(1).max(64),
	order: z.number().int().min(0).max(10000).default(1),
	title: z.string().trim().min(1).max(300),
	durationMin: z.number().int().min(5).max(240).default(30),
	tags: z.array(z.string().max(64)).max(20).default([]),
	status: lessonStatusSchema.default('not_started'),
	completedAt: nullableIsoTimestampSchema.default(null),
	summary: z.string().max(2000).default(''),
	guide: z.string().max(100000).default(''),
	userNotes: z.string().max(100000).default(''),
	materialIds: z.array(idSchema).max(100).default([]),
	vocabIds: z.array(idSchema).max(200).default([]),
	storyId: z.string().max(120).nullable().optional(),
	showToneQuickBar: z.boolean().optional(),
	labTab: z
		.enum(['pinyin', 'ear', 'characters', 'grammar', 'typing', 'flashcards'])
		.optional()
});

const backupMaterialSchema = z.object({
	id: idSchema,
	title: z.string().trim().min(1).max(300),
	phaseId: z.string().trim().min(1).max(64),
	type: z.string().trim().min(1).max(80).default('Note / Markdown'),
	tags: z.array(z.string().max(64)).max(20).default([]),
	favorite: z.boolean().default(false),
	notes: z.string().max(2000).default(''),
	content: z.string().max(250000).default(''),
	fileId: z.string().max(160).nullable().default(null),
	storagePath: z.string().max(500).nullable().optional(),
	fileName: z.string().max(300).nullable().optional(),
	fileSize: z.number().int().min(0).max(500 * 1024 * 1024).nullable().optional(),
	fileMime: z.string().max(160).nullable().optional(),
	createdAt: isoTimestampSchema.default(() => new Date().toISOString())
});

const backupVocabSchema = z.object({
	id: idSchema,
	hanzi: z.string().trim().min(1).max(120),
	pinyin: z.string().trim().min(1).max(200),
	tones: z.string().max(40).default(''),
	meaning: z.string().trim().min(1).max(400),
	category: z.string().trim().min(1).max(80).default('Everyday'),
	phaseId: z.string().trim().min(1).max(64).default('phase-0'),
	example: z.string().max(600).default(''),
	exampleEn: z.string().max(600).default(''),
	mastery: z.number().int().min(0).max(3).default(0),
	nextReview: nullableIsoTimestampSchema.default(null),
	intervalDays: z.number().int().min(0).max(3650).nullable().optional(),
	ease: z.number().min(1).max(5).nullable().optional()
});

const backupStudyLogSchema = z.object({
	id: idSchema,
	date: calendarDateSchema,
	minutes: z.number().int().min(1).max(1440),
	phaseId: z.string().trim().min(1).max(64).default('phase-0'),
	note: z.string().max(500).default(''),
	createdAt: isoTimestampSchema.default(() => new Date().toISOString())
});

export const workspaceBackupSchema = z.object({
	curriculumVersion: z.number().int().min(1).max(100).default(1),
	profile: profileSchema.default({}),
	phases: z.array(phaseSchema).min(1).max(30),
	lessons: z.array(backupLessonSchema).max(500),
	materials: z.array(backupMaterialSchema).max(500).default([]),
	vocab: z.array(backupVocabSchema).max(5000).default([]),
	studyLogs: z.array(backupStudyLogSchema).max(5000).default([]),
	createdAt: isoTimestampSchema.optional(),
	updatedAt: isoTimestampSchema.optional()
});
