import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { Entry } from '../data/megillah/lessons.ts'

export async function composePdf(selected: Entry[], all: Entry[], signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted()
  const wanted = new Set(selected.map((e) => e.id))
  const total = wanted.size
  if (!total) throw new Error('No pages selected')

  // Page indices are local to each daf. Count every step, including both parts
  // of a split source, but only copy requested IDs once in tractate order.
  const groups = new Map<string, { count: number; indices: number[] }>()
  for (const entry of all) {
    const daf = /^(\d+)[ab]\./.exec(entry.ref)?.[1]
    if (!daf) throw new Error('Invalid daf')
    const group = groups.get(daf) ?? { count: 0, indices: [] }
    if (wanted.delete(entry.id)) group.indices.push(group.count)
    group.count++
    groups.set(daf, group)
  }
  if (wanted.size) throw new Error('Unknown study step')

  const output = await PDFDocument.create()
  output.setTitle('גמרא חיה · מסכת מגילה')
  output.setLanguage('he')
  const font = await output.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(19 / 255, 45 / 255, 70 / 255)
  for (const [daf, { count, indices }] of groups) {
    if (!indices.length) continue
    signal.throwIfAborted()
    const response = await fetch('/pdf/megillah/source/' + daf + '.pdf', {
      signal,
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok) throw new Error('Could not load source PDF')
    const source = await PDFDocument.load(await response.arrayBuffer())
    signal.throwIfAborted()
    if (source.getPageCount() !== count) throw new Error('Unexpected source page count')

    // Copy the original page objects together to retain their links, vector text
    // and shared fonts. Match the 15 mm left margin and footer in print.css.
    const pages = await output.copyPages(source, indices)
    for (const page of pages) {
      output.addPage(page)
      page.drawText(output.getPageCount() + ' / ' + total, {
        x: 42.52,
        y: 46,
        font,
        size: 10.8,
        color: ink,
      })
    }
  }
  signal.throwIfAborted()
  const bytes = await output.save()
  signal.throwIfAborted()
  return new Blob([bytes.slice()], { type: 'application/pdf' })
}
