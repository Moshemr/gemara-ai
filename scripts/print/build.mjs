import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { chromium } from 'playwright-core'
import { PDFDocument } from 'pdf-lib'
import { brand } from '../../src/brand.ts'
import { allTargets, printFor } from '../../src/utils/sharing.ts'
import { steps } from '../../src/data/megillah/lessons.ts'
import { tosafot } from '../../src/data/megillah/tosafot.ts'
import { printSheets, studyMasters } from '../../src/utils/printSheets.ts'
import { roomStrips } from '../../src/utils/roomPrint.ts'
import { roomSheet, studySheet, styles, tosafotSheet } from './template.mjs'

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
function typeset(keys) {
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
    const main = element.querySelector('main')
    if (element.classList.contains('room-strip') && main.scrollHeight > main.clientHeight)
      throw new Error(element.dataset.id + ': room recap too tall')
    const overflow = [...element.querySelectorAll('main *,header,footer')].find(
      (x) => x.clientWidth > 0 && x.scrollWidth > x.clientWidth + 2,
    )
    if (overflow)
      throw new Error(element.dataset.id + ': overflow in ' + overflow.outerHTML.slice(0, 90))
  }
  if (keys) sheets.forEach((sheet, i) => window.sheets.set(keys[i], sheet))
}
async function arrange(page, sheets, keys) {
  await page.setContent(
    `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><style>${styles}</style></head><body>${sheets.join('')}</body></html>`,
  )
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await page.evaluate(typeset, keys)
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
  // Measure one master at a time. Laying out the whole tractate in a single
  // document made each adjustment reflow over a thousand A4 sheets.
  const layouts = studyMasters.flat()
  await arrange(page, [])
  await page.evaluate(() => {
    window.sheets = new Map()
  })
  for (const master of studyMasters) {
    await page.evaluate(async (html) => {
      document.body.innerHTML = html
      await Promise.all(Array.from(document.images, (image) => image.decode()))
      await document.fonts.ready
    }, master.map(studySheet).join(''))
    await page.evaluate(
      typeset,
      master.map((s) => s.preview),
    )
  }
  async function render(layouts, title, numbered) {
    await page.evaluate(
      ({ title, keys, numbered }) => {
        document.title = title
        document.body.replaceChildren(
          ...keys.map((key, i) => {
            const element = window.sheets.get(key)
            element.querySelector('footer b').textContent = numbered ? 'עמוד ' + (i + 1) : ''
            return element
          }),
        )
      },
      { title, keys: layouts.map((s) => s.preview), numbered },
    )
  }

  for (const master of studyMasters) {
    await render(master, brand + ' · מסכת מגילה', false)
    const sheets = page.locator('.sheet')
    for (const { index, preview } of master) {
      save(preview, await sheets.nth(index).screenshot({ type: 'jpeg', quality: 84 }))
    }
    await print(page, '/pdf/megillah/source/' + master[0].source + '.pdf', master.length)
  }
  const targets = allTargets()
  for (const target of targets) {
    const { entries, path } = printFor(target.scope, target.entry)
    const packet = printSheets(entries)
    await render(packet, brand + ' · ' + target.pageTitle + ' · ' + target.title, true)
    await print(page, path, packet.length)
  }
  await printInserts(page, 'summary')
  await printInserts(page, 'full')
  await arrange(page, [roomSheet(), ...roomStrips.map(roomSheet)])
  await page.evaluate((title) => {
    document.title = title
  }, brand + ' · סיכום המפגש')
  await print(page, '/pdf/megillah/source/room-recap.pdf', 1 + roomStrips.length)
  console.log(
    'Printed ' +
      targets.length +
      ' A4 study PDFs, ' +
      layouts.length +
      ' study previews and two sets of ' +
      tosafot.length +
      ' Tosafot inserts',
  )
} finally {
  await browser.close()
}
