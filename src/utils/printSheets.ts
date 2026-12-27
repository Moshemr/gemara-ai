import { steps, folios, type Entry } from '../data/megillah/lessons.ts'
import { dafNumber } from '../data/megillah/folio.ts'
import { tosafot, tosafotFor } from '../data/megillah/tosafot.ts'
import { previewPath } from './sharing.ts'

export type TosafotLevel = 'none' | 'recommended' | 'all'
export type TosafotMode = 'summary' | 'full'

export type PrintSheet = {
  kind: 'step' | 'lesson' | 'cover' | 'review' | 'tosafot'
  entry: Entry
  title: string
  preview: string
  source: string
  index: number
  count: number
}

type Layout = Omit<PrintSheet, 'source' | 'index' | 'count'>
const preview = (name: string) => '/pdf/megillah/preview/' + name + '.jpg'
const sourcePages = (source: string, layouts: Layout[]): PrintSheet[] =>
  layouts.map((layout, index) => ({ ...layout, source, index, count: layouts.length }))

// A completed sugya uses a variant of its last sheet. A single-step sugya is
// always complete, so its standard page already contains the summary.
function studyPage(entry: Entry, variant = false): Layout {
  const summary = variant || entry.lesson.steps.length === 1
  return {
    kind: summary ? 'lesson' : 'step',
    entry,
    title: entry.title + (summary ? ' · סיכום הסוגיה' : ''),
    preview: variant ? preview('summary-' + entry.id) : previewPath(entry),
  }
}

const volumes = folios.map((daf) => {
  const title = 'דף ' + dafNumber(Number(daf))
  const entries = steps.filter((e) => e.ref.split('.')[0].slice(0, -1) === daf)
  const variants = entries.filter(
    (e) => e.lesson.steps.length > 1 && e.index === e.lesson.steps.length - 1,
  )
  const pages = sourcePages(
    daf,
    entries.map((e) => studyPage(e)),
  )
  const summaries = sourcePages('summaries-' + daf, [
    ...variants.map((e) => studyPage(e, true)),
    {
      kind: 'review',
      entry: entries[0],
      title: 'סיכום ' + title + ' ושאלות חזרה',
      preview: preview('review-' + daf),
    },
  ])
  return { daf, title, pages, summaries }
})
const covers = sourcePages('covers', [
  ...volumes.map(({ daf, title, pages }): Layout => ({
    kind: 'cover',
    entry: pages[0].entry,
    title: 'שער · מסכת מגילה · ' + title,
    preview: preview('cover-' + daf),
  })),
  { kind: 'cover', entry: steps[0], title: 'שער · מסכת מגילה', preview: preview('cover') },
])

// Both the build and the browser use exactly the same unnumbered masters.
export const studyMasters = [...volumes.flatMap(({ pages, summaries }) => [pages, summaries]), covers]

export function printSheets(
  entries: Entry[],
  level: TosafotLevel = 'none',
  mode: TosafotMode = 'summary',
) {
  const wanted = new Set<string>(entries.map((entry) => entry.id))
  const comments = new Set<string>()
  if (level !== 'none') {
    for (const item of tosafot) {
      if (wanted.has(item.stepId) && (level === 'all' || item.recommended)) comments.add(item.id)
    }
  }
  return assemble(wanted, comments, mode)
}

export function unclearSheets(
  unclear: string[],
  tosafotUnclear: string[],
  includeRelated = false,
): PrintSheet[] {
  const marked = new Set(unclear)
  const comments = new Set(tosafotUnclear)
  const wanted = new Set<string>(steps.filter((e) => marked.has(e.id)).map((e) => e.id))
  if (includeRelated) {
    // Expand only one hop. A parent added for a marked commentary must not
    // cause unmarked sibling commentaries to be selected.
    for (const item of tosafot) {
      if (marked.has(item.stepId)) comments.add(item.id)
      if (comments.has(item.id)) wanted.add(item.stepId)
    }
  }
  return assemble(wanted, comments, 'full')
}

function assemble(wanted: Set<string>, comments: Set<string>, mode: TosafotMode) {
  const complete = volumes.filter(({ pages }) => pages.every(({ entry }) => wanted.has(entry.id)))
  const sheets: PrintSheet[] = []
  if (complete.length) {
    const single =
      complete.length === 1 &&
      complete[0].pages.length === wanted.size &&
      !tosafot.some((item) => comments.has(item.id) && !wanted.has(item.stepId))
    sheets.push(single ? covers[volumes.indexOf(complete[0])] : covers.at(-1)!)
  }
  let found = 0
  for (const volume of volumes) {
    const { pages, summaries } = volume
    for (const page of pages) {
      const { entry } = page
      if (wanted.has(entry.id)) {
        found++
        const variant = summaries.find((s) => s.kind === 'lesson' && s.entry.id === entry.id)
        sheets.push(variant && entry.lesson.steps.every((e) => wanted.has(e.id)) ? variant : page)
      }
      if (!comments.size) continue
      for (const item of tosafotFor(entry.id)) {
        if (!comments.has(item.id)) continue
        sheets.push({
          kind: 'tosafot',
          entry,
          title: 'תוספות · ' + item.title,
          preview: preview('tosafot-' + mode + '-' + item.id),
          source: 'tosafot-' + mode,
          index: tosafot.indexOf(item),
          count: tosafot.length,
        })
      }
    }
    if (complete.includes(volume)) sheets.push(summaries.at(-1)!)
  }
  if (found !== wanted.size) throw new Error('Unknown study step')
  return sheets
}
