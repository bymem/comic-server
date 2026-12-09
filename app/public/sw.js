// Service worker: makes the web app installable and quick to open. It caches only the app's own files
// (code, fonts, icons); the API, pages and covers always come from the server, so nothing goes stale.
const cacheName = 'app-files'
// Each deploy brings new code files (their names change); older ones beyond this many are dropped
const maxFiles = 80

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
	const request = event.request
	const url = new URL(request.url)
	if (request.method !== 'GET' || url.origin !== self.location.origin) {
		return
	}

	// Pages: always the server's latest; the last one seen only when the server can't be reached
	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request)
				.then((response) => {
					if (response.ok) {
						const copy = response.clone()
						caches.open(cacheName).then((cache) => cache.put('/', copy))
					}
					return response
				})
				.catch(() => caches.match('/'))
		)
		return
	}

	// The app's own files never change under the same name: from the cache once fetched
	if (/^\/(_expo\/static|fonts|icons)\//.test(url.pathname)) {
		event.respondWith(fromCache(request))
	}
})

async function fromCache(request) {
	const cache = await caches.open(cacheName)
	const hit = await cache.match(request)
	if (hit) {
		return hit
	}
	const response = await fetch(request)
	if (response.ok) {
		await cache.put(request, response.clone())
		const keys = await cache.keys()
		// Oldest first (the order they were stored in)
		for (const old of keys.slice(0, Math.max(0, keys.length - maxFiles))) {
			await cache.delete(old)
		}
	}
	return response
}
