// The build prepends { shell, pictures, optionalFonts, version } from the same release.
const prefix = 'gemara-study-'
const name = prefix + bundle.version

self.addEventListener('install', (event) => {
  // A failed install cannot replace a working release. Leave updates waiting
  // until the reader chooses refresh or all existing clients are closed.
  event.waitUntil(
    caches.open(name).then((cache) =>
      cache.addAll(
        bundle.shell.map(
          (path) =>
            new Request(path, {
              // Vite fingerprints each asset. Reuse the response the page just downloaded.
              cache: path.startsWith('/assets/') ? 'force-cache' : 'reload',
            }),
        ),
      ),
    ),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // A second tab may still need to import its own version of the reader
      // after the first tab accepts an update. Bound this to one previous release.
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const old = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== name)
      if (tabs.length > 1) old.pop()
      await Promise.all(old.map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'refresh') event.waitUntil(self.skipWaiting())
  // Warm up the larger illustrations when study begins, off the initial home path.
  if (event.data === 'study')
    event.waitUntil(
      (async () => {
        const cache = await caches.open(name)
        await Promise.allSettled(
          bundle.pictures.map(async (path) => {
            if (!(await cache.match(path))) await cache.add(path)
          }),
        )
      })(),
    )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/'))
    return
  const path = url.pathname
  // Only immutable JS URLs may fall back to a previous offline bundle.
  if (
    req.destination === 'script' &&
    !url.search &&
    /^\/assets\/[\w-]+-[\w-]{8}\.js$/.test(path) &&
    !bundle.shell.includes(path)
  ) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)))
    return
  }
  // Shared links keep their location for the router. Crawlers still receive
  // the generated Open Graph HTML. Never cache API, room or personal requests.
  const home =
    req.mode === 'navigate' &&
    (path === '/' || /^\/s\/megillah\/(step|lesson|page|daf)\/[a-z0-9-]+\/?$/.test(path))
  if (
    !home &&
    (url.search ||
      (!bundle.shell.includes(path) &&
        !bundle.pictures.includes(path) &&
        !bundle.optionalFonts.includes(path)))
  )
    return
  event.respondWith(
    (async () => {
      const cache = await caches.open(name)
      const hit = await cache.match(home ? '/' : path)
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok && !home && !res.redirected) await cache.put(path, res.clone()).catch(() => {})
      return res
    })(),
  )
})
