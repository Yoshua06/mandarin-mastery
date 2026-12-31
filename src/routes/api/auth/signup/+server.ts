import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { authCredentialsSchema } from '#lib/utils/validation';

export const POST: RequestHandler = async ({ request, locals }) => {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Invalid JSON request body.' }, { status: 400 });
	}

	const parsed = authCredentialsSchema.safeParse(body);
	if (!parsed.success) {
		return json(
			{ error: parsed.error.issues[0]?.message || 'Invalid credentials format.' },
			{ status: 400 }
		);
	}

	const { data, error } = await locals.supabase.auth.signUp(parsed.data);
	if (error) {
		const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 400;
		return json({ error: error.message }, { status });
	}

	return json(
		{
			user: data.user
				? {
						id: data.user.id,
						email: data.user.email ?? null
					}
				: null,
			needsEmailConfirmation: !data.session
		},
		{
			headers: { 'Cache-Control': 'private, no-store' }
		}
	);
};
