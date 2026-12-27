import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { loadImage } from '@napi-rs/canvas'
import { homeBudget, weight } from '../scripts/pwa.mjs'
import { preview } from '../scripts/room-preview.mjs'
import { brand, slogan } from '../src/brand.ts'
import { storageKey } from '../src/utils/state.ts'

const server = process.env.PWA_URL ? null : preview()
const baseURL = process.env.PWA_URL ?? (await server.ready).origin
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
const page = await browser.newPage({ baseURL, viewport: { width: 360, height: 800 } })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const home = page.locator('.continueStudy')
const done = page.locator('.controls .markDone')
const offer = page.locator('.installOffer')
const state = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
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
  page.on('response', measure)
  await page.goto('/')
  await home.waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  page.off('response', measure)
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
  const manifest = await (
    await page.request.get(await page.locator('link[rel=manifest]').getAttribute('href'))
  ).json()
  assert.equal(manifest.name, brand)
  assert.equal(manifest.description, slogan)
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, '/')
  assert.equal(manifest.dir, 'rtl')
  assert.equal(manifest.lang, 'he')
  assert(manifest.icons.some((i) => i.purpose === 'maskable'))
  for (const icon of manifest.icons) {
    const image = await loadImage(await (await page.request.get(icon.src)).body())
    assert.equal(image.width + 'x' + image.height, icon.sizes)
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
  await page.goto('/#home')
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

  await page.waitForFunction(async () => !!(await caches.match('/art/city.webp')))
  await page.context().setOffline(true)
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
  await page.goto('/s/megillah/page/5a/')
  await done.waitFor()
  assert.equal((await state()).current, before.current)
  const cached = await page.evaluate(async () => {
    const cacheNames = await caches.keys()
    return (await Promise.all(cacheNames.map(async (name) => (await caches.open(name)).keys())))
      .flat()
      .map((req) => req.url)
  })
  assert(!cached.some((url) => /\/api\/|\/pdf\/|#havruta=/.test(url)))
  console.log('Offline home, lesson, Tosafot, study marks and shared deep link OK')

  await page.context().setOffline(false)
  // Changing the script URL exercises the waiting lifecycle without changing the deployed app.
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js?test-update')
  })
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)
  assert.equal(await page.getByText('יש עדכון').count(), 0)
  await page.locator('.bottomNav button').first().click()
  await home.waitFor()
  const refresh = page.getByRole('button', { name: 'רענון', exact: true })
  await Promise.all([page.waitForEvent('load'), refresh.click()])
  await home.waitFor()
  assert.deepEqual(await state(), before)
  assert.deepEqual(errors, [])
  console.log('Verified opt-in refresh at home with no loss of progress')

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
  await apple.goto('/')
  await apple.locator('.bottomNav').getByRole('button', { name: 'עוד' }).click()
  await apple.locator('.installAction').click()
  await apple.locator('.installHelp').filter({ hasText: 'שיתוף' }).waitFor()
  assert(await apple.evaluate(() => document.body.scrollWidth <= innerWidth))
  console.log('Verified manual iPhone instructions at a 320px viewport')
} finally {
  await browser.close()
  await server?.dispose()
}
