import path from 'node:path';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter({
				out: 'build',
				precompress: true
			})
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
