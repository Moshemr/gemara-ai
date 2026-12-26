import { useState } from 'react'
import { steps, type Entry } from '../data/megillah/lessons.ts'
import { tosafot, type Tosafot } from '../data/megillah/tosafot.ts'
import { toggle, type Change, type Progress } from '../utils/state.ts'
import { Bookmark, SquarePen } from 'lucide-react'
import { label } from '../utils/labels.ts'
import { Backup } from './Backup.tsx'
import '../styles/notebook.css'

// Keep each comment next to its passage, even if several comments share a step.
const entries = steps.flatMap<{ step: Entry; comment?: Tosafot }>((step) => [
  { step },
  ...tosafot.filter((comment) => comment.stepId === step.id).map((comment) => ({ step, comment })),
])

export function Notebook({
  state,
  go,
  goTosafot,
  change,
  write,
}: {
  state: Progress
  go: (id: string) => void
  goTosafot: (id: string) => void
  change: Change
  write: () => void
}) {
  const [filter, set] = useState('הכול')
  const saved = entries.filter(({ step, comment }) => {
    if (comment) return filter !== 'סימניות' && state.tosafotNotes[comment.id]
    if (filter === 'תוספות') return false
    return (
      (filter !== 'הערות' && state.saved.includes(step.id)) ||
      (filter !== 'סימניות' && state.notes[step.id])
    )
  })
  return (
    <>
      <div className="options" role="group" aria-label="סינון המחברת">
        {['הכול', 'הערות', 'סימניות', 'תוספות'].map((t) => (
          <button key={t} aria-pressed={filter === t} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </div>
      {saved.length ? (
        saved.map(({ step: s, comment }) =>
          comment ? (
            <button
              className="listRow noteItem tosafotNoteItem"
              key={comment.id}
              onClick={() => goTosafot(comment.id)}
            >
              <small>
                <strong>תוספות</strong> · {label(s)}
              </small>
              <b>{comment.title}</b>
              <span>{state.tosafotNotes[comment.id]}</span>
            </button>
          ) : (
            <div className="row listRow" key={s.id}>
              <button className="noteItem" onClick={() => go(s.id)}>
                <small>{label(s)}</small>
                <b>{s.title}</b>
                {state.notes[s.id] && <span>{state.notes[s.id]}</span>}
              </button>
              <button
                className="icon"
                aria-label={'סימנייה עבור ' + s.title}
                aria-pressed={state.saved.includes(s.id)}
                onClick={() => change({ saved: toggle(state.saved, s.id) })}
              >
                <Bookmark fill={state.saved.includes(s.id) ? 'currentColor' : 'none'} />
              </button>
            </div>
          ),
        )
      ) : (
        <p className="empty">
          {filter === 'תוספות'
            ? 'אין עדיין הערות לתוספות. במהלך הלימוד אפשר לפתוח תוספות ולכתוב הערה לצד הפירוש.'
            : 'אין עדיין פריטים כאן. לצד לשון הגמרא אפשר לשמור סימנייה או לכתוב הערה אישית.'}
        </p>
      )}
      <div className="actions">
        <button className="primary" onClick={write}>
          <SquarePen />
          הערה לקטע הנוכחי
        </button>
      </div>
      <Backup state={state} change={change} />
    </>
  )
}
