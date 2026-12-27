import { steps, type Entry } from '../data/megillah/lessons.ts'
import { CheckCircle2 } from 'lucide-react'
import type { Change, Progress } from '../utils/state.ts'

export function MarkScope({ entry, state, change }: { entry: Entry; state: Progress; change: Change }) {
  const page = entry.ref.split('.')[0]
  const daf = page.slice(0, -1)
  const scopes = [
    ['הסוגיה', steps.filter((step) => step.lesson === entry.lesson)],
    ['העמוד', steps.filter((step) => step.ref.split('.')[0] === page)],
    ['הדף', steps.filter((step) => step.ref.split('.')[0].slice(0, -1) === daf)],
  ] as const
  return (
    <details className="scopeMarks">
      <summary>סימון סוגיה, עמוד או דף</summary>
      <div>
        {scopes.map(([label, entries]) => {
          const ids: string[] = entries.map((e) => e.id)
          const all = ids.every((id) => state.done.includes(id))
          return (
            <button
              key={label}
              aria-pressed={all}
              onClick={() =>
                change({
                  done: all
                    ? state.done.filter((id) => !ids.includes(id))
                    : [...new Set([...state.done, ...ids])],
                })
              }
            >
              <CheckCircle2 aria-hidden="true" />
              {all ? 'ביטול השלמת ' : 'השלמת '}
              {label}
            </button>
          )
        })}
      </div>
    </details>
  )
}
