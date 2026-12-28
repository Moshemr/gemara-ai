import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { storageKey } from '../src/utils/state.ts'
import { appURL } from './app-url.mjs'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})

async function check(mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 790 } : { width: 1280, height: 880 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  if (mobile)
    await page.addInitScript(() => {
      Element.prototype.requestFullscreen = () => Promise.reject(new DOMException('Blocked'))
    })
  const el = (selector) => page.locator(selector)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const state = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
  const current = () => el('.focusReader').getAttribute('data-step')
  const level = () => el('.focusReader').getAttribute('data-size')
  const bigger = button('הגדלת טקסט')
  const smaller = button('הקטנת טקסט')
  async function checkSizes() {
    assert.equal(await level(), '2')
    await smaller.click()
    await smaller.click()
    const sizes = []
    for (let n = 0; n < 4; n++) {
      if (n) await bigger.click()
      assert.equal(await level(), String(n))
      assert.equal(await smaller.isDisabled(), n === 0)
      assert.equal(await bigger.isDisabled(), n === 3)
      sizes.push(
        await page.evaluate(() =>
          ['.focusPiece .source', '.focusLine'].map((selector) =>
            parseFloat(getComputedStyle(document.querySelector(selector)).fontSize),
          ),
        ),
      )
    }
    const ratio = sizes[0][0] / sizes[0][1]
    for (let n = 1; n < sizes.length; n++) {
      const [source, explanation] = sizes[n]
      assert.ok(source > sizes[n - 1][0] && explanation > sizes[n - 1][1])
      assert.ok(Math.abs(source / explanation - ratio) < 0.001, 'source-to-explanation ratio changed')
    }
    assert.equal((await state()).focusSize, 3)
    await smaller.click()
    if (!mobile) {
      const paper = el('.focusPaper')
      const shown = await paper.boundingBox()
      await button('סגירת ההמחשה').click()
      await el('.focusArt').waitFor({ state: 'hidden' })
      const folded = await paper.boundingBox()
      assert.ok(folded.width > shown.width, 'folded illustration left a narrow column')
      assert.ok(Math.abs(folded.x + folded.width / 2 - page.viewportSize().width / 2) < 1)
      await button('פתיחת המחשה').click()
      await el('.focusArt').waitFor()
    }
  }
  async function enter() {
    const before = page.url()
    await button('מצב לימוד').click()
    await el('#focusTitle').waitFor()
    if (!mobile)
      await page.waitForFunction(() => document.fullscreenElement === document.documentElement)
    assert.equal(page.url(), before)
    assert.equal(await page.evaluate(() => !!document.fullscreenElement), !mobile)
    assert.equal(await el('.bottomNav').isVisible(), false)
    assert.ok(await page.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight + 1))
  }
  async function returned() {
    await el('.focusEnter:focus').waitFor()
    await page.waitForFunction(() => !document.fullscreenElement)
    assert.equal(await el('.focusEnter').textContent(), 'המשך במצב לימוד')
  }
  async function advance() {
    const before = await current()
    await el('.focusNext').focus()
    for (let i = 0; i < 12 && (await current()) === before; i++) await page.keyboard.press('ArrowLeft')
    assert.notEqual(await current(), before)
  }

  await page.goto(appURL + '#study')
  await el('.focusEnter').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => window.scrollTo(0, 55))
  await enter()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'focusTitle')
  assert.equal(await el('.focusHint').textContent(), 'החלקה או חצים למעבר, Esc ליציאה')
  if (mobile) {
    const device = await page.context().newCDPSession(page)
    async function swipe(from, to) {
      for (const [type, x] of [
        ['touchStart', from],
        ['touchMove', to],
        ['touchEnd', null],
      ])
        await device.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: 165 }] : [] })
    }
    await swipe(315, 75)
    await el('.focusQuiz, .focusReader[data-part="2"]').first().waitFor()
    await swipe(75, 315)
    await el('.focusReader[data-part="1"] .focusPiece:visible').first().waitFor()
    assert.equal(await current(), '4a.1')
    await device.detach()
  }
  await checkSizes()
  await el('#focusTab3').click()
  await page.keyboard.press('Escape')
  await returned()
  assert.equal(await page.evaluate(() => window.scrollY), 55)
  assert.equal(await button('מילון').getAttribute('aria-pressed'), 'true')

  await enter()
  assert.equal(await el('.focusHint').count(), 0)
  assert.equal(await el('#focusTab3').getAttribute('aria-selected'), 'true')
  await page.context().setOffline(true)
  await button('הושלם').click()
  await button('לא הבנתי').click()
  await button('הערה אישית').click()
  await el('.focusNote textarea').fill('נשמר גם בלי רשת')
  await button('סגירת הערה').click()
  await advance()
  await page.goBack()
  await returned()
  const saved = await state()
  assert.equal(saved.current, '4a.2')
  assert.deepEqual(saved.done, ['4a.1'])
  assert.deepEqual(saved.unclear, ['4a.1'])
  assert.equal(saved.notes['4a.1'], 'נשמר גם בלי רשת')
  await page.context().setOffline(false)

  // Reading a shared passage leaves the saved place alone until a deliberate move.
  const link = new URL('/s/megillah/step/4a-5-1/', appURL).href
  await page.goto(link)
  await enter()
  assert.equal(await current(), '4a.5-1')
  assert.equal((await state()).current, '4a.2')
  await el('#focusTab2').click()
  await el('.focusTosafot select').selectOption('4a.5.3')
  await button('יציאה ממצב לימוד').click()
  await returned()
  assert.equal(await el('.tosafotCard[data-open=true]').getAttribute('data-comment'), '4a.5.3')
  await enter()
  assert.equal(await el('.focusTosafot select').inputValue(), '4a.5.3')
  await smaller.click()
  await advance()
  assert.equal(page.url(), link)
  await page.reload()
  await el('.focusEnter').waitFor()
  assert.equal(await el('.focusReader').count(), 0)
  await enter()
  assert.equal(await current(), '4a.5-2')
  assert.equal(await level(), '1')
  assert.deepEqual(errors, [])
  await page.close()
}

