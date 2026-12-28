import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Image, X } from 'lucide-react'
import type { Entry } from '../data/megillah/lessons.ts'
import { lessonSummaries } from '../data/megillah/summaries.ts'
import { pageStarts } from './focusPagination.ts'
import { Visuals } from './Visuals.tsx'

export function Art({
  entry,
  turn,
  close,
  full,
}: {
  entry: Entry
  turn: number
  close: () => void
  full: boolean
}) {
  const hasVisual = !!entry.lesson.visual && !!entry.text.trim()
  const frame = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLElement>(null)
  const [part, setPart] = useState(0)
  const [count, setCount] = useState(1)
  useLayoutEffect(() => {
    const slot = frame.current!
    const panel = card.current!
    const scene = panel.querySelector<HTMLElement>('.focusScene')!
    function fit() {
      const available = slot.getBoundingClientRect().height - 2
      if (available <= 0) return
      panel.dataset.fitting = ''
      scene.querySelectorAll('[data-offpage]').forEach((el) => el.removeAttribute('data-offpage'))
      // Measure at the smallest useful illustration height. The final flex
      // layout gives all remaining space to the artwork or interactive chart.
      const photo = scene.querySelector<HTMLElement>('.picture, .dafArt')
      const natural = panel.getBoundingClientRect().height
      if (natural <= available) {
        const table = scene.querySelector('details[open] table')
        if (table) {
          const height = table.getBoundingClientRect().height + available - natural
          panel.style.setProperty('--art-table-height', height + 'px')
        }
        delete panel.dataset.fitting
        setCount(1)
        setPart(0)
        return
      }
      // On short screens a calendar or long captions can need another
      // panel. Keep each interactive control or table intact and mounted.
      const pieces = Array.from(
        scene.querySelectorAll<HTMLElement>(
          '.picture, :is(.visualStory, .fiveScene, .wallDetails, .nightDay, .dates, .focusContext) > *',
        ),
      ).filter((node) => node.offsetHeight)
      const heights = pieces.map((node) => {
        const style = getComputedStyle(node)
        return {
          join: node.nextElementSibling?.classList.contains('visualPlayback'),
          height:
            node.getBoundingClientRect().height +
            parseFloat(style.marginTop) +
            parseFloat(style.marginBottom),
        }
      })
      const capacity = available - natural + heights.reduce((h, child) => h + child.height, 0)
      panel.style.removeProperty('--art-table-height')
      const starts = pageStarts(heights, capacity)
      const current = Math.min(part, starts.length - 1)
      pieces.forEach((node, i) => {
        if (i < starts[current] || i >= (starts[current + 1] ?? Infinity)) node.dataset.offpage = ''
      })
      // Keep the illustrated context on later pages too. In particular a
      // comparison should still show the selected dates whenever they fit.
      function restore(node: HTMLElement | null) {
        if (!node?.hasAttribute('data-offpage')) return
        delete node.dataset.offpage
        if (panel.getBoundingClientRect().height > available) node.dataset.offpage = ''
      }
      if (current) {
        restore(photo)
        for (const selector of [
          '.calendarGrid, .visualOrder, .timeline, .visualFrames, .fiveChoices, .nightDay table',
          '.dates .options',
          '.visualBlocked',
          '.dates h3',
        ]) {
          const item = scene.querySelector<HTMLElement>(selector)
          if (item && pieces.indexOf(item) < starts[current]) restore(item)
        }
      }
      delete panel.dataset.fitting
      setCount(starts.length)
      setPart(current)
    }
    const resize = new ResizeObserver(fit)
    resize.observe(slot)
    const changes = new MutationObserver(fit)
    changes.observe(scene, {
      subtree: true,
      childList: true,
      characterData: true,
      attributeFilter: ['open'],
    })
    document.fonts.addEventListener('loadingdone', fit)
    fit()
    return () => {
      resize.disconnect()
      changes.disconnect()
      document.fonts.removeEventListener('loadingdone', fit)
    }
  }, [part, full, turn, entry])
  useLayoutEffect(() => {
    if (full)
      card.current?.querySelector<HTMLButtonElement>('.focusFold')?.focus({ preventScroll: true })
  }, [full])
  return (
    <div className="focusArtFrame" ref={frame} data-full={full}>
      <aside className="focusArt" ref={card} data-full={full} aria-label="המחשה">
        <div className="focusArtHead">
          <Image aria-hidden="true" />
          {hasVisual ? 'המחשה' : 'מהלך הסוגיה'}
          {count > 1 && (
            <div className="focusArtParts">
              <button disabled={!part} aria-label="לחלק הקודם בהמחשה" onClick={() => setPart(part - 1)}>
                <ChevronRight />
              </button>
              <span role="status">
                חלק {part + 1} מתוך {count}
              </span>
              <button
                disabled={part + 1 === count}
                aria-label="לחלק הבא בהמחשה"
                onClick={() => setPart(part + 1)}
              >
                <ChevronLeft />
              </button>
            </div>
          )}
          <button className="focusFold" onClick={close} aria-label="סגירת ההמחשה">
            <X aria-hidden="true" />
          </button>
        </div>
        <div className="focusScene">
          {hasVisual ? (
            <Visuals compact={false} entry={entry} turnIndex={turn} />
          ) : (
            <Context entry={entry} />
          )}
        </div>
      </aside>
    </div>
  )
}

function Context({ entry }: { entry: Entry }) {
  const summary = lessonSummaries[entry.lesson.steps[0].id]
  return (
    <div className="focusContext">
      <p>
        <strong>השאלה</strong> {summary.question}
      </p>
      <p>
        <strong>המסקנה</strong> {summary.conclusion}
      </p>
      <p>
        <strong>מצב הדיון</strong> {summary.open}
      </p>
    </div>
  )
}
