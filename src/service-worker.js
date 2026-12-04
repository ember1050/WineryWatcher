// Service worker source. The build step in vite.config.ts replaces the quoted
// placeholders with a content-based version and the hashed build assets.
const VERSION = '__SW_VERSION__'
const BUILD_ASSETS = '__SW_BUILD_ASSETS__'

const CACHE_PREFIX = 'winerywatcher-'
const CACHE_NAME = `${CACHE_PREFIX}${VERSION}`
const toScopeUrl = (path) => new URL(path, self.registration.scope).href
const SHELL_URL = toScopeUrl('./')
const PRECACHE_URLS = ['./', 'manifest.webmanifest', 'icon.svg', ...BUILD_ASSETS].map(
  toScopeUrl,
)

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // 'reload' bypasses the browser's HTTP cache, which could otherwise seed
      // this version's cache with files from the previous deploy.
      .then((cache) =>
        cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))),
      )
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    // Hosts such as GitHub Pages let browsers reuse a page for 10 minutes.
    // A navigation request can't be given a different cache mode, so the page
    // is requested again with 'no-cache', which revalidates it every time.
    const page = new Request(request.url, { cache: 'no-cache', redirect: 'manual' })
    event.respondWith(networkFirst(page, SHELL_URL))
  } else if (url.pathname.includes('/assets/')) {
    event.respondWith(cacheFirst(request))
  } else {
    event.respondWith(networkFirst(new Request(request, { cache: 'no-cache' }), request))
  }
})

// Pages and unhashed files come from the network when online so every deploy
// is picked up immediately; the cached copy is only an offline fallback.
async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE_NAME)
  try {
    const response = await fetch(request)
    if (response.ok && !response.redirected) {
      await store(cache, cacheKey, response)
    }
    return response
  } catch (error) {
    const cached = await cache.match(cacheKey)
    if (cached) return cached
    throw error
  }
}

// Hashed build assets never change, so a cached copy is always current.
async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match(request)
  if (cached) return cached

  const response = await fetch(request)
  if (response.ok) await store(cache, request, response)
  return response
}

async function store(cache, key, response) {
  try {
    await cache.put(key, response.clone())
  } catch {
    // Caching is best-effort; a full or unavailable cache must not break pages.
  }
}
