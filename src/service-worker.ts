import { build, files, version } from '$service-worker';

const CACHE = `cache-${version}`;
const ASSETS = [...build, ...files];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE).then((cache) => {
			cache.addAll(ASSETS);
		})
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys().then(async (keys) => {
			for (const key of keys) {
				if (key !== CACHE) {
					await caches.delete(key);
				}
			}
		})
	);
});

self.addEventListener('fetch', (event) => {
	const url = new URL(event.request.url);

	// Skip cross-origin requests
	if (url.origin !== location.origin) {
		return;
	}

	// Cache-first for assets
	if (ASSETS.includes(url.pathname)) {
		event.respondWith(
			caches.match(event.request).then((response) => {
				return response || fetch(event.request);
			})
		);
		return;
	}

	// Network-first for API requests
	if (url.pathname.startsWith('/api/')) {
		event.respondWith(
			fetch(event.request)
				.then((response) => {
					if (response.ok) {
						const cache = caches.open(CACHE);
						cache.then((c) => c.put(event.request, response.clone()));
					}
					return response;
				})
				.catch(() => {
					return caches.match(event.request) || new Response('Offline', { status: 503 });
				})
		);
		return;
	}

	// Stale-while-revalidate for other requests
	event.respondWith(
		caches.match(event.request).then((response) => {
			const fetchPromise = fetch(event.request).then((response) => {
				if (response.ok) {
					const cache = caches.open(CACHE);
					cache.then((c) => c.put(event.request, response.clone()));
				}
				return response;
			});

			return response || fetchPromise;
		})
	);
});
