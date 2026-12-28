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
  await advance()
  assert.equal(page.url(), link)
  await page.reload()
  await el('.focusEnter').waitFor()
  assert.equal(await el('.focusReader').count(), 0)
  await enter()
  assert.equal(await current(), '4a.5-2')
  assert.deepEqual(errors, [])
  await page.close()
}

try {
  await check(false)
  await check(true)
  console.log('Focus navigation, fullscreen fallback, offline edits and shared-link restoration passed')
} finally {
  await browser.close()
}
