import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decodePDFRawStream, PDFArray, PDFDocument } from 'pdf-lib'
import { chromium } from 'playwright-core'
import { steps } from '../src/data/megillah/lessons.ts'
import { previewPath } from '../src/utils/sharing.ts'

const url = process.env.APP_URL ?? 'http://localhost:4173'
assert.equal(steps.length, 74)
const all = steps.map((_, i) => i + 1)

// Identify a sheet by the text operators in its heading and source, ignoring footer numbering.
function signature(page) {
  const content = page.node.Contents()
  const streams =
    content instanceof PDFArray
      ? Array.from({ length: content.size() }, (_, i) => content.lookup(i))
      : [content]
  const text = streams
    .map((stream) => Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1'))
    .join('\n')
  const operators = text.match(/[^\r\n]+ T[jJ]\b/g)
  assert.ok(operators?.length, 'The downloaded sheet should contain printed text')
  return operators.slice(0, 180).join('')
}
// Each master starts again at page one. The picker numbers them consecutively.
const originals = []
for (const daf of [4, 5]) {
  const master = await PDFDocument.load(readFileSync('dist/pdf/megillah/source/' + daf + '.pdf'))
  assert.equal(master.getPageCount(), 37)
  originals.push(...master.getPages().map(signature))
}
assert.equal(new Set(originals).size, 74)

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
      await el('dialog[open],.selectionList,.selectionTabs').evaluateAll((nodes) =>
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
    for (let i = 0; i < (walk ? numbers.length : 1); i++) {
      if (i) await click('העמוד הבא בתצוגה')
      assert.deepEqual((await el('.printCount').textContent()).match(/\d+/g).map(Number), [
        i + 1,
        numbers.length,
      ])
      assert.equal(
        await el('.printPreview img').evaluate(async (img) => {
          await img.decode()
          return img.currentSrc
        }),
        new URL(previewPath(steps[numbers[i] - 1]), url).href,
      )
    }
  }
  async function download(numbers) {
    const link = el('.printDownload[download]')
    await link.waitFor({ timeout: 30000 })
    const [file] = await Promise.all([page.waitForEvent('download'), link.click()])
    assert.match(file.suggestedFilename(), /\.pdf$/i)
    const doc = await PDFDocument.load(readFileSync(await file.path()))
    assert.equal(doc.getPageCount(), numbers.length)
    assert.deepEqual(
      doc.getPages().map((p) => originals.indexOf(signature(p)) + 1),
      numbers,
    )
  }

  await edit()
  assert.equal(await checks.count(), 21)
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
  assert.equal(await checks.count(), 6)
  assert.deepEqual(await el('.dafFamily > .selectionItem .sheetRange').allTextContents(), [
    '1-37',
    '38-74',
  ])
  for (const i of [1, 4]) {
    assert.ok(await checks.nth(i).evaluate((input) => input.indeterminate))
    await checks.nth(i).check()
  }
  await confirm.click()
  await download([...all.slice(0, 17), ...all.slice(37, 58)])

  await edit()
  await tab('עמודי הדפסה')
  assert.equal(await checks.count(), 74)
  await layout()
  const ranges = el('.selectionPages')
  assert.equal(await ranges.inputValue(), '1-17,38-58')
  await ranges.fill('75')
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
  await download(all)
  await page.keyboard.press('Escape')
  await el('dialog[open]').waitFor({ state: 'hidden' })
  assert.equal(await stored(), before)

  // The print link should work both from the reader and on first load.
  await page.goto(new URL('/#print', url).href)
  await checks.nth(1).check()
  await checks.nth(9).check()
  // Failure of the second source must preserve the entire selection for retry.
  await page.route('**/pdf/megillah/source/5.pdf', (r) => r.fulfill({ status: 503 }), { times: 1 })
  await confirm.click()
  await el('.printError button').click()
  await download([5, 38])
  await page.keyboard.press('Escape')
  await el('dialog[open]').waitFor({ state: 'hidden' })
  assert.equal(new URL(page.url()).hash, '')
  await page.goto(new URL('/s/megillah/step/5b-2/#print', url).href)
  await checks.first().waitFor()
  assert.ok(await confirm.isDisabled())
  assert.equal(await stored(), before)
  assert.deepEqual(errors, [])
  console.log(
    'Verified custom PDFs, selection, deduplication, preview and text order, cancellation, reading state, direct links and retries',
  )
} finally {
  await browser.close()
}
