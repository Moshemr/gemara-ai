import { useState } from 'react'
import { steps, plain, type Entry } from '../data/megillah/lessons.ts'
import { tosafot, type Tosafot } from '../data/megillah/tosafot.ts'
import { toggle, type Change, type Progress } from '../utils/state.ts'
import { Bookmark, SquarePen, Search, MessageCircleQuestion, ChevronLeft } from 'lucide-react'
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
  review,
}: {
  state: Progress
  go: (id: string) => void
  goTosafot: (id: string) => void
  change: Change
  write: () => void
  review: () => void
}) {
  const [filter, set] = useState('הכול')
  const [query, search] = useState('')
  const normalize = (text: string) =>
    plain(text)
      .toLocaleLowerCase()
      .replace(/['"׳״]/g, '')
      .trim()
  const key = normalize(query)
  const unclear = state.unclear.length + state.tosafotUnclear.length
  const saved = entries.filter(({ step, comment }) => {
    const note = comment ? state.tosafotNotes[comment.id] : state.notes[step.id]
    if (key && (!note || !normalize(note).includes(key))) return false
    if (comment) return filter !== 'סימניות' && state.tosafotNotes[comment.id]
    if (filter === 'תוספות') return false
    return (
      (filter !== 'הערות' && state.saved.includes(step.id)) ||
      (filter !== 'סימניות' && state.notes[step.id])
    )
  })
  return (
    <>
      <button className="notebookReview" onClick={review}>
        <MessageCircleQuestion aria-hidden="true" />
        <span>לא הבנתי</span>
        <small>{unclear === 1 ? 'קטע אחד לחזרה' : unclear + ' קטעים לחזרה'}</small>
        <ChevronLeft aria-hidden="true" />
      </button>
      <label className="search notebookSearch">
        <Search aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          aria-label="חיפוש בהערות"
          placeholder="חיפוש בהערות האישיות"
        />
      </label>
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
        <p className="empty" role="status">
          {key
            ? 'לא נמצאו הערות מתאימות. נסו ביטוי קצר יותר.'
            : filter === 'תוספות'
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
