import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { Json } from '#lib/types/database';
import { isSafeUserStoragePath, mutationBatchSchema } from '#lib/utils/validation';

const MAX_BATCH_BYTES = 5 * 1024 * 1024; // 5 MB safety limit per batch

export const POST: RequestHandler = async ({ request, locals }) => {
	const user = await locals.getAuthUser();
	if (!user) {
		return json({ error: 'Authentication required.' }, { status: 401 });
	}

	const contentLength = Number(request.headers.get('content-length') || '0');
	if (Number.isFinite(contentLength) && contentLength > MAX_BATCH_BYTES) {
		return json({ error: 'Mutation batch exceeds maximum allowed payload size.' }, { status: 413 });
	}

	let rawText: string;
	try {
		rawText = await request.text();
	} catch {
		return json({ error: 'Unable to read request body.' }, { status: 400 });
	}

	if (rawText.length > MAX_BATCH_BYTES) {
		return json({ error: 'Mutation batch exceeds maximum allowed payload size.' }, { status: 413 });
	}

	let body: unknown;
	try {
		body = JSON.parse(rawText);
	} catch {
		return json({ error: 'Invalid JSON request body.' }, { status: 400 });
	}

	const parsed = mutationBatchSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{
				error: 'Invalid mutation batch payload.',
				details: parsed.error.issues.slice(0, 5).map((i) => ({
					path: i.path.join('.'),
					message: i.message
				}))
			},
			{ status: 400 }
		);
	}

	// Enforce tenant isolation on any material storage_path before hitting Postgres
	for (const op of parsed.data.ops) {
		if (
			op.op === 'upsert_material' &&
			op.data.storage_path &&
			!isSafeUserStoragePath(user.id, op.data.storage_path)
		) {
			return json(
				{ error: 'Invalid or unauthorized storage_path in material mutation.' },
				{ status: 403 }
			);
		}
	}

	const t0 = performance.now();
	const { data, error } = await locals.supabase.rpc('apply_workspace_mutations', {
		p_ops: parsed.data.ops as unknown as Json
	});
	const dbMs = (performance.now() - t0).toFixed(1);

	if (error) {
		if (error.code === '42501') {
			return json({ error: 'Unauthorized workspace mutation.' }, { status: 403 });
		}
		if (error.code?.startsWith('22')) {
			return json({ error: 'Invalid data format in mutation batch.' }, { status: 400 });
		}
		console.error('apply_workspace_mutations RPC failed:', error.code, error.message);
		return json({ error: 'Failed to sync workspace changes.' }, { status: 500 });
	}

	return json(data, {
		headers: {
			'Cache-Control': 'private, no-store',
			'Server-Timing': `db_rpc;dur=${dbMs};desc="apply_workspace_mutations"`
		}
	});
};
