import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import { createServerClient } from '@supabase/ssr';
import type { Handle } from '@sveltejs/kit/hooks';
import type { Database } from '#lib/types/database';
import type { AuthUserInfo } from './app';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.supabase = createServerClient<Database>(
		PUBLIC_SUPABASE_URL,
		PUBLIC_SUPABASE_PUBLISHABLE_KEY,
		{
			cookies: {
				getAll: () => event.cookies.getAll(),
				setAll: (cookiesToSet, headers) => {
					cookiesToSet.forEach(({ name, value, options }) => {
						event.cookies.set(name, value, { ...options, path: '/' });
					});
					if (headers && Object.keys(headers).length > 0) {
						event.setHeaders(headers);
					}
				}
			}
		}
	);

	let cachedUser: AuthUserInfo | null | undefined = undefined;

	/**
	 * Verifies JWT signature locally via Supabase JWKS (`getClaims`) instead of
	 * blindly trusting raw session cookies (`getSession`). Cached per request.
	 */
	event.locals.getAuthUser = async () => {
		if (cachedUser !== undefined) return cachedUser;
		try {
			const { data, error } = await event.locals.supabase.auth.getClaims();
			if (error || !data?.claims?.sub) {
				cachedUser = null;
				return null;
			}
			const claims = data.claims;
			cachedUser = {
				id: String(claims.sub),
				email: typeof claims.email === 'string' ? claims.email : null,
				exp: typeof claims.exp === 'number' ? claims.exp : undefined
			};
			return cachedUser;
		} catch {
			cachedUser = null;
			return null;
		}
	};

	const response = await resolve(event, {
		filterSerializedResponseHeaders(name) {
			return name === 'content-range' || name === 'x-supabase-api-version';
		}
	});

	// Production security headers (microphone=(self) kept for built-in Voice Shadowing Studio)
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'SAMEORIGIN');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');

	return response;
};
