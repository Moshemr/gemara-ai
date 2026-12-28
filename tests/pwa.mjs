import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { homeBudget, weight } from '../scripts/pwa.mjs'
import { preview } from '../scripts/room-preview.mjs'
import { brand, slogan } from '../src/brand.ts'
import { storageKey } from '../src/utils/state.ts'

const server = process.env.PWA_URL ? null : preview()
const baseURL = new URL(process.env.PWA_URL ?? (await server.ready)).origin
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
const context = await browser.newContext({ baseURL, viewport: { width: 360, height: 800 } })
const page = await context.newPage()
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const home = page.locator('.continueStudy')
const done = page.locator('.controls .markDone')
const offer = page.locator('.installOffer')
const state = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
async function waitForWorker(check) {
  for (let i = 0; i < 150; i++) {
    if (await page.evaluate(check)) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.fail('Timed out waiting for ' + check)
}
const prompt = () =>
  page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    event.prompt = () => Promise.resolve()
    event.userChoice = Promise.resolve({ outcome: 'accepted' })
    window.dispatchEvent(event)
  })

try {
  const resources = []
  const paths = []
  const measure = (res) => {
    const { pathname } = new URL(res.url())
    paths.push(pathname)
    if (res.status() === 200) resources.push(res.body().then((bytes) => weight(pathname, bytes)))
  }
  // Catch even a single-frame update banner on a fresh installation.
  await page.addInitScript(() => {
    if (navigator.serviceWorker.controller) return
    const observer = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof Element && node.matches('.installNotice'))
            window.firstNotice = node.textContent
    })
    observer.observe(document, { childList: true, subtree: true })
    navigator.serviceWorker.addEventListener('controllerchange', () => observer.disconnect(), {
      once: true,
    })
  })
  page.on('response', measure)
  await page.goto('/learn/')
  await home.waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  page.off('response', measure)
  assert.equal(await page.evaluate(() => window.firstNotice), undefined)
  const bytes = (await Promise.all(resources)).reduce((a, b) => a + b, 0)
  assert(bytes > 0 && bytes <= homeBudget, 'Home transfer exceeds budget: ' + bytes)
  assert(bytes <= 250_000, 'Mobile transfer regressed: ' + bytes)
  assert.equal(
    paths.filter((path) => path.endsWith('.js')).length,
    1,
    'Only the shell should run on home',
  )
  assert(!paths.some((path) => path.includes('-latin-')), 'Full Latin fonts loaded on mobile home')
  assert.equal(paths.filter((path) => path.includes('-numerals-')).length, 2)
  await waitForWorker(
    async () => (await navigator.serviceWorker.getRegistration('/s/'))?.active?.state === 'activated',
  )
  const scopes = await page.evaluate(async () => {
    const workers = navigator.serviceWorker
    return Promise.all(
      ['/learn/', '/s/megillah/page/5a/', '/', '/pdf/', '/api/rooms', '/assets/'].map(
        async (path) => (await workers.getRegistration(path))?.scope ?? null,
      ),
    )
  })
  assert.deepEqual(scopes, [baseURL + '/learn/', baseURL + '/s/', null, null, null, null])
  const manifestUrl = await page.locator('link[rel=manifest]').evaluate((link) => link.href)
  assert.equal(new URL(manifestUrl).pathname, '/learn/manifest.webmanifest')
  const manifest = await (await page.request.get(manifestUrl)).json()
  assert.equal(manifest.name, brand)
  assert.equal(manifest.short_name, 'גמרא')
  assert.equal(manifest.description, slogan)
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.id, '/learn/')
  assert.equal(manifest.scope, '/learn/')
  assert.equal(manifest.start_url, '/learn/')
  assert.equal(manifest.dir, 'rtl')
  assert.equal(manifest.lang, 'he')
  assert(manifest.icons.some((i) => i.purpose === 'maskable'))
  for (const size of [null, 16, 32]) {
    const file = size ? `favicon-${size}x${size}.png` : 'favicon.ico'
    const selector = size ? `[sizes="${size}x${size}"][type="image/png"]` : '[href*=".ico"]'
    const href = await page.locator('link[rel=icon]' + selector).evaluate((link) => link.href)
    assert(href.startsWith(baseURL + '/learn/'), href)
    const expected = readFileSync(new URL('../marketing/public/' + file, import.meta.url))
    assert.deepEqual(await (await page.request.get(href)).body(), expected, file)
  }
  const touch = await page.locator('link[rel=apple-touch-icon]').evaluate((link) => link.href)
  const installIcons = [...manifest.icons, { src: touch, sizes: '180x180' }]
  for (const icon of installIcons) {
    const href = new URL(icon.src, manifestUrl).href
    assert(href.startsWith(baseURL + '/learn/'), href)
    const image = await loadImage(await (await page.request.get(href)).body())
    const { width, height } = image
    assert.equal(width + 'x' + height, icon.sizes, href)
    const ctx = createCanvas(width, height).getContext('2d')
    ctx.drawImage(image, 0, 0)
    // Sample inside both filled pages, clear of the antialiased edges and maskable padding.
    const rgb = (x) => Array.from(ctx.getImageData(Math.floor(width * x), height / 2, 1, 1).data)
    assert.deepEqual(rgb(0.38), [0xff, 0xe7, 0xb4, 255], href)
    assert.deepEqual(rgb(0.62), [0xed, 0xbf, 0x68, 255], href)
  }
  console.log('Verified manifest, icon dimensions, and cold-start gzip budget at ' + bytes + ' bytes')

  await prompt()
  assert.equal(await offer.count(), 0)
  await home.click()
  await done.click()
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).done.length === 1,
    storageKey,
  )
  assert.equal(await offer.count(), 0)
  await page.goto('/learn/#home')
  await home.waitFor()
  await offer.locator('.installLater').click()
  assert.equal(await offer.count(), 0)
  const snooze = await page.evaluate(
    () => Number(localStorage.getItem('gemara.install.after')) - Date.now(),
  )
  assert(Math.abs(snooze - 7 * 86400000) < 60000)
  await page.reload()
  await home.waitFor()
  await prompt()
  assert.equal(await offer.count(), 0)
  console.log('Verified invitation after first success and persistent dismissal')

  await waitForWorker(async () => !!(await caches.match('/learn/art/city.webp')))
  await context.setOffline(true)
  await page.reload()
  await home.waitFor()
  await page.locator('.installNotice').filter({ hasText: 'ללא חיבור' }).waitFor()
  await home.click()
  await done.waitFor()
  await page.getByRole('button', { name: 'תוספות', exact: true }).click()
  await page.locator('.tosafotPanel').waitFor()
  await done.click()
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).done.length === 0,
    storageKey,
  )
  await done.click()
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).done.length === 1,
    storageKey,
  )
  const before = await state()
  await page.reload()
  await done.waitFor()
  assert.deepEqual(await state(), before)

  // Offline reloads must also render the routed tools, including pre-migration bookmarks.
  for (const [bookmark, route, selector] of [
    ['#notes', '#/notes', 'input[aria-label="חיפוש בהערות"]'],
    ['#map', '#/map', '.dafCell'],
    ['#/tools', '#/tools', '.backup'],
  ]) {
    await page.goto('/learn/' + bookmark)
    await page.reload()
    await page
      .locator('main.sitePage ' + selector)
      .first()
      .waitFor()
    assert.equal(new URL(page.url()).hash, route)
    assert.equal(await page.locator('dialog[open]').count(), 0)
    assert.deepEqual(await state(), before)
  }

  await page.goto('/s/megillah/page/5a/')
  await done.waitFor()
  assert.equal(
    await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL),
    baseURL + '/s/sw.js',
  )
  assert.equal((await state()).current, before.current)
  const cached = await page.evaluate(async () => {
    const cacheNames = await caches.keys()
    return (await Promise.all(cacheNames.map(async (name) => (await caches.open(name)).keys())))
      .flat()
      .map((req) => req.url)
  })
  assert(!cached.some((url) => /\/api\/|\/pdf\/|#havruta=/.test(url)))
  assert(
    cached.every((url) => url.startsWith(baseURL + '/learn/')),
    'Non-study content was cached',
  )
  for (const { src } of installIcons)
    assert(cached.includes(new URL(src, manifestUrl).href), 'Missing offline icon: ' + src)
  console.log('Offline home, lesson, Tosafot, study marks, pages, old bookmarks and shared deep link OK')

  await context.setOffline(false)
  // Simulate the hashed reader a home tab from an earlier build has yet to import.
  const otherTab = await context.newPage()
  await otherTab.goto('/learn/')
  await otherTab.locator('.continueStudy').waitFor()
  await otherTab.evaluate(async () => {
    const previous = await caches.open('gemara-study-previous')
    await previous.put(
      '/learn/assets/StudyTools-previous.js',
      new Response('export default "previous"', { headers: { 'Content-Type': 'text/javascript' } }),
    )
    const releases = await caches.open('gemara-study')
    await releases.put('/learn/.active', new Response('gemara-study-previous'))
    // An abandoned installation can be newer than the last complete release.
    await caches.open('gemara-study-obsolete')
  })
  // Change the script URL without changing the app entry. The shared tab
  // keeps its own controller while the study tab receives the new worker.
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/learn/sw.js?test-update')
  })
  await otherTab.waitForFunction(() => {
    const active = navigator.serviceWorker.controller
    return active?.scriptURL.endsWith('/learn/sw.js?test-update') && active.state === 'activated'
  })
  assert.equal(new URL(page.url()).pathname, '/s/megillah/page/5a/')
  assert.equal(await page.getByText('יש עדכון').count(), 0)
  await page.locator('.bottomNav button').first().click()
  await home.waitFor()
  assert.equal(new URL(page.url()).pathname, '/learn/')
  assert.equal(await page.getByRole('button', { name: 'רענון', exact: true }).count(), 0)
  assert.deepEqual(await state(), before)
  assert.deepEqual(errors, [])
  await context.setOffline(true)
  assert.equal(await otherTab.evaluate(() => caches.has('gemara-study-obsolete')), false)
  assert.equal(
    await otherTab.evaluate(async () => (await import('/learn/assets/StudyTools-previous.js')).default),
    'previous',
  )
  await otherTab.close()
  await context.setOffline(false)
  console.log('Verified automatic activation, saved progress and offline import from a second tab')

  const apple = await browser.newPage({
    baseURL,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile Safari',
    viewport: { width: 320, height: 680 },
  })
  // Emulate Safari, which does not send Chromium's native install event.
  await apple.addInitScript(() =>
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
    }),
  )
  await apple.goto('/learn/')
  await apple.locator('.bottomNav').getByRole('button', { name: 'עוד' }).click()
  await apple.locator('.installAction').click()
  await apple.locator('.installHelp').filter({ hasText: 'שיתוף' }).waitFor()
  assert(await apple.evaluate(() => document.body.scrollWidth <= innerWidth))
  console.log('Verified manual iPhone instructions at a 320px viewport')
} finally {
  await browser.close()
  await server?.dispose()
}