async function checkResizeAnchors() {
  const page = await browser.newPage({
    viewport: { width: 320, height: 480 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(8000)
  await page.addInitScript((key) => {
    Element.prototype.requestFullscreen = undefined
    localStorage.setItem(key, JSON.stringify({ current: '5b.16', focusSize: 3 }))
    localStorage.setItem(key + '.guest.focus.used', 'yes')
  }, storageKey)
  await page.goto(appURL + '#study')
  await page.locator('.focusEnter').click()
  await page.locator('.focusReader[data-size="3"]').waitFor()
  await page.evaluate(() => document.fonts.ready)
  // Both second pages merge into earlier pages in smaller type.
  await page.locator('.focusNext').click()
  await page.getByRole('button', { name: 'לחלק הבא בפירוש' }).click()
  const snapshot = () =>
    page.evaluate(() => {
      const cards = ['.focusPaper', '.focusGloss'].map((selector) => document.querySelector(selector))
      return cards.map((card) => {
        const { x, y, width, height } = card.getBoundingClientRect()
        const lines = [...card.querySelectorAll('[data-piece] .source, .focusLine[data-piece]')]
        return {
          rect: [x, y, width, height],
          lines: lines.filter((line) => line.offsetHeight).map((line) => line.innerText),
        }
      })
    })
  const start = await snapshot()
  let size = 3
  for (const level of [2, 1, 0, 1, 2, 3]) {
    await page.getByRole('button', { name: level < size ? 'הקטנת טקסט' : 'הגדלת טקסט' }).click()
    size = level
    assert.equal(await page.locator('.focusReader').getAttribute('data-size'), String(level))
    const current = await snapshot()
    for (const [i, { rect, lines }] of current.entries()) {
      const anchor = start[i].lines[0]
      assert.deepEqual(rect, start[i].rect)
      assert.ok(anchor && lines.join(' ').includes(anchor), 'lost passage at size ' + level)
      if (level === 0) assert.notEqual(lines[0], anchor, 'expected reflow to an earlier passage')
      if (level === 3) assert.deepEqual(lines, start[i].lines)
    }
  }
  await page.close()
}

try {
  await check(false)
  await check(true)
  await checkResizeAnchors()
  console.log('Focus navigation, fullscreen fallback, offline edits and shared-link restoration passed')
} finally {
  await browser.close()
}
