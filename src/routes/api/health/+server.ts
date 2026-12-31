import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const startedAt = Date.now();

export const GET: RequestHandler = async () => {
	const isBun = typeof Bun !== 'undefined';
	return json(
		{
			ok: true,
			service: 'hanzipath-mandarin-mastery',
			runtime: isBun ? 'bun' : 'node',
			version: isBun ? Bun.version : process.version,
			uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
			timestamp: new Date().toISOString()
		},
		{
			headers: {
				'Cache-Control': 'no-store'
			}
		}
	);
};
