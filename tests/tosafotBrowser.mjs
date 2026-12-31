import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { appURL as url } from './app-url.mjs'

const executablePath =
  process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
const comment = (id) => tosafot.find((item) => item.id === id)
const first = comment('4a.1.1')
const extra = comment('4a.5.3')
const withRashi = comment('5b.3.1')

async function check(width) {
  const page = await browser.newPage({
    viewport: { width, height: 780 },
    isMobile: width < 790,
    hasTouch: width < 790,
  })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('gemara-haya.megillah.v1')))
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const panel = page.locator('.tosafotPanel')
  const tab = page.locator('.reader .tabs').getByRole('button', { name: 'תוספות', exact: true })
  const active = panel.locator('.tosafotCard[data-open=true]')
  const progress = panel.locator('progress')
  const layout = async () => {
    const problems = await page
      .locator('body,.tabs,.tosafotPanel,.tosafotCard,.tosafotContent,.modalBody')
      .evaluateAll((nodes) =>
        nodes
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className || el.tagName),
      )
    assert.deepEqual(problems, [], width + 'px overflow: ' + problems.join(', '))
  }
  async function verifyCard(item) {
    assert.equal(await active.getAttribute('data-comment'), item.id)
    assert.equal(await active.locator('.tosafotToggle').getAttribute('aria-expanded'), 'true')
    assert.equal(await active.locator('strong').textContent(), item.title)
    assert.ok((await active.textContent()).includes(item.summary))
    assert.equal(await active.locator('.tosafotPick').count(), Number(item.recommended))
    assert.equal(await active.locator('.tosafotHeading').count(), Number(!!item.heading))
    assert.equal(await active.locator('.tosafotAside').count(), Number(!item.rashi))
    for (const key of ['question', 'answer', 'insight', 'rashi']) {
      const field = active.locator('.tosafotField.' + key)
      assert.equal(await field.count(), Number(!!item[key]))
      if (item[key]) assert.ok((await field.textContent()).includes(item[key]))
    }
    await layout()
  }

  await page.goto(url)
  await page.locator('.continueStudy').click()
  await tab.waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert.ok(await tab.evaluate((el) => el.classList.contains('hasTosafot')))
  assert.equal(await panel.count(), 0)
  await tab.click()
  await verifyCard(first)
  assert.equal(
    await progress.getAttribute('max'),
    String(tosafot.filter((t) => t.id.startsWith('4')).length),
  )
  const original = active.locator('.tosafotOriginal')
  assert.ok(await original.locator('p').isHidden())
  await original.locator('summary').click()
  assert.ok(await original.locator('p').isVisible())
  assert.equal(await original.locator('p').textContent(), first.text)
  assert.equal(await original.locator('a').getAttribute('href'), first.url)
  await layout()
  await original.locator('summary').click()

  await btn('למדתי').click()
  assert.equal(await progress.getAttribute('value'), '1')
  assert.ok(await active.locator('.readCheck').isVisible())
  await btn('הערה לתוספות').click()
  const editor = active.locator('textarea')
  await editor.fill('מה מוסיפים על אונו?')
  await btn('שמירה').click()
  await page.reload()
  await tab.click()
  assert.deepEqual((await state()).tosafotDone, [first.id])
  assert.equal(await btn('למדתי').getAttribute('aria-pressed'), 'true')
  assert.equal(await active.locator('.tosafotSaved').textContent(), 'מה מוסיפים על אונו?')
  await btn('הערה לתוספות').click()
  assert.equal(await editor.inputValue(), 'מה מוסיפים על אונו?')
  await editor.fill('לוד וגיא החרשים')
  await btn('שמירה').click()
  assert.deepEqual((await state()).tosafotNotes, { [first.id]: 'לוד וגיא החרשים' })
  await btn('הערה לתוספות').click()
  await btn('מחיקת הערה לתוספות').click()
  assert.equal((await state()).tosafotNotes[first.id], 'לוד וגיא החרשים')
  await btn('מחיקה').click()
  assert.deepEqual((await state()).tosafotNotes, {})
  assert.deepEqual((await state()).notes, {})
  assert.deepEqual((await state()).done, [])
  await btn('למדתי').click()
  assert.equal(await progress.getAttribute('value'), '0')
  assert.deepEqual((await state()).tosafotDone, [])

  // A passage without its own commentary still leads to the sugya and page.
  await page.locator('.markDone').click()
  await page.locator('.next').click()
  await page.locator('.markDone').click()
  await page.locator('.next').click()
  assert.ok(!(await tab.evaluate((el) => el.classList.contains('hasTosafot'))))
  await tab.click()
  assert.ok(await panel.locator('.noTosafot').isVisible())
  assert.equal(await active.count(), 0)
  const related = comment('4a.2.1')
  await panel.locator('.tosafotLink').filter({ hasText: related.title }).click()
  await verifyCard(related)
  assert.equal((await state()).current, related.stepId)
  const more = panel.locator('.tosafotPage')
  await more.locator('summary').click()
  await more
    .locator('.tosafotLink')
    .filter({ hasText: comment('4a.5.2').title })
    .click()
  await verifyCard(comment('4a.5.2'))
  const expand = panel.locator('.tosafotMore')
  assert.equal(await expand.getAttribute('aria-expanded'), 'false')
  await expand.click()
  assert.equal(await panel.locator('.tosafotToggle').count(), 3)
  await panel.locator('.tosafotToggle').filter({ hasText: extra.title }).click()
  await verifyCard(extra)
  await expand.click()
  assert.equal(await active.count(), 0)

  await btn('חיפוש בדפים').click()
  await page.getByRole('searchbox').fill('תוספות')
  const results = page.locator('main.sitePage .tosafotResult')
  assert.deepEqual(
    await results.locator('b').allTextContents(),
    tosafot.map((item) => item.title),
  )
  await layout()
  await results.filter({ hasText: withRashi.title }).click()
  await verifyCard(withRashi)
  assert.equal((await state()).current, withRashi.stepId)
  assert.equal(
    await progress.getAttribute('max'),
    String(tosafot.filter((t) => t.id.startsWith('5')).length),
  )
  // Follow the exact commentary, including the second one on 23a.7.
  for (const item of tosafot.filter((t) => t.rashi && !t.text.includes('רש"י'))) {
    await btn('חיפוש בדפים').click()
    await page.getByRole('searchbox').fill('תוספות')
    await results.filter({ hasText: item.title }).click()
    await verifyCard(item)
  }
  assert.deepEqual((await state()).done, ['4a.1', '4a.2'])
  assert.deepEqual(errors, [])
  await page.close()
  console.log('Tosafot reader passed at ' + width + 'px')
}

try {
  await Promise.all([check(1366), check(320)])
} finally {
  await browser.close()
}
