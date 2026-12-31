import { describe, expect, test } from 'bun:test';
import { createInitialState } from '../src/lib/data/seed-data';
import {
	authCredentialsSchema,
	isSafeUserStoragePath,
	isValidCalendarDate,
	mutationBatchSchema,
	sinceTimestampSchema,
	workspaceBackupSchema
} from '../src/lib/utils/validation';

describe('API validation schemas', () => {
	test('authCredentialsSchema validates email and password bounds', () => {
		expect(
			authCredentialsSchema.safeParse({ email: 'learner@example.com', password: 'secret123' })
				.success
		).toBe(true);
		expect(
			authCredentialsSchema.safeParse({ email: 'not-an-email', password: 'secret123' }).success
		).toBe(false);
		expect(
			authCredentialsSchema.safeParse({ email: 'learner@example.com', password: '123' }).success
		).toBe(false);
	});

	test('isValidCalendarDate rejects impossible calendar dates and handles leap years', () => {
		expect(isValidCalendarDate('2026-12-30')).toBe(true);
		expect(isValidCalendarDate('2028-02-29')).toBe(true);
		expect(isValidCalendarDate('2026-02-29')).toBe(false);
		expect(isValidCalendarDate('2026-02-31')).toBe(false);
		expect(isValidCalendarDate('2026-13-01')).toBe(false);
	});

	test('mutationBatchSchema validates typed ops and rejects invalid dates, timestamps, and whitespace titles', () => {
		const ok = mutationBatchSchema.safeParse({
			ops: [
				{
					op: 'upsert_study_log',
					data: {
						id: 'log-1',
						study_date: '2026-12-30',
						minutes: 30,
						phase_id: 'phase-0',
						note: 'Great session',
						created_at: '2026-12-30T10:00:00.000Z'
					}
				},
				{ op: 'delete_vocab', id: 'v99' }
			]
		});
		expect(ok.success).toBe(true);

		const badDate = mutationBatchSchema.safeParse({
			ops: [
				{
					op: 'upsert_study_log',
					data: {
						id: 'log-1',
						study_date: '2026-02-31',
						minutes: 30,
						phase_id: 'phase-0',
						note: '',
						created_at: '2026-12-30T10:00:00.000Z'
					}
				}
			]
		});
		expect(badDate.success).toBe(false);

		const badTimestamp = mutationBatchSchema.safeParse({
			ops: [
				{
					op: 'upsert_vocab',
					data: {
						id: 'v1',
						hanzi: '你好',
						pinyin: 'nǐ hǎo',
						tones: '3+3',
						meaning: 'Hello',
						category: 'Everyday',
						phase_id: 'phase-0',
						example: '',
						example_en: '',
						mastery: 1,
						next_review: 'not-an-iso-timestamp'
					}
				}
			]
		});
		expect(badTimestamp.success).toBe(false);

		const whitespaceVocab = mutationBatchSchema.safeParse({
			ops: [
				{
					op: 'upsert_vocab',
					data: {
						id: 'v2',
						hanzi: '   ',
						pinyin: 'nǐ hǎo',
						tones: '',
						meaning: 'Hello',
						category: 'Everyday',
						phase_id: 'phase-0',
						example: '',
						example_en: '',
						mastery: 0,
						next_review: null
					}
				}
			]
		});
		expect(whitespaceVocab.success).toBe(false);

		const empty = mutationBatchSchema.safeParse({ ops: [] });
		expect(empty.success).toBe(false);
	});

	test('sinceTimestampSchema accepts ISO timestamps and rejects garbage', () => {
		expect(sinceTimestampSchema.safeParse('2026-12-30T23:17:00.000Z').success).toBe(true);
		expect(sinceTimestampSchema.safeParse('not-a-date').success).toBe(false);
	});

	test('isSafeUserStoragePath prevents path traversal, null bytes, empty filenames, and cross-tenant access', () => {
		const uid = '11111111-2222-3333-4444-555555555555';
		expect(isSafeUserStoragePath(uid, `${uid}/file-abc_notes.pdf`)).toBe(true);
		expect(isSafeUserStoragePath(uid, `${uid}/../other-user/secret.pdf`)).toBe(false);
		expect(isSafeUserStoragePath(uid, 'other-user/file.pdf')).toBe(false);
		expect(isSafeUserStoragePath(uid, `/${uid}/file.pdf`)).toBe(false);
		expect(isSafeUserStoragePath(uid, `${uid}/`)).toBe(false);
		expect(isSafeUserStoragePath(uid, `${uid}/bad\0name.pdf`)).toBe(false);
		expect(isSafeUserStoragePath('', 'file.pdf')).toBe(false);
	});

	test('workspaceBackupSchema validates exported workspaces and rejects corrupted backups', () => {
		const starter = createInitialState();
		expect(workspaceBackupSchema.safeParse(starter).success).toBe(true);
		expect(workspaceBackupSchema.safeParse({ phases: [], lessons: 'broken' }).success).toBe(false);
		expect(
			workspaceBackupSchema.safeParse({
				...starter,
				studyLogs: [{ id: 'l1', date: '2026-02-30', minutes: 15, phaseId: 'phase-0', note: '' }]
			}).success
		).toBe(false);
	});
});
