import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { sinceTimestampSchema } from '#lib/utils/validation';

export const GET: RequestHandler = async ({ url, locals }) => {
	const user = await locals.getAuthUser();
	if (!user) {
		return json({ error: 'Authentication required.' }, { status: 401 });
	}

	const rawSince = url.searchParams.get('since');
	let since: string | null = null;
	if (rawSince) {
		const parsed = sinceTimestampSchema.safeParse(rawSince);
		if (!parsed.success) {
			return json({ error: parsed.error.issues[0]?.message || 'Invalid since cursor.' }, { status: 400 });
		}
		since = parsed.data;
	}

	const t0 = performance.now();
	const { data, error } = await locals.supabase.rpc('get_workspace_snapshot', {
		p_since: since
	});
	const dbMs = (performance.now() - t0).toFixed(1);

	if (error) {
		if (error.code === '42501') {
			return json({ error: 'Authentication required.' }, { status: 401 });
		}
		console.error('get_workspace_snapshot RPC failed:', error.code, error.message);
		return json({ error: 'Failed to load workspace snapshot.' }, { status: 500 });
	}

	return json(data, {
		headers: {
			'Cache-Control': 'private, no-store',
			'Server-Timing': `db_rpc;dur=${dbMs};desc="get_workspace_snapshot"`
		}
	});
};
