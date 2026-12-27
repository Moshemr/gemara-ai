import { PDFDocument, StandardFonts, rgb, type PDFPage } from 'pdf-lib'
import { brand } from '../brand.ts'
import type { PrintSheet } from './printSheets.ts'
import { roomStrips, type Topic } from './roomPrint.ts'

async function loadMaster(key: string, count: number, signal: AbortSignal) {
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
  if (source.getPageCount() !== count) throw new Error('Unexpected source page count')
  return source
}

// The static master contains a branded A4 frame and one independent strip for
// each full or partial lesson. No unstudied text is hidden behind the strips.
async function addRecap(output: PDFDocument, topics: Topic[], signal: AbortSignal) {
  const master = await loadMaster('room-recap', roomStrips.length + 1, signal)
  const { width, height } = master.getPage(0).getSize()
  const strips = topics.map((topic) => {
    const index = roomStrips.findIndex((s) => s.lesson === topic.lesson && s.complete === topic.complete)
    if (index < 0) throw new Error('Unknown study topic')
    return { index, height: roomStrips[index].height }
  })
  const blocks = await output.embedPages(
    strips.map((strip) => master.getPage(strip.index + 1)),
    strips.map((strip) => ({ left: 0, right: width, top: height, bottom: height - strip.height })),
  )
  const pages: number[][] = []
  const start = height - 126
  const end = 97
  const gap = 13
  let remaining = 0
  for (const [index, block] of blocks.entries()) {
    if (block.height > remaining) {
      pages.push([])
      remaining = start - end
    }
    pages.at(-1)!.push(index)
    remaining -= block.height + gap
  }
  const frames = await output.copyPages(
    master,
    pages.map(() => 0),
  )
  for (const [i, indexes] of pages.entries()) {
    const page = output.addPage(frames[i])
    let y = start
    for (const index of indexes) {
      y -= blocks[index].height
      page.drawPage(blocks[index], { x: 0, y })
      y -= gap
    }
    // The remaining space is for handwritten notes, never personal notebook data.
    for (y -= 22; y >= end; y -= 28) {
      page.drawLine({
        start: { x: 43, y },
        end: { x: width - 43, y },
        thickness: 0.5,
        color: rgb(0.84, 0.86, 0.88),
      })
    }
  }
}

export async function composePdf(
  sheets: PrintSheet[],
  signal: AbortSignal,
  topics: Topic[] = [],
): Promise<Blob> {
  signal.throwIfAborted()
  if (!sheets.length && !topics.length) throw new Error('No pages selected')
  const groups = new Map<string, PrintSheet[]>()
  for (const sheet of sheets) {
    const group = groups.get(sheet.source) ?? []
    group.push(sheet)
    groups.set(sheet.source, group)
  }
  const copied = new Map<PrintSheet, PDFPage>()

  const output = await PDFDocument.create()
  output.setTitle(brand + ' · מסכת מגילה' + (topics.length ? ' · סיכום המפגש' : ''))
  output.setLanguage('he')
  if (topics.length) await addRecap(output, topics, signal)
  const font = await output.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(19 / 255, 45 / 255, 70 / 255)
  for (const [key, group] of groups) {
    const source = await loadMaster(key, group[0].count, signal)
    // Copy once per master to share vector fonts, then interleave according to the preview.
    const pages = await output.copyPages(
      source,
      group.map((sheet) => sheet.index),
    )
    group.forEach((sheet, i) => copied.set(sheet, pages[i]))
  }
  for (const sheet of sheets) output.addPage(copied.get(sheet)!)
  for (const [index, page] of output.getPages().entries()) {
    page.drawText(index + 1 + ' / ' + output.getPageCount(), {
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
