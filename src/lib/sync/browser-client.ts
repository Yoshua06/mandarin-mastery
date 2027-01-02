import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '#lib/types/database';

let clientPromise: Promise<SupabaseClient<Database> | null> | null = null;

/** Loads supabase-js on demand, so visitors who never sign in don't download it. */
export function getBrowserSupabase(): Promise<SupabaseClient<Database> | null> {
	clientPromise ??= import('@supabase/ssr')
		.then(({ createBrowserClient }) =>
			createBrowserClient<Database>(PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY)
		)
		.catch((err) => {
			console.error('Could not load the sync client:', err);
			clientPromise = null;
			return null;
		});
	return clientPromise;
}
