import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { consentVersion, guestKey } from '../src/consent.ts'
import { appURL } from './app-url.mjs'

const key = 'gemara.cookieConsent'
const choices = ['אישור הכול', 'רק הכרחיות', 'התאמה אישית']
const button = (root, name) => root.getByRole('button', { name, exact: true })
const banner = (page) => page.locator('#cookieBanner')
const dialog = (page) => page.locator('#cookieDialog[open]')
const closed = (page) => page.locator('#cookieDialog').waitFor({ state: 'detached' })
const toggle = (page, name) => dialog(page).getByRole('switch', { name, exact: true })
const read = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)

// Exercise the page's real trial handler while keeping the click on this page.
async function checkEvents(page, enabled) {
  const events = await page
    .locator('a[data-try]')
    .first()
    .evaluate((link) => {
      link.addEventListener('click', (e) => e.preventDefault(), { once: true })
      link.click()
      return window.testEvents.splice(0)
    })
  assert.deepEqual(events, enabled ? ['marketing_view', 'try_step'] : [])
}

async function checkDecision(page, analytics, marketing) {
  await banner(page).waitFor({ state: 'hidden' })
  await closed(page)
  const record = await read(page)
  const decidedAt = new Date(record.decidedAt).toISOString()
  assert.deepEqual(record, { version: consentVersion, decidedAt, analytics, marketing })
  assert.equal(await page.evaluate(() => localStorage.getItem('gemara.cookieNotice')), null)
  return record
}

async function checkSettings(page, analytics, marketing) {
  await dialog(page).waitFor()
  assert.equal(await dialog(page).getByRole('switch').count(), 3)
  assert(await toggle(page, 'הכרחיות').isDisabled())
  assert(await toggle(page, 'הכרחיות').isChecked())
  assert.equal(await toggle(page, 'מדידה ואנליטיקה').isChecked(), analytics)
  assert.equal(await toggle(page, 'שיווק').isChecked(), marketing)
}

