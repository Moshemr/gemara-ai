// Only the /learn/ worker publishes bundles. Shared links read the same offline
// pointer. An online navigation always checks the site's current HTML first.
const index = 'gemara-study'
const activeKey = '/learn/.active'
const prefix = index + '-'
const name = bundle && prefix + bundle.version
const entry = bundle && bundle.shell.find((path) => /^\/learn\/assets\/index-[\w-]+\.js$/.test(path))

async function activeRelease() {
  const marker = await caches.match(activeKey, { cacheName: index })
  return marker?.text()
}

async function installRelease() {
  if (bundle) {
    const cache = await caches.open(name)
    // A partial download or a stale HTML response from a different build
    // must never take over the reader's last complete offline copy.
    await cache.addAll(
      bundle.shell.map(
        (path) =>
          new Request(path, { cache: path.startsWith('/learn/assets/') ? 'force-cache' : 'reload' }),
      ),
    )
    const html = await cache.match('/learn/')
    if (!entry || !html || !(await html.text()).includes('src="' + entry + '"'))
      throw new Error('Study HTML and assets belong to different releases')
  }
  await self.skipWaiting()
}
self.addEventListener('install', (event) => event.waitUntil(installRelease()))

self.addEventListener('activate', (event) => {
  if (!bundle) return event.waitUntil(self.clients.claim())
  event.waitUntil(
    (async () => {
      const previous = await activeRelease()
      const releases = await caches.open(index)
      await releases.put(activeKey, new Response(name))
      await self.clients.claim()
      const tabs = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(
        (tab) => /^\/(learn|s)\//.test(new URL(tab.url).pathname),
      )
      // Let the app decide if it is safe to refresh. Never navigate a tab
      // from here: it could contain a partial draft or an active room.
      for (const tab of tabs) tab.postMessage({ type: 'study-release', entry })
      const old = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== name)
      // Older tabs can still lazy-load their own hashed reader after activation.
      // A failed staging cache may be newer than the last working release.
      if (tabs.length) {
        const keep = previous && previous !== name ? previous : old.at(-1)
        if (keep && old.includes(keep)) old.splice(old.indexOf(keep), 1)
      }
      await Promise.all(old.map((key) => caches.delete(key)))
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

async function navigation(req) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    const live = await fetch(req, { cache: 'no-store', signal: controller.signal })
    if (live.status === 404 || live.type === 'opaqueredirect') return live
    if (live.ok && live.headers.get('content-type')?.includes('text/html')) {
      const html = await live.clone().text()
      if (html.includes('src="/learn/assets/index-')) return live
    }
    throw new Error('Study page unavailable')
  } catch (error) {
    const active = name ?? (await activeRelease())
    const saved = active && (await caches.match('/learn/', { cacheName: active }))
    if (saved) return saved
    throw error
  } finally {
    clearTimeout(timer)
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  const path = url.pathname
  if (
    req.mode === 'navigate' &&
    (path === '/learn/' ||
      path === '/learn/open/' ||
      /^\/s\/megillah\/(step|lesson|page|daf)\/[a-z0-9-]+\/?$/.test(path))
  )
    return event.respondWith(navigation(req))
  if (!path.startsWith('/learn/') || url.search) return
  // Immutable modules from another release may be needed in a running tab.
  if (
    req.destination === 'script' &&
    /^\/learn\/assets\/[\w-]+-[\w-]{8}\.js$/.test(path) &&
    !bundle?.shell.includes(path)
  ) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)))
    return
  }
  // Exclude API requests and personal data even in a shared-link client.
  if (path === '/learn/' || path === '/learn/account.json') return
  if (
    bundle &&
    !bundle.shell.includes(path) &&
    !bundle.pictures.includes(path) &&
    !bundle.optionalFonts.includes(path)
  )
    return
  event.respondWith(
    (async () => {
      const active = name ?? (await activeRelease())
      if (!active) return fetch(req)
      const hit = await caches.match(path, { cacheName: active })
      if (hit) return hit
      const res = await fetch(req)
      if (name && res.ok && !res.redirected) {
        const cache = await caches.open(name)
        await cache.put(path, res.clone()).catch(() => {})
      }
      return res
    })(),
  )
})
