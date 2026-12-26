import { PDFDocument, StandardFonts, rgb, type PDFPage } from 'pdf-lib'
import { brand } from '../brand.ts'
import type { PrintSheet } from './printSheets.ts'

export async function composePdf(sheets: PrintSheet[], signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted()
  if (!sheets.length) throw new Error('No pages selected')
  const groups = new Map<string, PrintSheet[]>()
  for (const sheet of sheets) {
    const group = groups.get(sheet.source) ?? []
    group.push(sheet)
    groups.set(sheet.source, group)
  }
  const copied = new Map<PrintSheet, PDFPage>()

  const output = await PDFDocument.create()
  output.setTitle(brand + ' · מסכת מגילה')
  output.setLanguage('he')
  const font = await output.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(19 / 255, 45 / 255, 70 / 255)
  for (const [key, group] of groups) {
    signal.throwIfAborted()
    const response = await fetch('/pdf/megillah/source/' + key + '.pdf', {
      signal,
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok) throw new Error('Could not load source PDF')
    const source = await PDFDocument.load(await response.arrayBuffer())
    signal.throwIfAborted()
    if (source.getPageCount() !== group[0].count) throw new Error('Unexpected source page count')

    // Copy once per master to share vector fonts, then interleave according to the preview.
    const pages = await output.copyPages(
      source,
      group.map((sheet) => sheet.index),
    )
    group.forEach((sheet, i) => copied.set(sheet, pages[i]))
  }
  for (const sheet of sheets) {
    const page = copied.get(sheet)!
    output.addPage(page)
    page.drawText(output.getPageCount() + ' / ' + sheets.length, {
      x: 42.52,
      y: 46,
      font,
      size: 10.8,
      color: ink,
    })
  }
  signal.throwIfAborted()
  const bytes = await output.save()
  signal.throwIfAborted()
  return new Blob([bytes.slice()], { type: 'application/pdf' })
}
