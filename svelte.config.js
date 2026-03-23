import adapter from '@sveltejs/adapter-node';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: [],

	kit: {
		adapter: adapter({
			out: 'build',
			precompress: true,
			bodySize: 10 * 1024 * 1024 // 10MB for photo uploads
		}),
		alias: {
			$lib: './src/lib',
			$components: './src/lib/components',
			$server: './src/lib/server'
		}
	}
};

export default config;
