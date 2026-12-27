import { useEffect, useId, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ExternalLink,
  SquarePen,
  Star,
  Trash2,
} from 'lucide-react'
import { pageName, type Entry } from '../data/megillah/lessons.ts'
import { tosafot, tosafotFor, type Tosafot } from '../data/megillah/tosafot.ts'
import { toggle, type Change, type Progress } from '../utils/state.ts'
import { UnclearButton } from './Review.tsx'
import '../styles/tosafot.css'

type Props = {
  entry: Entry
  state: Progress
  change: Change
  initial?: string
  goTosafot: (id: string) => void
}

function Annotation({ id, state, change }: Pick<Props, 'state' | 'change'> & { id: string }) {
  const [draft, edit] = useState<string | null>(null)
  const [confirm, ask] = useState(false)
  const notes = state.tosafotNotes
  const saved = notes[id]
  const done = state.tosafotDone.includes(id)
  const close = () => {
    edit(null)
    ask(false)
  }
  function save(value: string) {
    const next = { ...notes }
    if (value) next[id] = value
    else delete next[id]
    change({ tosafotNotes: next })
    close()
  }
  return (
    <>
      <div className="tosafotActions" role="group" aria-label="פעולות לפירוש התוספות">
        <button
          className="tosafotDone"
          aria-pressed={done}
          onClick={() => change({ tosafotDone: toggle(state.tosafotDone, id) })}
        >
          <Check aria-hidden="true" />
          למדתי
        </button>
        <UnclearButton id={id} state={state} change={change} comment />
        <button
          className="tosafotNote"
          aria-label="הערה לתוספות"
          aria-expanded={draft !== null}
          onClick={() => (draft !== null ? close() : edit(saved ?? ''))}
        >
          <SquarePen aria-hidden="true" />
          {saved ? 'עריכת הערה' : 'הערה אישית'}
        </button>
      </div>
      {draft !== null ? (
        <div className="tosafotEditor">
          <textarea
            autoFocus
            aria-label="הערה אישית לתוספות"
            placeholder="מה התחדש לי בתוספות?"
            value={draft}
            onChange={(e) => {
              ask(false)
              edit(e.target.value)
            }}
            rows={3}
          />
          {confirm ? (
            <div className="tosafotActions">
              למחוק את ההערה?
              <button className="deleteNote" onClick={() => save('')}>
                מחיקה
              </button>
              <button onClick={() => ask(false)}>ביטול</button>
            </div>
          ) : (
            <div className="tosafotActions">
              <button className="primary" disabled={!draft.trim()} onClick={() => save(draft.trim())}>
                שמירה
              </button>
              <button onClick={close}>ביטול</button>
              {saved && (
                <button className="deleteNote" aria-label="מחיקת הערה לתוספות" onClick={() => ask(true)}>
                  <Trash2 aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        saved && <p className="tosafotSaved">{saved}</p>
      )}
    </>
  )
}

function Commentary({ item, state, change }: Pick<Props, 'state' | 'change'> & { item: Tosafot }) {
  const fields = [
    ['question', 'קושיה', item.question],
    ['answer', 'תירוץ', item.answer],
    ['insight', 'חידוש', item.insight],
    ['rashi', 'רש״י', item.rashi],
  ] as const
  return (
    <>
      {item.heading && (
        <div className="tosafotHeading">
          <span>דיבור המתחיל</span> ״{item.heading}״
        </div>
      )}
      <p>{item.summary}</p>
      {fields.map(
        ([key, label, value]) =>
          value && (
            <p className={'tosafotField ' + key} key={key}>
              <b>{label}</b> {value}
            </p>
          ),
      )}
      {!item.rashi && <small className="tosafotAside">אין התייחסות ישירה לרש״י</small>}
      <details className="tosafotOriginal">
        <summary>
          <BookOpen aria-hidden="true" />
          לשון התוספות
          <ChevronDown aria-hidden="true" />
        </summary>
        <p>{item.text}</p>
        <a className="link" href={item.url} target="_blank" rel="noreferrer">
          תוספות בספריא · מהדורת וילנא
          <ExternalLink aria-hidden="true" />
        </a>
      </details>
      <Annotation id={item.id} state={state} change={change} />
    </>
  )
}

export function TosafotPanel({ entry, state, change, initial, goTosafot }: Props) {
  const uid = useId()
  const direct = tosafotFor(entry.id)
  const picks = direct.filter((t) => t.recommended)
  const extras = direct.filter((t) => !t.recommended)
  const [active, select] = useState<string | undefined>(initial ?? picks[0]?.id)
  const [expanded, expand] = useState(() => !picks.length || extras.some((t) => t.id === initial))
  const anchor = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (initial && anchor.current) {
      const button = anchor.current
      const frame = requestAnimationFrame(() => {
        button.focus({ preventScroll: true })
        button.scrollIntoView({ block: 'start' })
      })
      return () => cancelAnimationFrame(frame)
    }
  }, [initial])
  const page = entry.ref.split('.')[0]
  const daf = page.slice(0, -1)
  const all = tosafot.filter((t) => t.stepId.split('.')[0].slice(0, -1) === daf)
  const total = all.filter((t) => state.tosafotDone.includes(t.id)).length
  const related = all.filter(
    (t) => t.stepId !== entry.id && entry.lesson.steps.some((s) => s.id === t.stepId),
  )
  const others = all.filter(
    (t) => t.stepId !== entry.id && t.id.startsWith(page + '.') && !related.includes(t),
  )
  function card(item: Tosafot) {
    const open = item.id === active
    const done = state.tosafotDone.includes(item.id)
    const identifier = uid + '-' + item.id
    return (
      <div key={item.id} className="tosafotCard" data-open={open} data-comment={item.id}>
        <button
          className="tosafotToggle"
          ref={item.id === initial ? anchor : null}
          aria-controls={identifier}
          aria-expanded={open}
          onClick={() => select(open ? undefined : item.id)}
        >
          <span>
            {item.recommended && (
              <small className="tosafotPick">
                <Star fill="currentColor" aria-hidden="true" />
                מומלץ
              </small>
            )}
            <strong>{item.title}</strong>
          </span>
          {done && <Check className="readCheck" aria-label="נלמד" />}
          <ChevronDown aria-hidden="true" />
        </button>
        <div id={identifier} hidden={!open} className="tosafotContent">
          {open && <Commentary item={item} state={state} change={change} />}
        </div>
      </div>
    )
  }
  function links(list: Tosafot[]) {
    return list.map((item) => (
      <button key={item.id} className="tosafotLink" onClick={() => goTosafot(item.id)}>
        {item.recommended && <Star className="tosafotStar" fill="currentColor" aria-label="מומלץ" />}
        <span>{item.title}</span>
        {state.tosafotDone.includes(item.id) && <Check className="readCheck" aria-label="נלמד" />}
        <ChevronLeft aria-hidden="true" />
      </button>
    ))
  }
  return (
    <section className="tosafotPanel" aria-label="תוספות">
      <div className="tosafotProgress">
        <span>העמקה אופציונלית · דף {pageName(entry.ref).split(' ')[0]}</span>
        <span aria-live="polite">
          {total} מתוך {all.length} נלמדו
        </span>
        <progress max={all.length} value={total} aria-label="התקדמות בתוספות בדף" />
      </div>
      {picks.map(card)}
      {extras.length > 0 && (
        <>
          {picks.length > 0 ? (
            <button
              className="tosafotMore"
              aria-expanded={expanded}
              onClick={() => {
                if (expanded && extras.some((item) => item.id === active)) select(undefined)
                expand(!expanded)
              }}
            >
              להעמקה נוספת ({extras.length}) <ChevronDown aria-hidden="true" />
            </button>
          ) : (
            <div className="tosafotLabel">להעמקה נוספת</div>
          )}
          {expanded && extras.map(card)}
        </>
      )}
      {!direct.length && <p className="noTosafot">אין פירוש תוספות נפרד לקטע הזה במהדורת וילנא.</p>}
      {related.length > 0 && (
        <>
          <div className="tosafotLabel">עוד בסוגיה</div>
          {links(related)}
        </>
      )}
      {others.length > 0 && (
        <details className="tosafotPage">
          <summary>
            תוספות נוספים בעמוד ({others.length}) <ChevronDown aria-hidden="true" />
          </summary>
          {links(others)}
        </details>
      )}
    </section>
  )
}
