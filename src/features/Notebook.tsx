import { useState } from 'react'
import { steps } from '../data/megillah/lessons.ts'
import { toggle, type Change, type Progress } from '../utils/state.ts'
import { Bookmark, SquarePen } from 'lucide-react'
import { label } from '../utils/labels.ts'
import { Backup } from './Backup.tsx'

export function Notebook({
  state,
  go,
  change,
  write,
}: {
  state: Progress
  go: (id: string) => void
  change: Change
  write: () => void
}) {
  const [filter, set] = useState('הכול')
  const saved = steps.filter(
    (s) =>
      (filter !== 'הערות' && state.saved.includes(s.id)) || (filter !== 'סימניות' && state.notes[s.id]),
  )
  return (
    <>
      <div className="options">
        {['הכול', 'הערות', 'סימניות'].map((t) => (
          <button key={t} aria-pressed={filter === t} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </div>
      {saved.length ? (
        saved.map((s) => (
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
        ))
      ) : (
        <p className="empty">
          אין עדיין פריטים כאן. לצד לשון הגמרא אפשר לשמור סימנייה או לכתוב הערה אישית.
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
