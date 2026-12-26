import { useState } from 'react'
import { steps, pageName, type Entry } from '../data/megillah/lessons.ts'
import { tosafotFor } from '../data/megillah/tosafot.ts'
import { toggle, type Change, type Progress } from '../utils/state.ts'
import { ArrowLeft, Check, MessageCircleQuestion, RotateCcw } from 'lucide-react'
import '../styles/review.css'

type Controls = { state: Progress; change: Change }
type Item = Pick<Entry, 'question' | 'answer' | 'ref'> & { id: string; comment?: boolean }

// One position per passage or individual commentary, regardless of how many marks it carries.
const items = steps.flatMap<Item>((step) => [
  step,
  ...tosafotFor(step.id).map((t) => ({
    id: t.id,
    ref: step.ref,
    question: t.question ?? t.title,
    answer: t.answer ?? t.summary,
    comment: true,
  })),
])

export function UnclearButton({
  id,
  state,
  change,
  comment = false,
}: Controls & { id: string; comment?: boolean }) {
  const field = comment ? 'tosafotUnclear' : 'unclear'
  const active = state[field].includes(id)
  const what = comment ? 'פירוש התוספות' : 'קטע הגמרא'
  const hint = active ? 'הסרת הסימון מ' + what : 'הוספת ' + what + ' לחזרה'
  return (
    <button
      className="unclearToggle"
      title={hint}
      aria-description={hint}
      aria-pressed={active}
      onClick={() => change({ [field]: toggle(state[field], id) })}
    >
      {active ? <Check aria-hidden="true" /> : <MessageCircleQuestion aria-hidden="true" />}
      לא הבנתי
    </button>
  )
}

export function Review({
  currentSteps,
  state,
  go,
  goTosafot,
  change,
}: Controls & {
  currentSteps: Entry[]
  go: (id: string) => void
  goTosafot: (id: string) => void
}) {
  const markedSteps = new Set([...state.review, ...state.unclear])
  const markedComments = new Set(state.tosafotUnclear)
  const [filter, set] = useState(
    markedSteps.size || markedComments.size ? 'מסומנים' : state.done.length ? 'למדתי' : 'כל הדף',
  )
  const [pos, move] = useState(0)
  const [revealed, show] = useState(false)
  const list: Item[] =
    filter === 'כל הדף'
      ? currentSteps
      : filter === 'למדתי'
        ? steps.filter((s) => state.done.includes(s.id))
        : items.filter((s) => (s.comment ? markedComments : markedSteps).has(s.id))
  const index = Math.min(pos, list.length - 1)
  const item = list[index]
  const marked = item && !item.comment && state.review.includes(item.id)
  const field = item?.comment ? 'tosafotUnclear' : 'unclear'
  const unclear = item && state[field].includes(item.id)

  function navigate(next: number) {
    move(next)
    show(false)
  }
  function update(key: 'review' | 'unclear' | 'tosafotUnclear') {
    const remainsMarked = key === 'review' ? unclear : marked
    if (filter === 'מסומנים' && state[key].includes(item.id) && !remainsMarked)
      navigate(Math.max(0, Math.min(index, list.length - 2)))
    change({ [key]: toggle(state[key], item.id) })
  }

  return (
    <>
      <div className="options" role="group" aria-label="סינון שאלות חזרה">
        {['כל הדף', 'למדתי', 'מסומנים'].map((x) => (
          <button
            key={x}
            onClick={() => {
              set(x)
              navigate(0)
            }}
            aria-pressed={x === filter}
          >
            {x}
          </button>
        ))}
      </div>
      {item ? (
        <div className="flash" key={item.id}>
          <p className="muted" aria-live="polite">
            שאלה {index + 1} מתוך {list.length} · {item.comment ? 'תוספות' : 'גמרא'} ·{' '}
            {pageName(item.ref)}
          </p>
          {(marked || unclear) && (
            <div className="reviewBadges">
              {marked && (
                <span>
                  <RotateCcw aria-hidden="true" />
                  לחזרה
                </span>
              )}
              {unclear && (
                <span className="unclearBadge">
                  <MessageCircleQuestion aria-hidden="true" />
                  לא הבנתי
                </span>
              )}
            </div>
          )}
          <h3>{item.question}</h3>
          {revealed ? (
            <p className="rule">{item.answer}</p>
          ) : (
            <button className="primary" onClick={() => show(true)}>
              גילוי התשובה
            </button>
          )}
          <div className="actions">
            <button
              className="textButton"
              onClick={() => (item.comment ? goTosafot(item.id) : go(item.id))}
            >
              {item.comment ? 'לימוד התוספות' : 'לימוד הקטע'}
            </button>
            {!item.comment && (
              <button className="textButton" onClick={() => update('review')}>
                <RotateCcw aria-hidden="true" />
                {marked ? 'הסרה מהחזרה' : 'סימון לחזרה'}
              </button>
            )}
            {unclear && (
              <button className="textButton" onClick={() => update(field)}>
                <Check aria-hidden="true" />
                עכשיו הבנתי
              </button>
            )}
          </div>
          <div className="row">
            <button className="secondary" disabled={index === 0} onClick={() => navigate(index - 1)}>
              הקודמת
            </button>
            <button className="secondary" onClick={() => navigate((index + 1) % list.length)}>
              {index === list.length - 1 ? 'חזרה להתחלה' : 'השאלה הבאה'}
              <ArrowLeft />
            </button>
          </div>
        </div>
      ) : (
        <p className="empty">
          {filter === 'מסומנים'
            ? 'אין סימונים לחזרה. אפשר לסמן קטע מתוך שאלת החזרה או לבחור ״לא הבנתי״ בגמרא ובתוספות.'
            : 'השלבים שיסתיימו יופיעו כאן. אפשר כבר עכשיו לבחור בשאלות מכל הדף.'}
        </p>
      )}
    </>
  )
}
