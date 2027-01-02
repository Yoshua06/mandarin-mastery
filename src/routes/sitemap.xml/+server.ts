import type { RequestHandler } from './$types';

const PATHS = ['/', '/guide', '/lessons', '/stories', '/practice', '/vault', '/schedule'];

export const GET: RequestHandler = ({ url }) => {
	const urls = PATHS.map((p) => `  <url><loc>${url.origin}${p}</loc></url>`).join('\n');
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
		{
			headers: {
				'Content-Type': 'application/xml; charset=utf-8',
				'Cache-Control': 'public, max-age=3600'
			}
		}
	);
};
