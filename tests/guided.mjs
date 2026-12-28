import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { appURL as url } from './app-url.mjs'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 750 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const el = (selector) => page.locator(selector)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const text = (selector) => el(selector).textContent()
  const speaker = () => text('.speech[data-active=true] .voiceName')
  const dates = () => el('.calendarGrid strong').allTextContents()
  const close = async () => {
    await click('סגירה')
    await el('dialog[open]').waitFor({ state: 'hidden' })
  }
  await page.goto(new URL('/s/megillah/step/4b-13/', url).href)
  await el('.reader').waitFor()
  await page.evaluate(() => document.fonts.ready)
  console.log('Mobile tools and single-row navigation')
  const share = el('.reader .tools .shareButton')
  const note = button('הערה אישית')
  await share.waitFor()
  const a = await share.boundingBox(),
    b = await note.boundingBox()
  const gap = a.x - (b.x + b.width)
  assert.ok(gap >= -1 && gap <= 12, 'WhatsApp should sit immediately to the right of the note')
  assert.ok(
    Math.abs(a.y + a.height / 2 - b.y - b.height / 2) < 3,
    'Share and note should be on one line',
  )
  assert.equal(await el('.controls .shareButton').count(), 0)
  assert.ok((await el('.controls').boundingBox()).height <= 72, 'Navigation must fit in one compact row')
  assert.ok(await el('.cardTop').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
  await share.click()
  const message = new URL(await el('.sendWhatsApp').getAttribute('href')).searchParams.get('text')
  assert.ok(message.endsWith('/s/megillah/step/4b-13/'))
  await close()

  console.log('Speaker selection, calendar comparison and reduced motion')
  assert.deepEqual(await el('.voiceName').allTextContents(), ['הגמרא', 'תנא קמא', 'רבי יוסי'])
  assert.equal(await speaker(), 'הגמרא')
  assert.equal(await el('.visualToggle').getAttribute('aria-expanded'), 'false')
  await el('.visualToggle').click()
  assert.equal(await el('.options [aria-pressed=true]').count(), 0)
  await el('.pickTurn').nth(1).click()
  assert.equal(await speaker(), 'תנא קמא')
  assert.deepEqual(await dates(), ['י״ג', 'י״ד', 'י״ג'])
  await el('.pickTurn').nth(2).click()
  assert.equal(await speaker(), 'רבי יוסי')
  assert.match(await text('.options [aria-pressed=true]'), /רבי יוסי/)
  assert.deepEqual(await dates(), ['י״ג', 'י״ד', 'י״ד'])
  assert.match(await text('.visualContrast'), /רבי יוסי/)
  await click('צעד הבא בהמחשה')
  assert.deepEqual(await dates(), ['י״ג', 'י״ג', 'י״ד'])
  assert.equal(await speaker(), 'רבי יוסי')
  assert.equal(
    await el('.visualMarker')
      .first()
      .evaluate((n) => getComputedStyle(n).transitionDuration),
    '0s',
  )
  await el('.visualReturn').click()
  assert.deepEqual(await dates(), ['י״ג', 'י״ד', 'י״ד'])
  await el('.visualToggle').click()

  console.log('Inline details, page glossary and return to the same speaker')
  await click('רבי יוסי')
  assert.match(await text('.smallHelp'), /בן חלפתא/)
  await click('סגירת הסבר')
  await click('מה זה מחלוקת?')
  assert.match(await text('.smallHelp .inPlace'), /מוקפים/)
  await click('הרחבה ומושגי הדף')
  assert.equal(await text('.conceptCard h3'), 'מחלוקת')
  await click('לרשימת המושגים')
  await click('הדף כולו')
  await el('.conceptSearch input').fill('ברייתה')
  await click('ברייתא')
  assert.match(await text('.conceptCard > p:first-of-type'), /מחוץ למשנה/)
  await close()
  assert.equal(await speaker(), 'רבי יוסי')

  console.log('Jump to an earlier dispute and persist study modes')
  await el('.stepRow .progress').click()
  assert.match(await text('.flowNode [aria-current=step]'), /רבי יוסי/)
  const first = el('.flowList li').filter({ has: page.getByText('הברייתא הראשונה', { exact: true }) })
  await first
    .locator('.flowNode > button:not(.related)')
    .filter({ has: page.getByText('רבי', { exact: true }) })
    .click()
  await el('dialog[open]').waitFor({ state: 'hidden' })
  assert.equal(await speaker(), 'רבי')
  assert.match(await text('.speech[data-active=true] .sourceTag'), /ברייתא א׳/)
  await page.setViewportSize({ width: 1280, height: 840 })
  await el('aside .calendarGrid').waitFor()
  assert.match(await text('.options [aria-pressed=true]'), /ברייתא א׳/)
  assert.deepEqual(await dates(), ['י״ג', 'י״ד', 'י״ד'])
  for (const [name, mode] of [
    ['רגיל', 'standard'],
    ['עצמאי', 'independent'],
    ['מודרך', 'guided'],
  ]) {
    await click('הגדרות תצוגה')
    await click(name)
    await click('חזרה')
    await el('.reader').waitFor()
    await page.reload()
    await el('.reader').waitFor()
    assert.equal(await el('.app').getAttribute('data-mode'), mode)
    assert.equal(await el('.guideQuestion').count(), mode === 'guided' ? 1 : 0)
    if (mode === 'independent') {
      assert.equal(await el('.voiceName').count(), 0)
      await click('הצגת כלי הלימוד')
      await el('.voiceName').first().waitFor()
    }
    assert.equal(await el('.voiceName').count(), 3)
  }
  assert.deepEqual(errors, [])
  console.log('Guided study browser checks passed')
} finally {
  await browser.close()
}
