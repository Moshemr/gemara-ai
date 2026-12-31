import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { brand, slogan, dedication, studyDescription } from '../src/brand.ts'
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
  const homeLabel = brand + ' — דף הבית'
  assert.ok(await btn(homeLabel).isVisible())
  assert.equal(await el('.sfBrand').getAttribute('aria-label'), homeLabel)
  assert.equal(await el('meta[name=description]').getAttribute('content'), studyDescription)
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
  for (const width of [320, 390, 790, 791, 1024, 1366]) {
    await p.setViewportSize({ width, height: 780 })
    await p.evaluate(() => document.fonts.ready)
    assert.equal(await el('.top .brandName').textContent(), brand)
    assert.equal(await el('.top .brand small').textContent(), slogan)
    assert.equal(await el('.top .brand small').isVisible(), width > 790)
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
  await el('.dashboardLogo').waitFor()
  assert.equal(await el('.dashboardLogo .brandName').textContent(), brand)
  const logo = await el('.dashboardLogo img').boundingBox()
  const title = await el('.dashboardLogo .brandName').boundingBox()
  assert.ok(title.x + title.width <= logo.x, 'Mobile logo must not overlap the brand')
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
  const section = el('main.sitePage')
  await section.getByRole('heading', { level: 1, name: 'מפת המסכת' }).waitFor()
  assert.equal(new URL(p.url()).hash, '#/map')
  assert.equal(await el('dialog[open]').count(), 0)
  assert.equal(await el('.dafCell').count(), 31)
  await p.evaluate(() => window.scrollTo(0, 560))
  await dock('מחברת')
  await el('input[aria-label="חיפוש בהערות"]').waitFor()
  await p.goBack()
  await section.getByRole('heading', { level: 1, name: 'מפת המסכת' }).waitFor()
  await p.waitForFunction(() => Math.abs(window.scrollY - 560) < 3)
  await el('[data-daf="2"] button').click()
  assert.equal(await el('.tractateProgress bdi').last().textContent(), '3.2%')
  await btn('הושלמו', el('.dafFilters')).click()
  assert.equal(await el('.dafCell').count(), 1)
  await p.goBack()
  await section.waitFor({ state: 'hidden' })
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
    /כולל דף אחד בסימון ידני · באתר דפים ד׳–כ״ה/,
  )
  assert.equal(await btn('לכל ההערות').isVisible(), false)
  assert.equal(await btn('למפה', el('.dashProgress')).isVisible(), false)
  await dock('מחברת')
  await el('input[aria-label="חיפוש בהערות"]').waitFor()
  await p.goBack()
  await el('.dashboardHome').waitFor()
  await btn(homeLabel, el('.dashboardHeader')).click()
  await home.waitFor()
  await dock('עוד')
  assert.equal(await section.locator('.tractateProgress bdi').textContent(), '3.2%')
  await btn('כלים', section).click()
  await btn('ייצוא גיבוי', section).waitFor()
  assert.equal(new URL(p.url()).hash, '#/tools')
  assert.equal(await el('dialog[open]').count(), 0)
  await p.goBack()
  await btn('ציר הזמן', section).click()
  await el('.eraName').first().waitFor()
  assert.equal(await el('.eraName').count(), 7)
  await btn('תנאים', el('.eraTimeline')).click()
  assert.equal(decodeURIComponent(new URL(p.url()).hash), '#/timeline/תנאים')
  await p.reload()
  await el('.eraName').first().waitFor()
  assert.equal((await state()).current, '4a.1')
  // A desktop route is real page content. The shared shell stays usable and
  // the old bookmarks, including a named Hebrew entry, migrate in place.
  const wide = await browser.newPage({ viewport: { width: 1366, height: 860 } })
  wide.setDefaultTimeout(10000)
  wide.on('pageerror', (e) => errors.push(e.message))
  await wide.goto(appURL + '#personal')
  const rail = wide.locator('.dashboardSide')
  const main = wide.locator('main.sitePage')
  const show = async (name, path) => {
    await btn(name, rail).click()
    await main.getByRole('heading', { level: 1, name, exact: true }).waitFor()
    assert.equal(new URL(wide.url()).hash, '#/' + path)
    assert.equal(await wide.title(), name + ' — ' + brand)
    assert.ok((await wide.locator('meta[name=description]').getAttribute('content')).includes(brand))
    assert.equal(await wide.locator('dialog[open]').count(), 0)
    assert.equal(await rail.locator('[aria-current=page]').innerText(), name)
    assert.ok(await main.evaluate((n) => n.contains(document.activeElement)))
    assert.ok(await wide.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await show('מפת המסכת', 'map')
  await show('המחברת שלי', 'notes')
  await show('מושגי יסוד', 'concepts')
  await wide.goBack()
  await wide.locator('[data-page=notes]').waitFor()
  await wide.goForward()
  await wide.locator('[data-page=concepts]').waitFor()
  await show('ציר הזמן', 'timeline')
  await show('תוספות וסיכומים', 'deepen')
  await show('חזרה על הלימוד', 'review')
  await show('כלים', 'tools')
  await btn('בחירת חומר להדפסה', main).click()
  await main.locator('.selectionList').waitFor()
  assert.equal(await wide.locator('dialog[open]').count(), 0)
  await wide.goto(appURL + '#concepts/' + encodeURIComponent('פרסום הנס'))
  await main.locator('.glossaryDetail .conceptCard').getByText('פרסום הנס', { exact: true }).waitFor()
  assert.equal(decodeURIComponent(new URL(wide.url()).hash), '#/concepts/פרסום הנס')
  await wide.reload()
  await main.locator('.glossaryDetail .conceptCard').getByText('פרסום הנס', { exact: true }).waitFor()
  await wide.goto(appURL + '#backup')
  await main.locator('.backup').waitFor()
  assert.equal(new URL(wide.url()).hash, '#/backup')
  await wide.close()
  assert.deepEqual(errors, [])
  console.log(
    'Navigation, manual completion and undo, reader position, study counts and deep links passed',
  )
} finally {
  await browser.close()
}
