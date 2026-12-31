import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadImage } from '@napi-rs/canvas'
import { PDFDocument, PDFName } from 'pdf-lib'
import { brand, dedication, slogan } from '../src/brand.ts'
import { steps } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { dafPoints, lessonSummaries } from '../src/data/megillah/summaries.ts'
import { studyMasters } from '../src/utils/printSheets.ts'
import { studySheet, tosafotSheet } from '../scripts/print/template.mjs'

const root = 'dist/pdf/megillah/'
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
function checkIdentity(html) {
  assert.ok(html.includes(brand))
  assert.equal(html.split(dedication).length, 2, 'One dedication per page')
  assert.equal(html.split(escape(slogan)).length, 2, 'One slogan per page')
}

assert.equal(steps.length, 867)
for (const page of studyMasters.flat()) {
  const html = studySheet(page)
  checkIdentity(html)
  assert.equal(html.includes('class="recap"'), page.kind === 'lesson')
  if (page.kind === 'lesson') {
    const { question, conclusion, open } = lessonSummaries[page.entry.lesson.steps[0].id]
    for (const text of [question, conclusion, open]) assert.ok(html.includes(escape(text)))
  }
  if (page.kind === 'review') {
    const daf = page.entry.ref.match(/^\d+/)[0]
    const topics = steps.filter((entry) => !entry.index && entry.ref.match(/^\d+/)[0] === daf)
    assert.equal(dafPoints[daf].length, 5)
    assert.equal(html.match(/<li>/g).length, 5 + topics.length)
    for (const point of dafPoints[daf]) assert.ok(html.includes(escape(point)))
    for (const entry of topics) {
      const summary = lessonSummaries[entry.id]
      assert.ok(html.includes(escape(summary.review)))
      assert.ok(!html.includes(escape(summary.answer)))
    }
  }
}
assert.equal(tosafot.length, 164)
for (const mode of ['summary', 'full']) {
  const pdf = await PDFDocument.load(readFileSync(root + 'source/tosafot-' + mode + '.pdf'))
  assert.ok(pdf.getTitle().includes(brand))
  assert.equal(pdf.getPageCount(), tosafot.length)
  for (const [i, item] of tosafot.entries()) {
    const entry = steps.find((s) => s.id === item.stepId)
    const html = tosafotSheet(item, entry, mode)
    checkIdentity(html)
    for (const key of ['summary', 'question', 'answer', 'insight', 'rashi', 'heading']) {
      if (item[key]) assert.ok(html.includes(escape(item[key])), item.id + ' missing ' + key)
    }
    assert.equal(html.includes('אין התייחסות ישירה לרש״י'), !item.rashi)
    assert.equal(html.includes('דיבור המתחיל'), !!item.heading)
    assert.equal(html.includes(escape(item.text)), mode === 'full', item.id)
    const page = pdf.getPage(i)
    const { width, height } = page.getSize()
    assert.ok(Math.abs(width - 595.28) < 2 && Math.abs(height - 841.89) < 2)
    // A unique annotation on the actual PDF page verifies the client's copy index.
    const links = page.node.Annots()
    const urls = Array.from({ length: links.size() }, (_, j) =>
      links.lookup(j).lookup(PDFName.of('A')).lookup(PDFName.of('URI')).decodeText(),
    )
    assert.ok(urls.includes(item.url), 'Wrong source at ' + mode + ' page ' + (i + 1))
    const bytes = readFileSync(root + 'preview/tosafot-' + mode + '-' + item.id + '.jpg')
    assert.equal(bytes.readUInt16BE(), 0xffd8)
    const image = await loadImage(bytes)
    assert.ok(image.width > 0 && Math.abs(image.height / image.width - Math.SQRT2) < 0.02)
  }
}
console.log('Checked dedication, Tosafot content and A4 source order, attribution links and previews')
