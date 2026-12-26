import { steps, type Entry } from '../data/megillah/lessons.ts'
import { tosafot, tosafotFor } from '../data/megillah/tosafot.ts'
import { previewPath } from './sharing.ts'

export type TosafotLevel = 'none' | 'recommended' | 'all'
export type TosafotMode = 'summary' | 'full'

export type PrintSheet = {
  entry: Entry
  title: string
  preview: string
  source: string
  index: number
  count: number
}

// The unnumbered masters contain one page per step in the daf or per Tosafot in the collection.
const byDaf = new Map<string, Entry[]>()
for (const entry of steps) {
  const daf = entry.ref.split('.')[0].slice(0, -1)
  const group = byDaf.get(daf) ?? []
  group.push(entry)
  byDaf.set(daf, group)
}

export function printSheets(entries: Entry[], level: TosafotLevel, mode: TosafotMode) {
  const wanted = new Set(entries.map((entry) => entry.id))
  const sheets: PrintSheet[] = []
  for (const [source, group] of byDaf) {
    for (const [index, entry] of group.entries()) {
      if (!wanted.delete(entry.id)) continue
      sheets.push({
        entry,
        title: entry.title,
        preview: previewPath(entry),
        source,
        index,
        count: group.length,
      })
      if (level === 'none') continue
      for (const item of tosafotFor(entry.id)) {
        if (level === 'recommended' && !item.recommended) continue
        sheets.push({
          entry,
          title: 'תוספות · ' + item.title,
          preview: '/pdf/megillah/preview/tosafot-' + mode + '-' + item.id + '.jpg',
          source: 'tosafot-' + mode,
          index: tosafot.indexOf(item),
          count: tosafot.length,
        })
      }
    }
  }
  if (wanted.size) throw new Error('Unknown study step')
  return sheets
}
