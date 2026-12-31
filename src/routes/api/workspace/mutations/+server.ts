import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { Json } from '#lib/types/database';
import { mutationBatchSchema } from '#lib/utils/validation';

export const POST: RequestHandler = async ({ request, locals }) => {
	const user = await locals.getAuthUser();
	if (!user) {
		return json({ error: 'Authentication required.' }, { status: 401 });
	}

	let body: unknown;
	try {
		body = await request.json();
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

	const t0 = performance.now();
	const { data, error } = await locals.supabase.rpc('apply_workspace_mutations', {
		p_ops: parsed.data.ops as unknown as Json
	});
	const dbMs = (performance.now() - t0).toFixed(1);

	if (error) {
		return json({ error: error.message }, { status: 500 });
	}

	return json(data, {
		headers: {
			'Cache-Control': 'private, no-store',
			'Server-Timing': `db_rpc;dur=${dbMs};desc="apply_workspace_mutations"`
		}
	});
};
