import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals }) => {
	const { error } = await locals.supabase.auth.signOut({ scope: 'local' });
	if (error) {
		return json({ error: error.message }, { status: 500 });
	}
	return json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } });
};
