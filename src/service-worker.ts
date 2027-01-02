/// <reference lib="webworker" />
import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self } from '$app/service-worker';

/**
 * Offline support. Code and icons are cached on install; each page is cached in its anonymous
 * form, because learner data lives in IndexedDB. Signed-in HTML and API responses are never stored.
 */
const CACHE = `hanzipath-${version}`;
const PAGES = ['/', '/guide', '/lessons', '/stories', '/practice', '/vault', '/schedule'];
const base = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const toPath = (path: string) => `${base}/${path.replace(/^\//, '')}`;
const FILES = new Set([
	...immutable.map((f) => toPath(f.path)),
	...assets.map((f) => toPath(f.path)).filter((p) => !p.endsWith('/og-image.png'))
]);

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			await cache.addAll([...FILES]);
			await Promise.all(
				PAGES.map(async (page) => {
					const url = toPath(page);
					const res = await fetch(url, { credentials: 'omit', cache: 'no-store' });
					if (res.ok) await cache.put(url, res);
				})
			);
		})()
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key.startsWith('hanzipath-') && key !== CACHE) await caches.delete(key);
			}
		})()
	);
});

async function offlinePage(pathname: string): Promise<Response> {
	const cache = await caches.open(CACHE);
	const key = pathname === `${base}/` ? pathname : pathname.replace(/\/$/, '');
	return (await cache.match(key)) ?? (await cache.match(toPath('/'))) ?? Response.error();
}

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	if (FILES.has(url.pathname)) {
		event.respondWith(
			caches
				.open(CACHE)
				.then((cache) => cache.match(url.pathname))
				.then((hit) => hit ?? fetch(request))
		);
	} else if (request.mode === 'navigate') {
		event.respondWith(fetch(request).catch(() => offlinePage(url.pathname)));
	}
});
