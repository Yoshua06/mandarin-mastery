import path from 'node:path';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

type KitOptions = NonNullable<Parameters<typeof sveltekit>[0]>;
import { defineConfig, loadEnv } from 'vite';

// Supabase is the only third party the browser talks to (REST/Storage over https, Realtime over wss)
const supabaseUrl = loadEnv('production', process.cwd(), 'PUBLIC_').PUBLIC_SUPABASE_URL;
const supabaseOrigins = supabaseUrl
	? [new URL(supabaseUrl).origin, new URL(supabaseUrl).origin.replace(/^http/, 'ws')]
	: [];
type Sources = NonNullable<NonNullable<NonNullable<KitOptions['csp']>['directives']>['connect-src']>;
const supabase = supabaseOrigins as Sources;

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter({
				out: 'build',
				precompress: true
			}),
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					// Component style attributes need unsafe-inline; scripts stay nonce-only
					'style-src': ['self', 'unsafe-inline'],
					// Vite inlines the smallest font subsets as data: URLs
					'font-src': ['self', 'data:'],
					'img-src': ['self', 'data:', 'blob:', ...supabase],
					'media-src': ['self', 'blob:', ...supabase],
					'frame-src': ['self', 'blob:', ...supabase],
					'connect-src': ['self', ...supabase],
					'worker-src': ['self'],
					'manifest-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self'],
					'frame-ancestors': ['self']
				}
			}
		})
	],
	resolve: {
		alias: {
			'#lib': path.resolve('src/lib')
		}
	},
	server: {
		port: 4173,
		strictPort: false
	},
	preview: {
		port: 4173
	},
	build: {
		target: 'es2022'
	}
});
