import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from '../scripts/room-preview.mjs'
import { legalPages, legalUpdated } from '../src/siteInfo.ts'
import { origin, studyPath } from '../src/urls.ts'

const server = preview()
const previous = 'https://gemara-ai.moshikorr.workers.dev'
const sample = '/s/megillah/step/4a-5-1/'
const pdf = '/pdf/megillah/step/4a-5-1.pdf'
let browser
try {
  const get = async (path, host = origin) => {
    const response = await server.dispatchFetch(host + path, { redirect: 'manual' })
    // Read each body before disposing the preview server, including binary assets.
    return { status: response.status, headers: response.headers, bytes: await response.arrayBuffer() }
  }
  const text = (response) => new TextDecoder().decode(response.bytes)
  const home = await get(studyPath)
  assert.equal(home.status, 200)
  const revalidate = 'no-cache, must-revalidate'
  assert.equal(home.headers.get('cache-control'), revalidate)
  const fresh = await get('/learn/open/')
  assert.equal(fresh.status, 200)
  assert.equal(fresh.headers.get('cache-control'), revalidate)
  assert.ok(text(fresh).includes('rel="canonical" href="' + origin + studyPath + '"'))
  const html = text(home)
  assert.ok(html.includes('rel="canonical" href="' + origin + studyPath + '"'))
  assert.ok(html.includes('href="/learn/manifest.webmanifest"'))
  for (const path of [sample, pdf, sample + 'card.jpg', '/s/sw.js', '/learn/sw.js']) {
    const resource = await get(path)
    assert.equal(resource.status, 200, path)
    if (path === sample || path.endsWith('sw.js'))
      assert.equal(resource.headers.get('cache-control'), revalidate)
    if (path === sample) {
      const share = text(resource)
      assert.equal(share.match(/rel="canonical"/g)?.length, 1)
      assert.ok(share.includes('rel="canonical" href="' + origin + '/s/megillah/lesson/4a-5-1/"'))
      assert.ok(share.includes('rel="modulepreload" crossorigin href="/learn/assets/'))
    }
    if (path === pdf) assert.equal(resource.headers.get('content-type'), 'application/pdf')
  }
  for (const [from, to] of [
    ['/?x=1', studyPath + '?x=1'],
    [sample, sample],
    [pdf, pdf],
  ]) {
    const response = await get(from, previous)
    assert.equal(response.status, 301)
    assert.equal(response.headers.get('location'), origin + to)
  }
  const update = await get('/sw.js', previous)
  assert.equal(update.status, 200)
  assert.ok(text(update).includes('unregister()'))
  const canonical = await get('/learn?x=1')
  assert.equal(canonical.headers.get('location'), origin + studyPath + '?x=1')
  assert.equal((await get('/sw.js')).status, 404)
  assert.equal((await get('/learn/.vite/manifest.json')).status, 404)
  assert.equal((await get('/api/rooms')).status, 403)

  // Only the marketing Worker serves the legal pages. Verify React's links without fetching them.
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium' })
  const baseURL = (await server.ready).origin
  const page = await browser.newPage({
    baseURL,
    serviceWorkers: 'block',
    viewport: { width: 390, height: 844 },
  })
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
  )
  await page.goto(studyPath)
  const footer = page.locator('footer.siteFooter')
  await footer.waitFor({ timeout: 10000 })
  const rights = (await footer.innerText()).replace(/\s+/g, ' ')
  assert.match(rights, /לשימוש לא מסחרי.*קרדיט/)
  assert.ok(rights.includes('© ' + new Date().getFullYear()))
  assert.equal(await footer.locator('time').getAttribute('datetime'), legalUpdated)
  assert.ok(await footer.locator('a[href^="mailto:support@ai-gemara.org"]').first().isVisible())
  for (const id of ['privacy', 'cookies', 'terms', 'accessibility', 'sources', 'contact']) {
    const link = footer.locator(`a[href="${origin}/${id}/"]`).first()
    assert.ok(await link.isVisible(), id + ' study footer link')
    assert.equal(await link.innerText(), legalPages[id] ?? 'דיווח על טעות')
  }
  console.log('Verified study paths, static assets, canonicals, legacy redirects and same-origin API')
} finally {
  await browser?.close()
  await server.dispose()
}
