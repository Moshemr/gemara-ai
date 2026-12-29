import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadImage } from '@napi-rs/canvas'
import { decodePDFRawStream, PDFArray, PDFDocument, PDFName } from 'pdf-lib'
import { chromium } from 'playwright-core'
import { steps } from '../src/data/megillah/lessons.ts'
import { printSheets, studyMasters } from '../src/utils/printSheets.ts'
import { brand } from '../src/brand.ts'
import { allTargets, origin, printFor, scopes, targetFor } from '../src/utils/sharing.ts'
import { appURL as url } from './app-url.mjs'

const lookup = (dict, name) => dict?.lookup(PDFName.of(name))
function embeddedFont(page) {
  const fonts = lookup(page.node.Resources(), 'Font')
  return fonts?.keys().some((key) => {
    const font = fonts.lookup(key)
    // Chromium can embed the entire Hebrew face as Type 3 glyph streams.
    if (lookup(font, 'Subtype')?.toString() === '/Type3') {
      const glyphs = lookup(font, 'CharProcs')
      return (
        lookup(font, 'ToUnicode')?.getContentsSize() > 0 &&
        glyphs?.keys().some((glyph) => glyphs.lookup(glyph).getContentsSize() > 0)
      )
    }
    const base = lookup(font, 'DescendantFonts')?.lookup(0) ?? font
    const descriptor = lookup(base, 'FontDescriptor')
    return ['FontFile', 'FontFile2', 'FontFile3'].some(
      (name) => lookup(descriptor, name)?.getContentsSize() > 0,
    )
  })
}

