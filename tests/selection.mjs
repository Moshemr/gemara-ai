import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decodePDFRawStream, PDFArray, PDFDocument } from 'pdf-lib'
import { chromium } from 'playwright-core'
import { steps } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { previewPath } from '../src/utils/sharing.ts'
import { printSheets, studyMasters } from '../src/utils/printSheets.ts'
import { appURL as url } from './app-url.mjs'

assert.equal(steps.length, 867)
const all = steps.map((_, i) => i + 1)

// Identify a sheet by the text operators in its heading and source, ignoring footer numbering.
function signature(page) {
  const content = page.node.Contents()
  const streams =
    content instanceof PDFArray
      ? Array.from({ length: content.size() }, (_, i) => content.lookup(i))
      : [content]
  const operators = streams.flatMap((stream) => {
    const text = Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1')
    const lines = text.match(/[^\r\n]+ T[jJ]\b/g) ?? []
    // Exclude the page-number stream, but include the embedded lesson summary
    // because the header and the first paragraphs match the regular sheet.
    return lines.length > 1 ? lines : []
  })
  assert.ok(operators.length, 'The downloaded sheet should contain printed text')
  return operators.join('')
}

const identify = new Map()
for (const layouts of studyMasters) {
  const source = layouts[0].source
  const master = await PDFDocument.load(readFileSync('dist/pdf/megillah/source/' + source + '.pdf'))
  assert.equal(master.getPageCount(), layouts.length)
  for (const layout of layouts) identify.set(signature(master.getPage(layout.index)), layout.preview)
}
assert.equal(identify.size, studyMasters.flat().length)
const expected = (numbers) => printSheets(numbers.map((n) => steps[n - 1]))

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 720 } })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const el = (s) => page.locator(s)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const checks = el('.selectionList input[type=checkbox]')
  const confirm = el('.selectionConfirm')
  const edit = () => el('.printCustom').click()
  const tab = (name) => el('.selectionTabs button').filter({ hasText: name }).click()
  const stored = () => page.evaluate(() => localStorage.getItem('gemara-haya.megillah.v1'))
  const note = 'הערה אישית לבדיקת פרטיות'
  await page.goto(url)
  await page.locator('.continueStudy').click()
  await el('.printOpen').waitFor()
  await page.evaluate(
    (n) =>
      localStorage.setItem(
        'gemara-haya.megillah.v1',
        JSON.stringify({
          current: '4b.3',
          notes: { '4b.3': n },
          saved: ['4a.3'],
          done: ['4a.1'],
        }),
      ),
    note,
  )
  await page.reload()
  await el('.printOpen').click()
  const before = await stored()
  assert.equal(JSON.parse(before).notes['4b.3'], note)

  async function layout() {
    assert.ok(
      await el('dialog[open],.sitePage,.selectionList,.selectionTabs').evaluateAll((nodes) =>
        nodes.every((n) => n.scrollWidth <= n.clientWidth + 1),
      ),
    )
    const tabs = await el('.selectionTabs button').evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect().toJSON()),
    )
    assert.equal(tabs.length, 3)
    for (const [i, rect] of tabs.entries())
      for (const other of tabs.slice(i + 1))
        assert.ok(
          rect.right <= other.left + 1 ||
            other.right <= rect.left + 1 ||
            rect.bottom <= other.top + 1 ||
            other.bottom <= rect.top + 1,
          'Overlapping tabs at 320px',
        )
  }
  async function preview(numbers, walk = false) {
    const layouts = expected(numbers)
    for (let i = 0; i < (walk ? layouts.length : 1); i++) {
      if (i) await click('העמוד הבא בתצוגה')
      assert.deepEqual((await el('.printCount').textContent()).match(/\d+/g).map(Number), [
        i + 1,
        layouts.length,
      ])
      assert.equal(
        await el('.printPreview img').evaluate(async (img) => {
          await img.decode()
          return img.currentSrc
        }),
        new URL(layouts[i].preview, url).href,
      )
    }
  }
  async function download(numbers) {
    const link = el('.printDownload[download]')
    await link.waitFor({ timeout: 90000 })
    const [file] = await Promise.all([page.waitForEvent('download'), link.click()])
    assert.match(file.suggestedFilename(), /\.pdf$/i)
    const doc = await PDFDocument.load(readFileSync(await file.path()))
    const layouts = expected(numbers)
    assert.equal(doc.getPageCount(), layouts.length)
    assert.deepEqual(
      doc.getPages().map((p) => identify.get(signature(p))),
      layouts.map((s) => s.preview),
    )
  }

  await edit()
  assert.equal(await checks.count(), 194)
  assert.ok(await confirm.isDisabled())
  await layout()
  // Select daf 5 first to verify that the PDF still follows tractate order.
  await checks.nth(15).check()
  await checks.nth(4).check()
  await checks.first().check()
  await confirm.click()
  const topics = [1, 2, 3, 4, 13, 14, 15, 16, 17, 56, 57, 58]
  await download(topics)
  await preview(topics, true)

  await edit()
  await tab('נושאים')
  assert.ok((await checks.first().isChecked()) && (await checks.nth(4).isChecked()))
  assert.ok(await checks.nth(15).isChecked())
  await click('ניקוי')
  assert.ok(await confirm.isDisabled())
  await click('ביטול')
  await download(topics)

  // Both cross-amud topics overlap their own side A by one page (13 and 56).
  await edit()
  await tab('דפים')
  assert.equal(await checks.count(), 66)
  assert.deepEqual(await el('.dafFamily > .selectionItem .sheetRange').allTextContents(), [
    '1-37',
    '38-74',
    '75-122',
    '123-165',
    '166-206',
    '207-241',
    '242-282',
    '283-320',
    '321-359',
    '360-405',
    '406-440',
    '441-484',
    '485-528',
    '529-565',
    '566-613',
    '614-650',
    '651-680',
    '681-716',
    '717-760',
    '761-791',
    '792-828',
    '829-867',
  ])
  for (const i of [1, 4]) {
    assert.ok(await checks.nth(i).evaluate((input) => input.indeterminate))
    await checks.nth(i).check()
  }
  await confirm.click()
  await download([...all.slice(0, 17), ...all.slice(37, 58)])

  await edit()
  await tab('עמודי הדפסה')
  assert.equal(await checks.count(), 867)
  await layout()
  const ranges = el('.selectionPages')
  assert.equal(await ranges.inputValue(), '1-17,38-58')
  await ranges.fill('868')
  assert.ok(await confirm.isDisabled())
  await ranges.fill('74, 37–39, 1-3, 2, 38, 14')
  await confirm.click()
  const sorted = [1, 2, 3, 14, 37, 38, 39, 74]
  await preview(sorted, true)
  await download(sorted)

  await edit()
  await click('בחירת הכול')
  await confirm.click()
  await preview(all)
  assert.equal(expected(all).length, 890)
  await download(all)
  await click('חזרה')
  await el('main[data-page=print]').waitFor({ state: 'hidden' })
  assert.equal(await stored(), before)

  // The print link should work both from the reader and on first load.
  await page.goto(new URL('#print', url).href)
  await el('main.sitePage .selectionList').waitFor()
  assert.equal(new URL(page.url()).hash, '#/print')
  assert.equal(await el('dialog[open]').count(), 0)
  await layout()
  await checks.nth(1).check()
  await checks.nth(9).check()
  // Failure of the second source must preserve the entire selection for retry.
  await page.route('**/pdf/megillah/source/5.pdf', (r) => r.fulfill({ status: 503 }), { times: 1 })
  await confirm.click()
  await el('.printError button').click()
  await download([5, 38])
  await click('חזרה')
  await el('.reader').waitFor()
  assert.equal(new URL(page.url()).hash, '#study')
  await page.goto(new URL('/s/megillah/step/5b-2/#print', url).href)
  await checks.first().waitFor()
  assert.ok(await confirm.isDisabled())
  assert.equal(await stored(), before)
  assert.deepEqual(errors, [])
  console.log(
    'Verified custom PDFs, selection, deduplication, preview and text order, cancellation, reading state, direct links and retries',
  )

  // Include both halves of 4a.5, the step with a private note, and a step on the next daf.
  const mixed = [5, 6, 16, 39]
  assert.deepEqual(
    mixed.map((n) => steps[n - 1].id),
    ['4a.5-1', '4a.5-2', '4b.3', '5a.2'],
  )
  const level = el('select.printTosafotLevel')
  const mode = el('select.printTosafotMode')
  await tab('עמודי הדפסה')
  assert.ok(await level.isDisabled())
  await ranges.fill('39, 16, 5-6, 5')
  assert.ok(await level.isEnabled())
  await level.selectOption('all')
  await mode.selectOption('full')
  await confirm.click()
  assert.equal(await level.inputValue(), 'all')
  assert.equal(await mode.inputValue(), 'full')
  await edit()
  assert.equal(await mode.inputValue(), 'full')
  await mode.selectOption('summary')
  await level.selectOption('none')
  await confirm.click()
  assert.equal(await level.inputValue(), 'none')
  assert.ok(await mode.isHidden())
  await preview(mixed)

  // Check that the text signatures distinguish both modes even for the same commentary.
  const insertPath = (kind, item) => '/pdf/megillah/preview/tosafot-' + kind + '-' + item.id + '.jpg'
  for (const kind of ['summary', 'full']) {
    const source = await PDFDocument.load(
      readFileSync('dist/pdf/megillah/source/tosafot-' + kind + '.pdf'),
    )
    assert.equal(source.getPageCount(), tosafot.length)
    tosafot.forEach((item, i) => identify.set(signature(source.getPage(i)), insertPath(kind, item)))
  }
  assert.equal(identify.size, studyMasters.flat().length + 2 * tosafot.length)

  async function checkInserts(choice, kind) {
    await level.selectOption(choice)
    if (kind === 'full') await mode.selectOption(kind)
    assert.equal(await mode.inputValue(), kind)
    const paths = mixed.flatMap((n) => {
      const entry = steps[n - 1]
      const comments = tosafot.filter(
        (item) => item.stepId === entry.id && (choice === 'all' || item.recommended),
      )
      return [previewPath(entry), ...comments.map((item) => insertPath(kind, item))]
    })
    assert.equal(await el('dialog[open]').count(), 0)
    assert.ok(await el('main[data-page=print]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
    for (const [i, path] of paths.entries()) {
      if (i) await click('העמוד הבא בתצוגה')
      assert.deepEqual((await el('.printCount').textContent()).match(/\d+/g).map(Number), [
        i + 1,
        paths.length,
      ])
      assert.equal(
        await el('.printPreview img').evaluate(async (img) => {
          await img.decode()
          return img.currentSrc
        }),
        new URL(path, url).href,
      )
    }
    const link = el('.printDownload[download]')
    await link.waitFor({ timeout: 90000 })
    const [file] = await Promise.all([page.waitForEvent('download'), link.click()])
    const doc = await PDFDocument.load(readFileSync(await file.path()))
    assert.deepEqual(
      doc.getPages().map((p) => identify.get(signature(p))),
      paths,
    )
    for (const [index, sheet] of doc.getPages().entries()) {
      // pdf-lib appends the new running number as a separate text stream.
      const streams = sheet.node.Contents()
      const label = Buffer.from(
        decodePDFRawStream(streams.lookup(streams.size() - 1)).decode(),
      ).toString('latin1')
      const number = Buffer.from(index + 1 + ' / ' + paths.length).toString('hex')
      assert.match(label, new RegExp('<' + number + '> Tj', 'i'))
    }
  }

  await checkInserts('recommended', 'summary')
  await checkInserts('all', 'full')
  await level.selectOption('none')
  assert.ok(await mode.isHidden())
  await preview(mixed, true)
  await download(mixed)
  await edit()
  assert.equal(await ranges.inputValue(), '5-6,16,39')
  assert.equal(await checks.count(), 867)
  await ranges.fill('16')
  await confirm.click()
  await preview([16])
  assert.ok(await level.isHidden())
  assert.ok(await mode.isHidden())
  await click('חזרה')
  await el('main[data-page=print]').waitFor({ state: 'hidden' })
  assert.equal(await stored(), before)
  assert.deepEqual(errors, [])
  console.log(
    'Verified Tosafot controls, preview and PDF order, numbering, original selection and privacy',
  )
} finally {
  await browser.close()
}