async function checkLayout(page) {
  for (const [width, height] of [
    [1440, 900],
    [320, 568],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
    let first
    for (const name of choices) {
      const { fits, w, h, color, background } = await button(banner(page), name).evaluate((el) => {
        const { left, top, right, bottom, width: w, height: h } = el.getBoundingClientRect()
        const { color, background } = getComputedStyle(el)
        const fits =
          left >= 0 &&
          right <= innerWidth &&
          top >= 0 &&
          bottom <= innerHeight &&
          el.contains(document.elementFromPoint(left + w / 2, top + h / 2))
        return { fits, w, h, color, background }
      })
      assert(fits && h >= 40 && w >= 40, name + ' at ' + width)
      first ??= { w, h, color, background }
      assert(Math.abs(first.w - w) <= 1 && Math.abs(first.h - h) <= 1, 'Equal target size')
      assert.deepEqual([color, background], [first.color, first.background])
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
async function check(url, study = false) {
  const context = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' })
  context.setDefaultTimeout(8000)
  const errors = []
  context.on('page', (page) => page.on('pageerror', (e) => errors.push(e.message)))
  await context.route('**/*', (route) => {
    const dest = new URL(route.request().url())
    if (dest.origin === url.origin || dest.protocol === 'data:') return route.continue()
    errors.push('External request: ' + dest.href)
    return route.abort()
  })
  const page = await context.newPage()
  const other = await context.newPage()
  if (!study)
    await page.addInitScript(() => {
      window.testEvents = []
      for (const name of ['marketing_view', 'try_step'])
        window.addEventListener(name, () => window.testEvents.push(name))
    })
  const footer = page.locator('footer [data-cookie-settings]')
  const reopen = other.locator((study ? 'footer' : 'main') + ' [data-cookie-settings]')
  const [accept, essential, customize] = choices.map((name) => button(banner(page), name))
  await page.goto(url.href)
  await banner(page).waitFor()
  const privacy = banner(page).getByRole('link', { name: 'מדיניות הפרטיות' })
  assert.equal(new URL(await privacy.getAttribute('href'), url).pathname, '/privacy/')
  await checkLayout(page)
  assert.equal(await read(page), null)
  if (!study) await checkEvents(page, false)
  await accept.focus()
  await page.keyboard.press('Tab')
  await essential.and(page.locator(':focus')).waitFor()
  await page.keyboard.press('Tab')
  await customize.and(page.locator(':focus')).waitFor()
  await page.keyboard.press('Enter')
  await checkSettings(page, false, false)
  await page.keyboard.press('Escape')
  await customize.and(page.locator(':focus')).waitFor()
  await other.goto(study ? url.href : new URL('/cookies/', url).href)
  await reopen.waitFor()
  assert(await banner(other).isHidden(), 'The first notice alone must not prompt again on navigation')
  assert.equal(await read(page), null)

  await accept.press('Space')
  const accepted = await checkDecision(page, true, true)
  if (!study) await checkEvents(page, true)
  await page.reload()
  await footer.waitFor()
  assert.deepEqual(await checkDecision(page, true, true), accepted)
  if (!study) await checkEvents(page, true)
  await footer.click()
  await checkSettings(page, true, true)
  await toggle(page, 'מדידה ואנליטיקה').press('Space')
  await button(dialog(page), 'ביטול').click()
  await closed(page)
  assert.deepEqual(await read(page), accepted)
  await footer.click()
  await checkSettings(page, true, true)
  await toggle(page, 'שיווק').press('Space')
  await button(dialog(page), 'שמירת הבחירה').click()
  await checkDecision(page, true, false)

  // The second tab was already open when consent was granted and then narrowed.
  await reopen.click()
  await checkSettings(other, true, false)
  await footer.click()
  await checkSettings(page, true, false)
  await page.evaluate((key) => sessionStorage.setItem(key, String(Date.now())), guestKey)
  await toggle(other, 'מדידה ואנליטיקה').press('Space')
  await button(dialog(other), 'שמירת הבחירה').click()
  await checkDecision(other, false, false)
  await closed(page) // A stale form must not overwrite a revocation in another tab.
  assert.equal(await page.evaluate((key) => sessionStorage.getItem(key), guestKey), null)
  if (!study) await checkEvents(page, false)
  await footer.click()
  await checkSettings(page, false, false)
  await page.keyboard.press('Escape')
  await other.close()

  // A decision under an older policy cannot carry over affirmative choices.
  await page.evaluate(
    ([k, record]) => localStorage.setItem(k, JSON.stringify(record)),
    [key, { ...accepted, version: 1 }],
  )
  await page.goto(url.href)
  await banner(page).waitFor()
  await customize.click()
  await checkSettings(page, false, false)
  await page.keyboard.press('Escape')
  await essential.click()
  await checkDecision(page, false, false)
  if (!study) await checkEvents(page, false)
  const entryPoints = study
    ? [
        ['#personal', '.dashboardHome'],
        ['#account', 'main[data-page="account"]'],
      ]
    : [['/privacy/', 'main']]
  for (const [path, container] of entryPoints) {
    await page.goto(new URL(path, url).href)
    const edit = page.locator(container + ' [data-cookie-settings]')
    await edit.click()
    await checkSettings(page, false, false)
    await page.keyboard.press('Escape')
    await edit.and(page.locator(':focus')).waitFor()
  }
  await context.close()
  assert.deepEqual(errors, [])
}

try {
  await check(new URL(process.env.MARKETING_URL ?? 'http://127.0.0.1:5190/'))
  if (process.env.APP_URL) await check(new URL(appURL), true)
  console.log(
    'Cookie consent checks passed',
    process.env.APP_URL ? '(marketing + study)' : '(marketing)',
  )
} finally {
  await browser.close()
}
