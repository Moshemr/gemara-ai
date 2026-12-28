import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decodePDFRawStream, PDFArray, PDFDocument } from 'pdf-lib'
import { chromium } from 'playwright-core'
import { brand, slogan, dedication, domain } from '../src/brand.ts'
import { guideFor } from '../src/data/megillah/dialogue.ts'
import { steps } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { studyMasters } from '../src/utils/printSheets.ts'
import { studySheet, tosafotSheet } from '../scripts/print/template.mjs'
import { appURL as url } from './app-url.mjs'

assert.equal(brand, 'גמרא בקצב שלך')
assert.equal(slogan, 'גמרא בהירה, צעד אחר צעד, מכל מקום')

// Expectations are explicit, independent of the application's selection routine.
const cases = [
  {
    unclear: ['5b.3', '4a.5-1'],
    tosafotUnclear: ['5b.4.1', '4a.5.3'],
    exact: ['4a.5-1', '4a.5.3', '5b.3', '5b.4.1'],
    related: ['4a.5-1', '4a.5.1', '4a.5.2', '4a.5.3', '5b.3', '5b.3.1', '5b.4', '5b.4.1'],
  },
  {
    unclear: [],
    tosafotUnclear: ['5b.1.1'],
    exact: ['5b.1.1'],
    related: ['5b.1', '5b.1.1'],
  },
  {
    unclear: ['4b.21'],
    tosafotUnclear: [],
    exact: ['4b.21'],
    related: ['4b.21', '4b.21.1', '4b.21.2'],
  },
]

// Compare complete page drawing streams, ignoring only pdf-lib's wrapping
// graphics-state commands and verifying the new page number separately.
function streams(page) {
  const raw = page.node.Contents()
  const list =
    raw instanceof PDFArray ? Array.from({ length: raw.size() }, (_, i) => raw.lookup(i)) : [raw]
  return list
    .map((s) => Buffer.from(decodePDFRawStream(s).decode()).toString('latin1'))
    .filter((s) => !['q', 'Q'].includes(s.trim()))
}

