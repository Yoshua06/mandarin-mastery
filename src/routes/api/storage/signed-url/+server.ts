import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isSafeUserStoragePath } from '#lib/utils/validation';

const STORAGE_BUCKET = 'learning-materials';
const SIGNED_URL_TTL_SEC = 300; // 5 minutes

export const GET: RequestHandler = async ({ url, locals }) => {
	const user = await locals.getAuthUser();
	if (!user) {
		return json({ error: 'Authentication required.' }, { status: 401 });
	}

	const storagePath = (url.searchParams.get('path') || '').trim();
	if (!isSafeUserStoragePath(user.id, storagePath)) {
		return json({ error: 'Invalid or unauthorized storage path.' }, { status: 403 });
	}

	const { data, error } = await locals.supabase.storage
		.from(STORAGE_BUCKET)
		.createSignedUrl(storagePath, SIGNED_URL_TTL_SEC);

	if (error || !data?.signedUrl) {
		return json({ error: error?.message || 'Unable to generate signed URL.' }, { status: 500 });
	}

	return json(
		{
			signedUrl: data.signedUrl,
			expiresIn: SIGNED_URL_TTL_SEC
		},
		{
			headers: {
				'Cache-Control': 'private, max-age=60'
			}
		}
	);
};
