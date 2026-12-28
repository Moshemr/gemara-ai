import { type ReactNode } from 'react'

// A position is the original phrase/word offset, independent of the current
// page count. A selected passage can thus survive a resize and a return visit.
export function indexBlocks<T>(blocks: T[], split: (block: T) => string[]) {
  let start = 0
  return blocks.map((block) => {
    const runs = split(block)
    const item = { block, runs, start }
    start += Math.max(runs.length, 1)
    return item
  })
}

type Block<T> = { block: T; start: number; runs: string[] }
export function FocusFlow<T>({
  blocks,
  pages,
  page,
  children,
}: {
  blocks: Block<T>[]
  pages: number[]
  page: number
  children: (
    block: T,
    start: number,
    continuation: boolean,
    content: (render?: (text: string) => ReactNode) => ReactNode,
    probe: boolean,
  ) => ReactNode
}) {
  function render({ block, start, runs }: Block<T>, probe: boolean) {
    const first = probe ? 0 : Math.max(0, pages[page] - start)
    const end = probe ? runs.length : Math.min(runs.length, (pages[page + 1] ?? Infinity) - start)
    if (!probe && (first >= runs.length || end <= 0)) return null
    const content = (format: (s: string) => ReactNode = (s) => s) =>
      probe
        ? runs.map((text, i) => (
            <span key={i} data-run="">
              {i > 0 ? ' ' : ''}
              {format(text)}
            </span>
          ))
        : format(runs.slice(first, end).join(' '))
    return children(block, start + first, first > 0, content, probe)
  }
  return (
    <div className="focusBody">
      {blocks.map((block) => render(block, false))}
      <div className="focusProbe" aria-hidden="true" inert>
        {blocks.map((block) => render(block, true))}
      </div>
    </div>
  )
}
