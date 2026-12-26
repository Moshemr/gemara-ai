import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { chromium } from 'playwright-core'
import { PDFDocument } from 'pdf-lib'
import { brand } from '../../src/brand.ts'
import { allTargets, printFor } from '../../src/utils/sharing.ts'
import { steps } from '../../src/data/megillah/lessons.ts'
import { tosafot } from '../../src/data/megillah/tosafot.ts'
import { sheet, styles, tosafotSheet } from './template.mjs'

function save(path, buffer) {
  const file = 'dist' + path
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, buffer)
}
async function print(page, path, count) {
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true })
  if ((await PDFDocument.load(pdf)).getPageCount() !== count)
    throw new Error('Unexpected pagination: ' + path)
  save(path, pdf)
}
async function launch() {
  if (process.env.CHROMIUM_PATH) return chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const executablePath = ['/usr/bin/chromium', '/usr/bin/google-chrome', chromium.executablePath()].find(
    (p) => existsSync(p),
  )
  if (executablePath) return chromium.launch({ executablePath })
  // Workers Builds has no system Chrome.
  const { default: serverless } = await import('@sparticuz/chromium')
  return chromium.launch({ executablePath: await serverless.executablePath(), args: serverless.args })
}

// Use the same layout for individual and combined downloads. Keep every
// study step or commentary together on one sheet, with room for credits.
function typeset() {
  const sheets = [...document.querySelectorAll('.sheet')]
  for (const element of sheets) {
    const bounds = (sel) => element.querySelector(sel).getBoundingClientRect()
    const free = () => bounds('footer').top - bounds('main').bottom
    if (free() > 110) element.classList.add('roomy')
    if (free() < 16) element.classList.remove('roomy')
    for (const mode of ['tight', 'compact']) {
      if (free() >= 16) break
      element.classList.add(mode)
    }
    if (free() < 12) throw new Error(element.dataset.id + ': footer gap ' + free())
    const overflow = [...element.querySelectorAll('main *,header,footer')].find(
      (x) => x.clientWidth > 0 && x.scrollWidth > x.clientWidth + 2,
    )
    if (overflow)
      throw new Error(element.dataset.id + ': overflow in ' + overflow.outerHTML.slice(0, 90))
  }
  window.sheets = new Map(sheets.map((s) => [s.dataset.id, s]))
}
async function arrange(page, sheets) {
  await page.setContent(
    `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>${styles}</style></head><body>${sheets.join('')}</body></html>`,
  )
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await page.evaluate(typeset)
}

// The client copies insert pages by their index in the canonical Tosafot array.
// Keep them unnumbered, as with the daf masters used for custom collections.
async function printInserts(page, mode) {
  const entries = new Map(steps.map((e) => [e.id, e]))
  await arrange(
    page,
    tosafot.map((item) => tosafotSheet(item, entries.get(item.stepId), mode)),
  )
  const title = brand + ' · תוספות על מסכת מגילה · ' + (mode === 'full' ? 'מקור וביאור' : 'ביאור')
  await page.evaluate((title) => {
    document.title = title
  }, title)
  const sheets = page.locator('.sheet')
  for (const [index, item] of tosafot.entries()) {
    const preview = await sheets.nth(index).screenshot({ type: 'jpeg', quality: 84 })
    save('/pdf/megillah/preview/tosafot-' + mode + '-' + item.id + '.jpg', preview)
  }
  await print(page, '/pdf/megillah/source/tosafot-' + mode + '.pdf', tosafot.length)
}

const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 794, height: 1123 }, deviceScaleFactor: 1.35 })
  await page.emulateMedia({ media: 'print' })
  await arrange(page, steps.map(sheet))
  const targets = allTargets()
  for (const target of targets) {
    const { entries, previews, path } = printFor(target.scope, target.entry)
    const preview = target.scope === 'step'
    await page.evaluate(
      ({ title, ids, preview }) => {
        document.title = title
        document.body.replaceChildren(
          ...ids.map((id, i) => {
            const element = window.sheets.get(id)
            element.querySelector('footer b').textContent = preview ? '' : 'עמוד ' + (i + 1)
            return element
          }),
        )
      },
      {
        title: brand + ' · ' + target.pageTitle + ' · ' + target.title,
        ids: entries.map((e) => e.id),
        preview,
      },
    )
    if (preview) {
      save(previews[0], await page.screenshot({ type: 'jpeg', quality: 84 }))
      await page.locator('footer b').evaluate((el) => {
        el.textContent = 'עמוד 1'
      })
    }
    await print(page, path, entries.length)
    // Custom collections copy these pages and add their own consecutive numbers.
    if (target.scope === 'daf') {
      await page.locator('footer b').evaluateAll((labels) => {
        for (const label of labels) label.textContent = ''
      })
      await print(page, path.replace('/daf/', '/source/'), entries.length)
    }
  }
  await printInserts(page, 'summary')
  await printInserts(page, 'full')
  console.log(
    'Printed ' +
      targets.length +
      ' A4 study PDFs, ' +
      steps.length +
      ' study previews and two sets of ' +
      tosafot.length +
      ' Tosafot inserts',
  )
} finally {
  await browser.close()
}
