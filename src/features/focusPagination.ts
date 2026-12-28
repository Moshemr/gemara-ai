// Positions refer to original reading units, never to pixels or the ordinal
// of a page. The same word is still visible after rotating the device.
export type Unit = { height: number; join?: boolean; continuation?: boolean }

export function pageStarts(units: Unit[], capacity: number): number[] {
  const starts = [0]
  let used = 0
  for (let i = 0; i < units.length; i++) {
    let whole = units[i].height
    // Keep linked turns and complete speeches together when possible.
    for (let j = i + 1; j < units.length && (units[j - 1].join || units[j].continuation); j++)
      whole += units[j].height
    if (used && used + (whole <= capacity ? whole : units[i].height) > capacity) {
      starts.push(i)
      used = 0
    }
    used += units[i].height
  }
  return starts
}

export function pageOf(starts: number[], anchor: number) {
  return Math.max(0, starts.filter((n) => n <= anchor).length - 1)
}

export type Layout = {
  source: number[]
  notes: number[]
  separate: boolean
  compact: number
  aside: boolean
  split: boolean
}

export const initialLayout: Layout = {
  source: [0],
  notes: [0],
  separate: false,
  compact: 0,
  aside: false,
  split: false,
}

function height(node: HTMLElement) {
  return node.getBoundingClientRect().height
}
function units(node: HTMLElement): Unit[] {
  return Array.from(node.querySelectorAll<HTMLElement>('[data-piece]'), (child) => ({
    height: height(child),
    join: child.dataset.join === 'true',
    continuation: child.dataset.continue === 'true',
  }))
}
function stats(parts: Unit[]) {
  return {
    max: Math.max(0, ...parts.map((u) => u.height)),
    total: parts.reduce((n, u) => n + u.height, 0),
  }
}

// Measure the live typefaces, nikud, dictionary buttons and actual wrapping.
// The temporary measurement state is removed synchronously before paint.
export function measureReader(stage: HTMLElement, withArt: boolean, commentary: boolean): Layout {
  stage.dataset.measure = 'true'
  try {
    const layout = arrange(stage, withArt, commentary)
    // Reserve the tallest commentary page so the source stays put when
    // paging through a long commentary beneath it.
    const gloss = stage.querySelector<HTMLElement>('.focusGloss')
    if (gloss && !layout.separate && layout.notes.length > 1) {
      const lines = units(gloss)
      const space = Math.max(
        ...layout.notes.map((start, i) => stats(lines.slice(start, layout.notes[i + 1])).total),
      )
      stage.style.setProperty('--note-space', space + 'px')
    } else stage.style.removeProperty('--note-space')
    return layout
  } finally {
    delete stage.dataset.measure
  }
}

function arrange(stage: HTMLElement, withArt: boolean, commentary: boolean): Layout {
  const sheet = stage.querySelector<HTMLElement>('.focusSheet')!
  const paper = sheet.querySelector<HTMLElement>('.focusPaper')!
  const gloss = sheet.querySelector<HTMLElement>('.focusGloss')
  const available = stage.clientHeight - 2
  const landscape = stage.clientWidth >= 540 && stage.clientHeight < 410
  for (const compact of [0, 1, 2, 3, 4]) {
    const aside = withArt && compact === 0 && stage.clientWidth >= 875 && available >= 432
    if (!aside && compact === 0) continue
    const split = landscape && !!gloss
    stage.dataset.compact = String(compact)
    stage.dataset.aside = String(aside)
    stage.dataset.split = String(split)
    const src = units(paper),
      notes = gloss ? units(gloss) : []
    const a = stats(src),
      b = stats(notes)
    const total = height(sheet)
    const room = available - total + a.total + b.total
    const left = gloss ? available - height(gloss) + b.total : 0
    const right = available - height(paper) + a.total
    const layout = { compact, aside, split, separate: false }
    // Keep original font sizing for optional, long commentary. Avoid
    // collapsing the illustration just to show every commentary page.
    const desired = commentary ? Math.max(b.max, Math.min(148, b.total)) : b.total
    if (split ? right >= a.total && left >= desired : room >= a.total + desired)
      return { ...layout, source: [0], notes: pageStarts(notes, split ? left : room - a.total) }
    if (compact < 3) continue
    if (split && right >= a.max && left >= b.max)
      return { ...layout, source: pageStarts(src, right), notes: pageStarts(notes, left) }
    if (!split && room >= a.max + b.max) {
      const sourceRoom = Math.min(room - b.max, Math.max(a.max, room * 0.6, room - b.total))
      const source = pageStarts(src, sourceRoom)
      const largest = Math.max(...source.map((start, i) => stats(src.slice(start, source[i + 1])).total))
      return { ...layout, source, notes: pageStarts(notes, room - largest) }
    }
    // Very short windows or text zoom: give source and commentary their
    // own screens before asking for an exception within a marked speech.
    if (compact === 4) {
      stage.dataset.split = 'false'
      const all = units(paper),
        extra = gloss ? units(gloss) : []
      return {
        ...layout,
        split: false,
        separate: !!gloss,
        source: pageStarts(all, available - height(paper) + stats(all).total),
        notes: pageStarts(extra, gloss ? available - height(gloss) + stats(extra).total : 0),
      }
    }
  }
  return initialLayout
}
