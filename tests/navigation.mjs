import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { brand, slogan, dedication } from '../src/brand.ts'
import { storageKey } from '../src/utils/state.ts'
import { appURL } from './app-url.mjs'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
try {
  const p = await browser.newPage({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(9500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const el = (s) => p.locator(s)
  const btn = (name, root = p) => root.getByRole('button', { name, exact: true })
  const dock = (name) => btn(name, el('.bottomNav')).click()
  const state = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), storageKey)
  const home = el('.continueStudy')
  await p.goto(appURL)
  await home.waitFor()
  assert.equal(await el('.heroName h1').textContent(), brand)
  assert.equal(await el('.heroName p').textContent(), slogan)
  assert.equal(await el('.dedication').textContent(), dedication)
  assert.equal(await home.textContent(), 'התחילו ללמוד')
  assert.deepEqual(await el('.bottomNav button').allTextContents(), [
    'לימוד',
    'מפה',
    'חברותא',
    'מחברת',
    'עוד',
  ])
  for (const width of [320, 390, 790, 1024, 1366]) {
    await p.setViewportSize({ width, height: 780 })
    await p.evaluate(() => document.fonts.ready)
    assert.deepEqual(
      await el('body,.hero,.homeGrid,.top,.continueCard').evaluateAll((ns) =>
        ns.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className),
      ),
      [],
      width + 'px home',
    )
  }
  await p.setViewportSize({ width: 360, height: 780 })
  await home.click()
  await el('.next').click()
  await p.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).current === '4a.2', storageKey)
  assert.deepEqual((await state()).done, [])
  await el('.markDone').click()
  assert.deepEqual((await state()).done, ['4a.2'])
  await el('.markDone').click()
  assert.deepEqual((await state()).done, [])
  await p.goBack()
  await p.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).current === '4a.1', storageKey)
  await btn('תוספות').click()
  const comment = el('.tosafotCard[data-open=true]')
  await comment.waitFor()
  await p.evaluate(() => window.scrollTo(0, 320))
  await dock('מפה')
  await el('.appPanel').waitFor()
  assert.equal(await el('.dafCell').count(), 31)
  await el('.appPanel').evaluate((node) => (node.scrollTop = 560))
  await dock('מחברת')
  await el('input[aria-label="חיפוש בהערות"]').waitFor()
  await p.goBack()
  await p.waitForFunction(
    () => document.querySelector('.appPanel[aria-label="מפת המסכת"]')?.scrollTop === 560,
  )
  await el('[data-daf="2"] button').click()
  assert.equal(await el('.tractateProgress bdi').last().textContent(), '3.2%')
  await btn('הושלמו', el('.dafFilters')).click()
  assert.equal(await el('.dafCell').count(), 1)
  await p.goBack()
  await el('.appPanel').waitFor({ state: 'hidden' })
  await comment.waitFor()
  await p.waitForFunction(() => Math.abs(window.scrollY - 320) < 3)
  await dock('מחברת')
  await el('input[aria-label="חיפוש בהערות"]').waitFor()
  await dock('לימוד')
  await comment.waitFor()
  await dock('לימוד')
  await home.waitFor()
  assert.equal(await home.textContent(), 'המשך לימוד')
  assert.equal(await el('.homeProgress bdi').textContent(), '3.2%')
  await p.goto(appURL + '#personal')
  await p.reload()
  await el('.dashboardHome').waitFor()
  assert.equal(await el('.dashProgress bdi').textContent(), '3.2%')
  assert.match(
    await el('.dashProgress small').textContent(),
    /כולל דף אחד בסימון ידני · באתר דפים ד׳–ה׳/,
  )
  assert.equal(await btn('לכל ההערות').isVisible(), false)
  assert.equal(await btn('למפה', el('.dashProgress')).isVisible(), false)
  await dock('מחברת')
  await el('input[aria-label="חיפוש בהערות"]').waitFor()
  await p.goBack()
  await el('.dashboardHome').waitFor()
  await btn('דף הבית', el('.dashboardHeader')).click()
  await home.waitFor()
  await dock('עוד')
  assert.equal(await el('.sideDrawer .tractateProgress bdi').textContent(), '3.2%')
  await btn('גיבוי ושחזור', el('.sideDrawer')).click()
  await btn('ייצוא גיבוי').waitFor()
  await p.goBack()
  await dock('עוד')
  await btn('ציר הזמן', el('.sideDrawer')).click()
  await el('.eraName').first().waitFor()
  assert.equal(await el('.eraName').count(), 7)
  await btn('תנאים', el('.eraTimeline')).click()
  assert.equal(decodeURIComponent(new URL(p.url()).hash), '#timeline/תנאים')
  await p.reload()
  await el('.eraName').first().waitFor()
  assert.equal((await state()).current, '4a.1')
  assert.deepEqual(errors, [])
  console.log(
    'Navigation, manual completion and undo, reader position, study counts and deep links passed',
  )
} finally {
  await browser.close()
}