const masters = new Map()
const sheets = new Map()
for (const id of new Set(cases.flatMap((c) => c.related))) {
  const item = tosafot.find((t) => t.id === id)
  const entry = steps.find((s) => s.id === (item?.stepId ?? id))
  const base = studyMasters.flat().find((s) => /^\d+$/.test(s.source) && s.entry.id === entry.id)
  const source = item ? 'tosafot-full' : base.source
  if (!masters.has(source)) {
    const doc = await PDFDocument.load(readFileSync('dist/pdf/megillah/source/' + source + '.pdf'))
    assert.ok(doc.getTitle().includes(brand), 'Wrong brand on ' + source)
    masters.set(source, doc)
  }
  const page = masters.get(source).getPage(item ? tosafot.indexOf(item) : base.index)
  const preview = item ? '/pdf/megillah/preview/tosafot-full-' + item.id + '.jpg' : base.preview
  const html = item ? tosafotSheet(item, entry, 'full') : studySheet(base)
  const { turns } = guideFor(entry)
  const texts = item
    ? [item.text, item.summary, item.question, item.answer, item.rashi]
    : turns.flatMap((turn) => [turn.text, turns.length === 1 ? entry.explanation : turn.summary])
  for (const text of [brand, slogan, dedication, domain, ...texts].filter(Boolean)) {
    const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    assert.ok(html.includes(escaped), id + ' missing ' + text)
  }
  sheets.set(id, { preview: new URL(preview, url).href, content: streams(page).join('') })
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
const secret = 'PRIVATE-ONLY-NOTE-1098'
async function check(width) {
  const mobile = width < 790
  const page = await browser.newPage({
    viewport: { width, height: 760 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (
      request.method() !== 'GET' ||
      request.url().includes(secret) ||
      request.postData()?.includes(secret)
    )
      errors.push('Unexpected request: ' + request.method() + ' ' + request.url())
  })
  const key = 'gemara-haya.megillah.v1'
  const state = () => page.evaluate((k) => localStorage.getItem(k), key)
  const review = page.locator('main.sitePage')
  const packet = page.locator('dialog[open]:has(.unclearPacket)')
  const related = packet.locator('.includeRelated input[type=checkbox]')
  const button = (name, root = page) => root.getByRole('button', { name, exact: true })
  const ids = () =>
    page
      .locator('.unclearLink')
      .evaluateAll((links) => links.map((b) => b.dataset.comment ?? b.dataset.step))
  async function openList(unclear = [], tosafotUnclear = []) {
    const data = {
      current: '4a.8',
      done: ['5a.1'],
      saved: ['4a.1'],
      review: ['4a.2', ...unclear],
      notes: { '4a.5-1': secret },
      tosafotNotes: { '4a.5.3': secret },
      unclear,
      tosafotUnclear,
    }
    await page.evaluate(([k, value]) => localStorage.setItem(k, JSON.stringify(value)), [key, data])
    // Review now has its own URL. Start each independent case in the reader.
    await page.evaluate(() => history.replaceState(null, '', '/learn/#study'))
    await page.reload()
    if (mobile) await button('עוד').click()
    await button('חזרה על הלימוד', mobile ? review : page.locator('.dashboardSide')).click()
    await button('לא הבנתי', review).click()
  }
  async function verify(expected) {
    for (const [index, id] of expected.entries()) {
      if (index) await button('העמוד הבא בתצוגה', packet).click()
      assert.deepEqual((await packet.locator('.printCount').textContent()).match(/\d+/g).map(Number), [
        index + 1,
        expected.length,
      ])
      const image = await packet.locator('.printPreview img').evaluate(async (img) => {
        await img.decode()
        return img.currentSrc
      })
      assert.equal(image, sheets.get(id).preview)
    }
    const link = packet.locator('.printDownload[download]')
    await link.waitFor({ timeout: 30000 })
    const blob = await link.getAttribute('href')
    assert.match(blob, /^blob:/)
    assert.equal(await packet.locator('.printViewFile').getAttribute('href'), blob)
    assert.ok(!(await packet.innerText()).includes(secret))
    assert.ok(
      await page
        .locator('dialog[open],.modalBody,.unclearPacket,.printPager,.printFileActions')
        .evaluateAll((nodes) => nodes.every((n) => n.scrollWidth <= n.clientWidth + 1)),
    )
    const [file] = await Promise.all([page.waitForEvent('download'), link.click()])
    assert.match(file.suggestedFilename(), /\.pdf$/i)
    assert.ok(file.suggestedFilename().includes(brand))
    assert.ok(!file.suggestedFilename().includes(secret))
    const bytes = readFileSync(await file.path())
    assert.ok(!bytes.includes(secret))
    const doc = await PDFDocument.load(bytes)
    assert.equal(doc.getTitle(), brand + ' · מסכת מגילה')
    assert.equal(doc.getPageCount(), expected.length)
    for (const [i, p] of doc.getPages().entries()) {
      const content = streams(p)
      const number = Buffer.from(i + 1 + ' / ' + expected.length).toString('hex')
      assert.match(content.pop(), new RegExp('<' + number + '> Tj', 'i'))
      assert.ok(
        content.join('') === sheets.get(expected[i]).content,
        'Unexpected PDF content at ' + expected[i],
      )
    }
  }

  await page.goto(url)
  await page.locator('.continueStudy').click()
  await page.locator('.reader').waitFor()
  assert.equal(await page.locator('.brandName').textContent(), brand)
  assert.equal(await page.locator('.brand small').textContent(), slogan)
  await openList()
  await review.locator('.unclearEmpty').waitFor()
  assert.equal(await page.locator('.unclearPrint').count(), 0)
  for (const group of cases) {
    await openList(group.unclear, group.tosafotUnclear)
    assert.deepEqual(await ids(), group.exact)
    const before = await state()
    assert.equal(JSON.parse(before).notes['4a.5-1'], secret)
    await review.locator('.unclearPrint').click()
    assert.equal(await related.isChecked(), false)
    await verify(group.exact)
    await related.check()
    await verify(group.related)
    if (group === cases[0]) {
      await related.uncheck()
      await verify(group.exact)
    }
    await page.keyboard.press('Escape')
    await packet.waitFor({ state: 'hidden' })
    await review.locator('.unclearList').waitFor()
    assert.deepEqual(await ids(), group.exact)
    assert.equal(await state(), before)
  }
  assert.deepEqual(errors, [])
  await page.close()
  console.log('Unclear PDF checks passed at ' + width + 'px')
}

try {
  for (const width of [320, 1366]) await check(width)
} finally {
  await browser.close()
}
