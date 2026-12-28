import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Image, X } from 'lucide-react'
import type { Entry } from '../data/megillah/lessons.ts'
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
  const frame = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLElement>(null)
  const [part, setPart] = useState(0)
  const [count, setCount] = useState(1)
  useLayoutEffect(() => {
    const slot = frame.current!
    const panel = card.current!
    const scene = panel.querySelector<HTMLElement>('.focusScene')!
    function fit() {
      const available = slot.clientHeight - 2
      if (available <= 0) return
      scene.querySelectorAll('[data-offpage]').forEach((el) => el.removeAttribute('data-offpage'))
      // Keep the diagram and playback at their normal sizes. Only the photo
      // uses the space left over after measuring the controls and caption.
      const photo = scene.querySelector<HTMLElement>('.picture:has(.art), .dafArt')
      if (photo) {
        const remaining = available - panel.offsetHeight + photo.offsetHeight
        const limit = Math.min(available - 80, Math.max(remaining, photo.offsetWidth / 3.6))
        panel.style.setProperty('--photo-limit', limit + 'px')
      }
      if (panel.offsetHeight <= available) {
        setCount(1)
        setPart(0)
        return
      }
      // On short screens a calendar or long captions can need another
      // panel. Keep each interactive control or table intact and mounted.
      const pieces = Array.from(
        scene.querySelectorAll<HTMLElement>(
          '.picture, :is(.visualStory, .fiveScene, .wallDetails, .nightDay, .dates) > *',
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
      const capacity = available - panel.offsetHeight + heights.reduce((h, child) => h + child.height, 0)
      const starts = pageStarts(heights, capacity)
      const current = Math.min(part, starts.length - 1)
      pieces.forEach((node, i) => {
        if (i < starts[current] || i >= (starts[current + 1] ?? Infinity)) node.dataset.offpage = ''
      })
      if (photo?.offsetHeight) {
        const remaining = available - panel.offsetHeight + photo.offsetHeight
        panel.style.setProperty('--photo-limit', remaining + 'px')
      }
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
  }, [part, full, turn])
  useLayoutEffect(() => {
    if (full)
      card.current?.querySelector<HTMLButtonElement>('.focusFold')?.focus({ preventScroll: true })
  }, [full])
  return (
    <div className="focusArtFrame" ref={frame} data-full={full}>
      <aside className="focusArt" ref={card} data-full={full}>
        <div className="focusArtHead">
          <Image aria-hidden="true" />
          המחשה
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
          <Visuals compact={false} entry={entry} turnIndex={turn} />
        </div>
      </aside>
    </div>
  )
}
