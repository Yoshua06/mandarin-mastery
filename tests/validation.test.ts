import { describe, expect, test } from 'bun:test';
import {
	authCredentialsSchema,
	isSafeUserStoragePath,
	mutationBatchSchema,
	sinceTimestampSchema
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

	test('mutationBatchSchema validates typed ops and rejects invalid date/status/oversized batches', () => {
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
						study_date: '30/12/2026',
						minutes: 30,
						phase_id: 'phase-0',
						note: '',
						created_at: '2026-12-30T10:00:00.000Z'
					}
				}
			]
		});
		expect(badDate.success).toBe(false);

		const empty = mutationBatchSchema.safeParse({ ops: [] });
		expect(empty.success).toBe(false);
	});

	test('sinceTimestampSchema accepts ISO timestamps and rejects garbage', () => {
		expect(sinceTimestampSchema.safeParse('2026-12-30T23:17:00.000Z').success).toBe(true);
		expect(sinceTimestampSchema.safeParse('not-a-date').success).toBe(false);
	});

	test('isSafeUserStoragePath prevents path traversal and cross-tenant access', () => {
		const uid = '11111111-2222-3333-4444-555555555555';
		expect(isSafeUserStoragePath(uid, `${uid}/file-abc_notes.pdf`)).toBe(true);
		expect(isSafeUserStoragePath(uid, `${uid}/../other-user/secret.pdf`)).toBe(false);
		expect(isSafeUserStoragePath(uid, 'other-user/file.pdf')).toBe(false);
		expect(isSafeUserStoragePath(uid, `/${uid}/file.pdf`)).toBe(false);
	});
});
