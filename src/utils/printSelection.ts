import type { Entry } from '../data/megillah/lessons.ts'

export type Group = { key: string; title: string; ids: string[] }
type DafGroup = Group & { sides: Group[] }

// A daf is numbered independently of the A4 pages created for the teaching steps.
function dafNumber(number: number) {
  const hundreds = Math.floor(number / 100)
  const rest = number % 100
  const prefix = 'ת'.repeat(Math.floor(hundreds / 4)) + ['', 'ק', 'ר', 'ש'][hundreds % 4]
  const letters =
    prefix +
    (rest === 15
      ? 'טו'
      : rest === 16
        ? 'טז'
        : 'יכלמנסעפצ'.charAt(Math.floor(rest / 10) - 1) + 'אבגדהוזחט'.charAt((rest % 10) - 1))
  return letters.length === 1 ? letters + '׳' : letters.slice(0, -1) + '״' + letters.slice(-1)
}

export function printGroups(entries: Entry[]): { topics: Group[]; dafs: DafGroup[] } {
  const topics = new Map<number, Group>()
  const dafs = new Map<string, DafGroup>()
  for (const entry of entries) {
    // Unit identifies the same sugya even if the source crosses an amud or a daf.
    const topic = topics.get(entry.unit) ?? {
      key: 'topic:' + entry.unit,
      title: entry.lesson.title,
      ids: [],
    }
    topic.ids.push(entry.id)
    topics.set(entry.unit, topic)

    const ref = /^(\d+)([ab])\./.exec(entry.ref)
    if (!ref) throw new Error('Invalid daf reference: ' + entry.ref)
    const [, number, letter] = ref
    let daf = dafs.get(number)
    if (!daf) {
      daf = { key: 'daf:' + number, title: 'דף ' + dafNumber(Number(number)), ids: [], sides: [] }
      dafs.set(number, daf)
    }
    daf.ids.push(entry.id)
    const key = 'side:' + number + letter
    let side = daf.sides.find((s) => s.key === key)
    if (!side) {
      side = { key, title: letter === 'a' ? 'עמוד א׳' : 'עמוד ב׳', ids: [] }
      daf.sides.push(side)
    }
    side.ids.push(entry.id)
  }
  return { topics: [...topics.values()], dafs: [...dafs.values()] }
}

const sortedPages = (pages: Iterable<number>) => [...new Set(pages)].sort((a, b) => a - b)

export function parsePages(text: string, total: number): number[] | null {
  // Copying ranges from RTL text commonly inserts direction marks around the digits.
  const input = text.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim()
  if (!input) return []
  if (!Number.isSafeInteger(total) || total < 1) return null
  const pages = new Set<number>()
  for (const item of input.split(/[,،]/)) {
    const range = /^(\d+)(?:\s*[-־‐‑‒–—―−]\s*(\d+))?$/.exec(item.trim())
    if (!range) return null
    const start = Number(range[1]),
      end = Number(range[2] ?? range[1])
    if (start < 1 || end < start || end > total) return null
    for (let page = start; page <= end; page++) pages.add(page)
  }
  return sortedPages(pages)
}

export function formatPages(numbers: number[]): string {
  const pages = sortedPages(numbers)
  const ranges: string[] = []
  for (let i = 0; i < pages.length; i++) {
    const first = pages[i]
    while (pages[i + 1] === pages[i] + 1) i++
    ranges.push(first === pages[i] ? String(first) : first + '-' + pages[i])
  }
  return ranges.join(',')
}

export function togglePrintGroup(selected: Set<string>, ids: string[]): Set<string> {
  const next = new Set(selected)
  const all = ids.every((id) => selected.has(id))
  for (const id of ids) {
    if (all) next.delete(id)
    else next.add(id)
  }
  return next
}