async function checkPDF({ path, entries }) {
  const doc = await PDFDocument.load(readFileSync('dist' + path))
  const packet = printSheets(entries)
  assert.equal(doc.getPageCount(), packet.length, path)
  assert.equal(packet.length, entries.length + (path.includes('/daf/') ? 2 : 0))
  assert.ok(doc.getTitle().includes(brand))
  for (const [index, sheet] of doc.getPages().entries()) {
    const layout = packet[index]
    const label = path + ' ' + layout.title
    if (layout.kind === 'step' || layout.kind === 'lesson') {
      const links = sheet.node.Annots()
      const urls = Array.from({ length: links.size() }, (_, i) =>
        lookup(lookup(links.lookup(i), 'A'), 'URI').decodeText(),
      )
      assert.ok(
        urls.includes('https://www.sefaria.org/Megillah.' + layout.entry.ref + '?lang=he'),
        label,
      )
    }
    const { width, height } = sheet.getSize()
    assert.ok(
      Math.abs(width - 595.28) < 2 && Math.abs(height - 841.89) < 2,
      'Expected portrait A4 in ' + label,
    )
    assert.ok(embeddedFont(sheet), 'Missing embedded typeface in ' + label)
    const content = sheet.node.Contents()
    assert.ok(content, 'Missing content in ' + label)
    const streams =
      content instanceof PDFArray
        ? Array.from({ length: content.size() }, (_, i) => content.lookup(i))
        : [content]
    assert.ok(
      streams.some((stream) =>
        /\bT[Jj]\b/.test(Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1')),
      ),
      'Missing printed text in ' + label,
    )
  }
}

// Check grouping independently of the resolver used to create the files.
const files = new Set(),
  images = new Set()
for (const { scope, entry } of allTargets()) {
  const set = printFor(scope, entry)
  const expected = steps.filter((s) => {
    if (scope === 'step') return s.id === entry.id
    if (scope === 'lesson') return s.lesson === entry.lesson
    if (scope === 'page') return s.ref.split('.')[0] === entry.ref.split('.')[0]
    return s.ref.match(/^\d+/)[0] === entry.ref.match(/^\d+/)[0]
  })
  assert.deepEqual(
    set.entries.map((s) => s.id),
    expected.map((s) => s.id),
  )
  assert.deepEqual(
    set.previews,
    expected.map((s) => '/pdf/megillah/preview/' + s.id.replace('.', '-') + '.jpg'),
  )
  files.add(set.path)
  await checkPDF(set)
  for (const path of set.previews) images.add(path)
}
assert.equal(files.size, allTargets().length)
assert.equal(images.size, steps.length)
for (const layout of studyMasters.flat()) images.add(layout.preview)
assert.equal(images.size, studyMasters.flat().length)
for (const path of images) {
  const bytes = readFileSync('dist' + path)
  assert.equal(bytes.readUInt16BE(), 0xffd8, path)
  const img = await loadImage(bytes)
  assert.ok(
    img.width > 0 && Math.abs(img.height / img.width - Math.SQRT2) < 0.02,
    'Expected A4 preview in ' + path,
  )
}
console.log('Checked all PDF files, page counts, embedded fonts and JPEG previews')

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 740 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.setDefaultTimeout(8000)
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const el = (selector) => page.locator(selector)
  const open = btn('הורדת דפי לימוד ב־PDF')
  const href = el('a.printDownload[download]')
  const next = btn('העמוד הבא בתצוגה')
  const prev = btn('העמוד הקודם בתצוגה')
  const lesson = steps.find((e) => e.id === '4b.3')
  const passage = targetFor('step', lesson)
  const key = 'gemara-haya.megillah.v1'
  const note = 'הערה פרטית שאסור להדפיס'
  const stored = { current: '4b.21', notes: { [lesson.id]: note }, done: ['4a.1'], saved: ['4b.2'] }
  await page.goto(url)
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, stored])
  await page.goto(new URL(passage.path, url).href)
  await open.waitFor()
  await page.evaluate(() => document.fonts.ready)
  const before = await page.evaluate((k) => localStorage.getItem(k), key)
  assert.equal(JSON.parse(before).notes[lesson.id], note)
  const print = await open.boundingBox(),
    whole = await el('.introLinks .whole').boundingBox()
  assert.ok(
    Math.abs(print.y + print.height / 2 - whole.y - whole.height / 2) < 4,
    'Print button must share the existing row',
  )
  assert.ok(
    print.x + print.width <= whole.x + 1 || whole.x + whole.width <= print.x + 1,
    'Header actions overlap',
  )
  const heading = await el('.intro h1').boundingBox()
  assert.ok(print.y + print.height <= heading.y + 1, 'Print button overlaps title')
  assert.ok(await el('html').evaluate((root) => root.scrollWidth <= root.clientWidth + 1))
  await open.click()
  const printPage = el('main[data-page=print]')
  await printPage.waitFor()
  assert.equal(new URL(page.url()).hash, '#/print/lesson')
  assert.equal(await el('dialog[open]').count(), 0)
  assert.ok(!(await printPage.textContent()).includes(note))
  async function checkPreview(group, i) {
    const packet = printSheets(group.entries)
    const preview = await el('.printPreview img').evaluate(async (img) => {
      await img.decode()
      return img.currentSrc
    })
    assert.equal(preview, new URL(packet[i].preview, url).href)
    assert.ok(await printPage.evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
    assert.deepEqual((await el('.printCount').textContent()).match(/\d+/g).map(Number), [
      i + 1,
      packet.length,
    ])
  }

  for (const scope of ['lesson', 'step', 'page', 'daf']) {
    const group = printFor(scope, lesson)
    if (scope !== 'lesson') await btn(scopes[scope]).click()
    assert.equal(await el('.printScopes [aria-pressed=true]').textContent(), scopes[scope])
    await checkPreview(group, 0)
    if (scope === 'lesson') {
      assert.deepEqual(
        group.entries.map((e) => e.id),
        ['4a.11', '4b.1', '4b.2', '4b.3', '4b.4'],
      )
      assert.ok(await prev.isDisabled())
      await el('.printPaper').click()
      await el('.largePaper img').evaluate(async (img) => img.decode())
      await btn('הגדלת עמוד').click()
      assert.ok(await el('.largePaper').evaluate((node) => node.scrollWidth > node.clientWidth))
      await btn('עמוד הבא').click()
      assert.equal(
        await el('.largePaper img').getAttribute('src'),
        printSheets(group.entries)[1].preview,
      )
      await btn('התאמה לרוחב').click()
      assert.equal(await el('.resetScale').textContent(), '100%')
      await btn('עמוד קודם').click()
      await page.keyboard.press('Escape')
      await el('.printLarge').waitFor({ state: 'hidden' })
      await checkPreview(group, 0)
      for (let i = 1; i < group.entries.length; i++) {
        await next.click()
        await checkPreview(group, i)
      }
      assert.ok(await next.isDisabled())
      await prev.click()
      await checkPreview(group, group.entries.length - 2)
    }
    assert.equal(await href.evaluate((a) => a.href), new URL(group.path, url).href)
    const [download] = await Promise.all([page.waitForEvent('download'), href.click()])
    assert.match(download.suggestedFilename(), /^מגילה [^\\/:*?"<>|]+\.pdf$/u)
    assert.equal(download.suggestedFilename(), await href.getAttribute('download'))
    const bytes = readFileSync(await download.path())
    assert.ok(bytes.equals(readFileSync('dist' + group.path)), 'Unexpected file downloaded for ' + scope)
  }
  await btn('חזרה').click()
  await printPage.waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), before)
  assert.equal(page.url(), new URL(passage.path, url).href)
  await page.setViewportSize({ width: 1280, height: 840 })
  await open.click()
  await checkPreview(printFor('lesson', lesson), 0)
  await btn('חזרה').click()
  await printPage.waitFor({ state: 'hidden' })

  // On daf 5 this lesson starts on amud A and continues on B. Scope changes
  // must resolve against the current reading rather than the lesson's first step.
  const five = steps.find((e) => e.id === '5b.2')
  await page.goto(new URL(targetFor('step', five).path, url).href)
  await open.click()
  for (const [scope, count] of [
    ['lesson', 3],
    ['page', 18],
    ['daf', 37],
  ]) {
    const group = printFor(scope, five)
    if (scope !== 'lesson') await btn(scopes[scope]).click()
    assert.equal(group.entries.length, count)
    assert.equal(await href.evaluate((a) => a.href), new URL(group.path, url).href)
    await checkPreview(group, 0)
    if (scope === 'lesson') {
      assert.deepEqual(
        group.entries.map((e) => e.id),
        ['5a.19', '5b.1', '5b.2'],
      )
      await next.click()
      await checkPreview(group, 1)
    } else {
      assert.equal(group.entries[0].id, scope === 'page' ? '5b.1' : '5a.1')
      assert.equal(group.entries.at(-1).id, '5b.18')
    }
  }
  await btn('חזרה').click()
  await printPage.waitFor({ state: 'hidden' })
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), before)
  // The standalone file must not request external assets until a preview is opened.
  const portable = await browser.newPage()
  portable.setDefaultTimeout(8000)
  const initial = printFor('lesson', steps[0])
  const requested = []
  await portable.route('**/*', (route) => {
    const req = route.request()
    if (req.isNavigationRequest() && req.url() === new URL(url).href)
      return route.fulfill({ path: 'dist/megillah.html', contentType: 'text/html; charset=utf-8' })
    requested.push(req.url())
    if (req.url() === origin + initial.previews[0])
      return route.fulfill({ path: 'dist' + initial.previews[0], contentType: 'image/jpeg' })
    return route.abort()
  })
  await portable.goto(url)
  await portable.locator('.continueStudy').click()
  await portable.locator('.printOpen').waitFor()
  assert.deepEqual(requested, [])
  await portable.locator('.printOpen').click()
  await portable.locator('.printOnline').waitFor()
  await portable.locator('.printPreview img').evaluate((img) => img.decode())
  assert.deepEqual(requested, [origin + initial.previews[0]])
  assert.equal(await portable.locator('.printDownload').getAttribute('href'), origin + initial.path)
  assert.deepEqual(errors, [])
  console.log('Verified print controls, cross-page previews, downloads and private progress')
} finally {
  await browser.close()
}
