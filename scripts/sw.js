// Only /learn/ installs and retires bundles. The /s/ companion reads a pointer
// written on activation so it cannot pick up a waiting or failed installation.
const index = 'gemara-study'
const activeKey = '/learn/.active'
const prefix = index + '-'
const name = bundle && prefix + bundle.version

async function activeRelease() {
  const marker = await caches.match(activeKey, { cacheName: index })
  return marker?.text()
}

self.addEventListener('install', (event) => {
  if (!bundle) return event.waitUntil(self.skipWaiting())
  // A failed install cannot replace a working release. Leave updates waiting
  // until the reader chooses refresh or all existing clients are closed.
  event.waitUntil(
    caches.open(name).then((cache) =>
      cache.addAll(
        bundle.shell.map(
          (path) =>
            new Request(path, {
              // Vite fingerprints each asset. Reuse the response the page just downloaded.
              cache: path.startsWith('/learn/assets/') ? 'force-cache' : 'reload',
            }),
        ),
      ),
    ),
  )
})

self.addEventListener('activate', (event) => {
  if (!bundle) return event.waitUntil(self.clients.claim())
  event.waitUntil(
    (async () => {
      const releases = await caches.open(index)
      await releases.put(activeKey, new Response(name))
      // A second tab may still need to import its own version of the reader
      // after an update. A share tab can also remain open across activation.
      const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const old = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== name)
      if (tabs.some((tab) => /^\/(learn|s)\//.test(new URL(tab.url).pathname))) old.pop()
      await Promise.all(old.map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (!bundle) return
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
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  const path = url.pathname
  // Only immutable JS URLs may fall back to a previous offline bundle.
  if (
    req.destination === 'script' &&
    !url.search &&
    /^\/learn\/assets\/[\w-]+-[\w-]{8}\.js$/.test(path) &&
    !bundle?.shell.includes(path)
  ) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)))
    return
  }
  // Shared links keep their location for the router. Crawlers still receive
  // the generated Open Graph HTML. Never cache API, room or personal requests.
  const home =
    req.mode === 'navigate' &&
    (path === '/learn/' || /^\/s\/megillah\/(step|lesson|page|daf)\/[a-z0-9-]+\/?$/.test(path))
  if (
    !home &&
    (!path.startsWith('/learn/') ||
      url.search ||
      (bundle &&
        !bundle.shell.includes(path) &&
        !bundle.pictures.includes(path) &&
        !bundle.optionalFonts.includes(path)))
  )
    return
  event.respondWith(
    (async () => {
      const active = name ?? (await activeRelease())
      if (!active) return fetch(req)
      const hit = await caches.match(home ? '/learn/' : path, { cacheName: active })
      if (hit) return hit
      const res = await fetch(req)
      if (name && res.ok && !home && !res.redirected) {
        const cache = await caches.open(name)
        await cache.put(path, res.clone()).catch(() => {})
      }
      return res
    })(),
  )
})
