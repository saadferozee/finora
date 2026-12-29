/* Offline support. vite.config.ts fills in the version and the file list. */
const CACHE = 'finora-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (e) => {
  // Skip the HTTP cache, or a new version could be built from old files.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))).then(() => fits(c))).then(() => self.skipWaiting()))
})

/**
 * For some minutes after an update the host may still hand out the old page. Kept with the new files, it would ask for
 * old ones that are gone, and the app would never open again. So then this version is refused. The browser tries again later.
 */
const fits = async (cache) => {
  const page = await (await cache.match('./', { ignoreVary: true })).text(), asks = page.match(/\.\/assets\/[^"]+/g)
  if (!asks || !asks.every((f) => FILES.includes(f))) throw new Error('The page and the files are not from the same version')
}

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('finora-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const key = request.mode === 'navigate' ? './' : request
  // Many hosts send "Vary: Origin", which would make every cached file look like a miss.
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreVary: true })).then((hit) => hit ?? fetch(request)))
})
