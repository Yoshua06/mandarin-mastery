import { PUBLIC_SUPABASE_PUBLISHABLE_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import { createServerClient } from '@supabase/ssr';
import type { Handle } from '@sveltejs/kit/hooks';
import type { Database } from '#lib/types/database';
import type { AuthUserInfo } from './app';

export const handle: Handle = async ({ event, resolve }) => {
	const authResponseHeaders = new Map<string, string>();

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
					if (headers) {
						for (const [key, value] of Object.entries(headers)) {
							if (value) authResponseHeaders.set(key.toLowerCase(), value);
						}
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

	// Apply headers emitted by @supabase/ssr during session refresh/sign-in/sign-out
	for (const [key, value] of authResponseHeaders.entries()) {
		if (!response.headers.has(key)) {
			response.headers.set(key, value);
		}
	}

	// Ensure authenticated SSR pages and API responses are never cached by shared proxies/CDNs
	if (cachedUser) {
		if (!response.headers.has('cache-control')) {
			response.headers.set('Cache-Control', 'private, no-store');
		}
		const existingVary = response.headers.get('vary');
		if (!existingVary) {
			response.headers.set('Vary', 'Cookie');
		} else if (!existingVary.toLowerCase().includes('cookie')) {
			response.headers.set('Vary', `${existingVary}, Cookie`);
		}
	}

	// Production security headers (microphone=(self) kept for built-in Voice Shadowing Studio)
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('X-Frame-Options', 'SAMEORIGIN');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
	response.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
	if (event.url.protocol === 'https:') {
		response.headers.set('Strict-Transport-Security', 'max-age=31536000');
	}
	response.headers.set('X-Permitted-Cross-Domain-Policies', 'none');

	return response;
};
