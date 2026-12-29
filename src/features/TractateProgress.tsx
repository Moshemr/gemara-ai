import { BookOpenText } from 'lucide-react'
import { steps } from '../data/megillah/directory.ts'
import { dafNumber } from '../data/megillah/folio.ts'
import type { Progress } from '../utils/state.ts'

export const totalDafim = 31
export const dafim = Array.from({ length: totalDafim }, (_, i) => {
  const number = i + 2
  const entries = steps.filter((s) => s.ref.startsWith(number + 'a.') || s.ref.startsWith(number + 'b.'))
  return { number, entries, name: 'דף ' + dafNumber(number) }
})
export function completedDafim(state: Progress): number[] {
  const done = new Set(state.done)
  return dafim
    .filter(
      ({ number, entries }) =>
        state.manualDafim.includes(number) ||
        (entries.length > 0 && entries.every((s) => done.has(s.id))),
    )
    .map((d) => d.number)
}
export function TractateProgress({ state }: { state: Progress }) {
  const count = completedDafim(state).length
  const percent = Math.round((count / totalDafim) * 1000) / 10
  return (
    <section className="tractateProgress" aria-label="התקדמות במסכת מגילה">
      <div className="tpHead">
        <b className="tpTitle">
          <BookOpenText aria-hidden="true" /> מסכת מגילה
        </b>
        <strong>
          <bdi>{percent}%</bdi>
        </strong>
      </div>
      <div
        className="tpBar"
        role="progressbar"
        aria-valuenow={count}
        aria-valuemin={0}
        aria-valuemax={totalDafim}
        aria-label={count + ' מתוך ' + totalDafim + ' דפים הושלמו'}
      >
        <i style={{ width: percent + '%' }} />
      </div>
      <small>
        {count} מתוך {totalDafim} דפים הושלמו
      </small>
    </section>
  )
}
