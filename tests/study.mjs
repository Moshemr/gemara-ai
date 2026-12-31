import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { brand, dedication, slogan, studyMetadata } from '../src/brand.ts'
import { folios, lessons, steps } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { lessonSummaries } from '../src/data/megillah/summaries.ts'
import { appURL as url } from './app-url.mjs'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 760 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(10000)
  const el = (sel) => page.locator(sel)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const close = () => page.keyboard.press('Escape')
  const backToStudy = async () => {
    await btn('חזרה').click()
    await el('.reader').waitFor()
  }
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('gemara-haya.megillah.v1')))
  await page.goto(url)
  await page.locator('.continueStudy').click()
  await el('.reader').waitFor()
  await el('.brandName').waitFor()
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await el('.brand small').textContent(), slogan)
  assert.equal(await el('.dedication').textContent(), dedication)
  assert.equal(
    await el('meta[name=description]').getAttribute('content'),
    studyMetadata('ד׳').description,
  )
  for (const width of [320, 360, 375, 390, 414, 791, 945, 1024, 1061, 1101, 1241, 1280, 1440]) {
    await page.setViewportSize({ width, height: 760 })
    await el(width <= 790 ? '.bottomNav' : '.dashboardSide').waitFor()
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await el('.brand .brandName').textContent(), brand)
    assert.equal(await el('.brand small').isVisible(), width > 790)
    const overflow = await el('.top,body,.brand,.studyReview,.card,.dedication,.controls').evaluateAll(
      (nodes) => nodes.filter((x) => x.scrollWidth > x.clientWidth + 2).map((x) => x.className),
    )
    assert.deepEqual(overflow, [], width + 'px header layout')
    const height = await el('.dedication').evaluate((n) => n.clientHeight)
    assert.ok(height <= 38, 'Dedication at ' + width + 'px is ' + height + 'px tall')
  }
  await page.setViewportSize({ width: 320, height: 760 })
  const map = async (count) => {
    await btn('מפה').click()
    await el('.studyTotals').waitFor()
    assert.deepEqual(await el('.studyTotals b').allTextContents(), ['0 מתוך 867', count + ' מתוך 164'])
    await btn('דף ה׳').click()
    assert.equal(await el('.studyTotals b').last().textContent(), count + ' מתוך 164')
    await backToStudy()
  }
  await map(0)
  await btn('תוספות').click()
  await el('.tosafotDone').click()
  await map(1)
  await el('.tosafotDone').click()
  await map(0)
  const before = await stored()
  await btn('חיפוש בדפים').click()
  await btn('סיכום').click()
  const results = el('.summaryResult')
  assert.equal(await results.count(), lessons.length + folios.length)
  let dafIndex = 0
  for (let i = 0; i < lessons.length + folios.length; i++) {
    const title = await results.nth(i).locator('b').textContent()
    await results.nth(i).click()
    await el('.summaryMatch').waitFor()
    if (title.startsWith('סיכום דף')) {
      assert.equal(await el('.dafSummary li').count(), 5)
      assert.equal(
        await el('.summaryQuiz').count(),
        [9, 12, 9, 8, 6, 8, 9, 8, 8, 7, 7, 10, 14, 6, 12, 9, 7, 9, 9, 8, 9, 10][dafIndex++],
      )
      const first = el('.summaryQuiz').first()
      assert.ok(await first.locator('p').isHidden())
      await first.locator('summary').click()
      assert.ok(await first.locator('p').isVisible())
    } else {
      const lesson = lessons.find((l) => l.title === title)
      const summary = lessonSummaries[lesson.steps[0].id]
      assert.deepEqual(await el('.summaryMatch dd').allTextContents(), [
        summary.question,
        summary.conclusion,
        summary.open,
      ])
    }
    assert.ok(await el('main.sitePage').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
    await btn('חזרה לתוצאות').click()
  }
  await backToStudy()
  assert.deepEqual(await stored(), before)
  await el('.printOpen').click()
  await el('.printCustom').click()
  const level = el('select.printTosafotLevel')
  const mode = el('select.printTosafotMode')
  await level.waitFor()
  assert.ok(await level.isDisabled())
  await btn('בחירת הכול').click()
  await level.selectOption('all')
  await mode.selectOption('full')
  await el('.selectionConfirm').click()
  assert.equal(await level.inputValue(), 'all')
  assert.equal(await mode.inputValue(), 'full')
  // One title page, one review per daf, one page per step and each selected commentary.
  const basePages = 1 + folios.length + steps.length
  const allPages = basePages + tosafot.length
  const recommendedPages = basePages + tosafot.filter((item) => item.recommended).length
  assert.equal(await el('.printCount').textContent(), 'עמוד 1 מתוך ' + allPages)
  await el('.printPaper img').evaluate((img) => img.decode())
  await el('.printPaper').click()
  await el('.largePaper img').waitFor()
  await btn('הגדלת עמוד').click()
  assert.ok(await el('.largePaper').evaluate((n) => n.scrollWidth > n.clientWidth))
  await btn('עמוד הבא').click()
  await btn('התאמה לרוחב').click()
  await close()
  await el('.largePaper').waitFor({ state: 'hidden' })
  assert.equal(await el('.printCount').textContent(), 'עמוד 2 מתוך ' + allPages)
  await el('.printCustom').click()
  assert.equal(await mode.inputValue(), 'full')
  await level.selectOption('recommended')
  await mode.selectOption('summary')
  await el('.selectionConfirm').click()
  assert.equal(await el('.printCount').textContent(), 'עמוד 1 מתוך ' + recommendedPages)
  await backToStudy()
  assert.deepEqual(await stored(), before)
  assert.deepEqual(errors, [])
  console.log('Checked compact branding, both map counts, all summaries, custom options and zoom')
} finally {
  await browser.close()
}
