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

export const initialLayout = { source: [0], notes: [0], aside: false }

export function canDock(stage: HTMLElement) {
  return stage.clientWidth >= 875 && stage.clientHeight >= 432
}

// Both panels have a fixed content box. Measure the same markup with the same
// fonts in a non-interactive copy so a prior page never constrains reflow.
function paginate(body: HTMLElement) {
  const capacity = body.getBoundingClientRect().height - 1
  const pieces: (Unit & { start: number })[] = []
  for (const block of body.querySelectorAll<HTMLElement>('.focusProbe > [data-start]')) {
    const start = Number(block.dataset.start)
    const height = () => block.getBoundingClientRect().height
    const whole = height()
    const join = block.dataset.join === 'true'
    const continuation = block.dataset.continue === 'true'
    if (whole <= capacity) {
      pieces.push({ start, height: whole, join, continuation })
      continue
    }
    // Source runs are premarked phrases. Only a statement that cannot
    // occupy even a whole page on its own can split at one of them.
    const runs = [...block.querySelectorAll<HTMLElement>('[data-run]')]
    if (!runs.length) {
      pieces.push({ start, height: whole })
      continue
    }
    function measure(from: number, to: number) {
      runs.forEach((node, i) => {
        node.hidden = i < from || i >= to
      })
      return height()
    }
    let from = 0
    while (from < runs.length) {
      // A long speaker name can wrap only after the continuation prefix
      // is added. Measure that heading on the same fragment as the text.
      block.toggleAttribute('data-resuming', from > 0)
      let lo = from + 1,
        hi = runs.length
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2)
        if (measure(from, mid) <= capacity) lo = mid
        else hi = mid - 1
      }
      pieces.push({
        start: start + from,
        height: measure(from, lo),
        continuation: continuation || from > 0,
        join: join && lo === runs.length,
      })
      from = lo
    }
    block.removeAttribute('data-resuming')
    for (const run of runs) run.hidden = false
  }
  return pageStarts(pieces, capacity).map((i) => pieces[i]?.start ?? 0)
}

export function measureReader(stage: HTMLElement, withArt: boolean) {
  const aside = withArt && canDock(stage)
  stage.dataset.aside = String(aside)
  stage.dataset.measure = 'true'
  try {
    return {
      aside,
      source: paginate(stage.querySelector<HTMLElement>('.focusPaper .focusBody')!),
      notes: paginate(stage.querySelector<HTMLElement>('.focusGloss .focusBody')!),
    }
  } finally {
    delete stage.dataset.measure
  }
}
