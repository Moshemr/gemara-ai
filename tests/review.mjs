import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { steps } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'

const url = process.env.APP_URL ?? 'http://localhost:4173'
const executablePath =
  process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
const first = tosafot.find((t) => t.id === '4a.1.1')
const extra = tosafot.find((t) => t.id === '5b.4.1')

async function check(width) {
  const mobile = width < 790
  const page = await browser.newPage({
    viewport: { width, height: 760 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(6500)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name, root = page) => root.getByRole('button', { name, exact: true })
  const click = (name, root) => button(name, root).click()
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('gemara-haya.megillah.v1')))
  const dialog = page.getByRole('dialog')
  const passage = page.locator('.studyReview')
  const comment = page.locator('.tosafotCard[data-open=true]')
  const badges = () => dialog.locator('.reviewBadges span').allTextContents()
  const question = () => dialog.locator('.flash h3').textContent()
  const layout = async () => {
    const selectors =
      'body,.studyReview,.questionBox>button,.tosafotActions,.modalBody,.flash,.flash .row,.options,.unclearList,.unclearLink'
    const overflow = await page
      .locator(selectors)
      .evaluateAll((nodes) =>
        nodes
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className || el.tagName),
      )
    assert.deepEqual(overflow, [], width + 'px overflow: ' + overflow.join(', '))
  }
  async function openReview() {
    if (mobile) await click('תפריט')
    await click('חזרה על הלימוד', page.locator('nav'))
    assert.equal(await button('מסומנים', dialog).getAttribute('aria-pressed'), 'true')
  }

  await page.goto(url)
  await page.locator('.continueStudy').click()
  await passage.waitFor()
  await page.evaluate(() => document.fonts.ready)
  await click('שאלת חזרה', page.locator('.questionBox'))
  await click('סימון לחזרה', page.locator('.questionBox'))
  await layout()
  await click('הגדרות תצוגה')
  await click('עצמאי', dialog)
  await click('סגירה', dialog)
  assert.equal(await page.locator('.tabs').count(), 0)
  await click('לא הבנתי', passage)
  await page.reload()
  assert.equal(await button('לא הבנתי', passage).getAttribute('aria-pressed'), 'true')
  await click('הצגת כלי הלימוד')
  await click('תוספות')
  await click('למדתי', comment)
  await click('לא הבנתי', comment)
  assert.equal(await button('לא הבנתי', comment).getAttribute('aria-pressed'), 'true')
  await layout()
  const saved = await state()
  assert.deepEqual(saved.review, [steps[0].id])
  assert.deepEqual(saved.unclear, [steps[0].id])
  assert.deepEqual(saved.tosafotUnclear, [first.id])
  assert.deepEqual(saved.done, [])
  assert.deepEqual(saved.tosafotDone, [first.id])
  await page.reload()
  await page.locator('.reader').waitFor()
  await openReview()

  // A passage with two independent marks appears only once. Removing either
  // mark must keep the card and its visible answer until both are cleared.
  assert.match(await dialog.locator('.flash .muted').textContent(), /1 מתוך 2/)
  assert.equal(await question(), steps[0].question)
  assert.deepEqual(await badges(), ['לחזרה', 'לא הבנתי'])
  await layout()
  await click('גילוי התשובה', dialog)
  await click('הסרה מהחזרה', dialog)
  assert.deepEqual(await badges(), ['לא הבנתי'])
  assert.equal(await dialog.locator('.rule').textContent(), steps[0].answer)
  await click('סימון לחזרה', dialog)
  await click('עכשיו הבנתי', dialog)
  assert.deepEqual(await badges(), ['לחזרה'])
  assert.deepEqual((await state()).unclear, [])
  await click('הסרה מהחזרה', dialog)
  assert.equal(await question(), first.question)
  assert.equal(await dialog.locator('.rule').count(), 0)
  assert.deepEqual(await badges(), ['לא הבנתי'])
  assert.equal(await button('סימון לחזרה', dialog).count(), 0)
  await click('גילוי התשובה', dialog)
  assert.equal(await dialog.locator('.rule').textContent(), first.answer)
  await click('לימוד התוספות', dialog)
  assert.equal(await comment.getAttribute('data-comment'), first.id)
  assert.equal(await button('לא הבנתי', comment).getAttribute('aria-pressed'), 'true')
  await openReview()
  await click('עכשיו הבנתי', dialog)
  await dialog.locator('.empty').waitFor()
  await click('לא הבנתי', dialog)
  await dialog.locator('.unclearEmpty').waitFor()
  assert.deepEqual((await state()).tosafotDone, [first.id])
  assert.deepEqual((await state()).tosafotUnclear, [])
  await click('סגירה', dialog)

  // A commentary without its own question and answer uses the title and summary.
  await page.goto(new URL('/s/megillah/step/5b-4/', url).href)
  await click('הצגת כלי הלימוד')
  await click('תוספות')
  await page.locator(`[data-comment="${extra.id}"] .tosafotToggle`).click()
  await click('לא הבנתי', comment)
  await openReview()
  assert.equal(await question(), extra.title)
  await click('גילוי התשובה', dialog)
  assert.equal(await dialog.locator('.rule').textContent(), extra.summary)
  await click('לימוד התוספות', dialog)
  assert.equal(await comment.getAttribute('data-comment'), extra.id)
  await click('לא הבנתי', comment)
  assert.deepEqual((await state()).tosafotUnclear, [])
  // Two lessons span sides of a daf. The list should follow the text, even
  // when the marks were saved backwards, and omit review-only passages.
  const marked = {
    ...saved,
    current: '5b.18',
    unclear: ['5b.1', '5a.19', '4b.1', '4a.11', '4a.5-1'],
    tosafotUnclear: [extra.id, '4a.5.3', '4a.5.1'],
    review: ['4a.2', '4a.5-1'],
    notes: { '4a.2': 'הערה פרטית' },
  }
  await page.evaluate(
    (data) => localStorage.setItem('gemara-haya.megillah.v1', JSON.stringify(data)),
    marked,
  )
  await page.reload()
  await passage.waitFor()
  await openReview()
  await click('לא הבנתי', dialog)
  const list = dialog.locator('.unclearList')
  assert.deepEqual(
    await list
      .locator('.unclearDaf')
      .evaluateAll((groups) =>
        groups.map((g) => [g.getAttribute('aria-label'), g.querySelectorAll('.unclearLink').length]),
      ),
    [
      ['דף ד׳', 5],
      ['דף ה׳', 3],
    ],
  )
  assert.deepEqual(
    await list.locator('.unclearLesson h4').allTextContents(),
    ['4a.5-1', '4a.11', '5a.19', extra.stepId].map((id) => steps.find((s) => s.id === id).lesson.title),
  )
  assert.deepEqual(
    await list
      .locator('.unclearLink')
      .evaluateAll((links) => links.map(({ dataset }) => dataset.comment ?? dataset.step)),
    ['4a.5-1', '4a.5.1', '4a.5.3', '4a.11', '4b.1', '5a.19', '5b.1', extra.id],
  )
  await layout()
  await list.locator('[data-step="4b.1"]').click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await button('לא הבנתי', passage).getAttribute('aria-pressed'), 'true')
  assert.deepEqual(await state(), { ...marked, current: '4b.1' })
  await openReview()
  await click('לא הבנתי', dialog)
  await list.locator('[data-comment="4a.5.3"]').click()
  assert.equal(await comment.getAttribute('data-comment'), '4a.5.3')
  assert.deepEqual(await state(), { ...marked, current: '4a.5-1' })
  assert.deepEqual(errors, [])
  await page.close()
  console.log('Review flags passed at ' + width + 'px')
}

try {
  await Promise.all([check(1366), check(320)])
} finally {
  await browser.close()
}
