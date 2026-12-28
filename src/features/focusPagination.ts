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
  aside: boolean
  split: boolean
}

export const initialLayout: Layout = {
  source: [0],
  notes: [0],
  separate: false,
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
  delete stage.dataset.recall
  try {
    const layout = arrange(stage, withArt, commentary)
    // Show the source beside the review question only if the two fit
    // together, without adding a page or changing either type size.
    if (layout.source.length === 1 && stage.querySelector('.focusRecall')) {
      stage.dataset.recall = 'true'
      if (height(stage.querySelector<HTMLElement>('.focusSheet')!) > stage.clientHeight - 2)
        delete stage.dataset.recall
    }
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

export function canDock(stage: HTMLElement) {
  return stage.clientWidth >= 875 && stage.clientHeight >= 432
}

function arrange(stage: HTMLElement, withArt: boolean, commentary: boolean): Layout {
  const sheet = stage.querySelector<HTMLElement>('.focusSheet')!
  const paper = sheet.querySelector<HTMLElement>('.focusPaper')!
  const gloss = sheet.querySelector<HTMLElement>('.focusGloss')
  const available = stage.clientHeight - 2
  // Geometry depends only on the viewport and the learner's illustration
  // preference. Long passages can change page boundaries but never the type.
  const aside = withArt && canDock(stage)
  const split = !!gloss && stage.clientWidth >= 540 && stage.clientHeight < 410
  stage.dataset.aside = String(aside)
  stage.dataset.split = String(split)
  const src = units(paper)
  const a = stats(src)
  const right = available - height(paper) + a.total
  if (!gloss) return { ...initialLayout, source: pageStarts(src, right) }
  const notes = units(gloss)
  const b = stats(notes)
  const left = available - height(gloss) + b.total
  const layout = { aside, split, separate: false }
  if (split && right >= a.max && left >= b.max)
    return { ...layout, source: pageStarts(src, right), notes: pageStarts(notes, left) }

  const room = available - height(sheet) + a.total + b.total
  if (!split && room >= a.max + b.max) {
    // Prefer a whole source above a paged commentary. For the main explanation,
    // keep both readable by reserving space for the largest single sentence.
    const desired = commentary ? Math.max(b.max, Math.min(148, b.total)) : b.total
    const budget =
      room >= a.total + desired
        ? a.total
        : Math.min(room - b.max, Math.max(a.max, room * 0.6, room - b.total))
    const source = pageStarts(src, budget)
    const largest = Math.max(...source.map((start, i) => stats(src.slice(start, source[i + 1])).total))
    return { ...layout, source, notes: pageStarts(notes, room - largest) }
  }

  // On short screens each side gets the entire width and height. Re-measure
  // after changing columns to keep the original, reviewed turns intact.
  stage.dataset.split = 'false'
  const all = split ? units(paper) : src
  const extra = split ? units(gloss) : notes
  return {
    aside,
    split: false,
    separate: true,
    source: pageStarts(all, available - height(paper) + stats(all).total),
    notes: pageStarts(extra, available - height(gloss) + stats(extra).total),
  }
}
