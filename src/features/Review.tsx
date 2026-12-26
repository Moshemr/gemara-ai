import { useState } from 'react'
import { steps, pageName, type Entry } from '../data/megillah/lessons.ts'
import { toggle, type Change, type Progress } from '../utils/state.ts'
import { ArrowLeft, RotateCcw } from 'lucide-react'
export function Review({
  currentSteps,
  state,
  go,
  change,
}: {
  currentSteps: Entry[]
  state: Progress
  go: (id: string) => void
  change: Change
}) {
  const [filter, set] = useState(
    state.review.length ? 'מסומנים' : state.done.length ? 'למדתי' : 'כל הדף',
  )
  const [pos, move] = useState(0),
    [revealed, show] = useState(false)
  const list =
    filter === 'כל הדף'
      ? currentSteps
      : steps.filter((s) => (filter === 'למדתי' ? state.done : state.review).includes(s.id))
  const index = Math.min(pos, list.length - 1),
    item = list[index]
  const marked = item && state.review.includes(item.id)
  return (
    <>
      <div className="options">
        {['כל הדף', 'למדתי', 'מסומנים'].map((x) => (
          <button
            key={x}
            onClick={() => {
              set(x)
              move(0)
              show(false)
            }}
            aria-pressed={x === filter}
          >
            {x}
          </button>
        ))}
      </div>
      {item ? (
        <div className="flash" key={item.id}>
          <p className="muted">
            שאלה {index + 1} מתוך {list.length} · {pageName(item.ref)}
          </p>
          <h3>{item.question}</h3>
          {revealed ? (
            <p className="rule">{item.answer}</p>
          ) : (
            <button className="primary" onClick={() => show(true)}>
              גילוי התשובה
            </button>
          )}
          <div className="actions">
            <button className="textButton" onClick={() => go(item.id)}>
              לימוד הקטע
            </button>
            <button
              className="textButton"
              onClick={() => {
                if (filter === 'מסומנים') {
                  show(false)
                  move(Math.max(0, Math.min(pos, list.length - 2)))
                }
                change({ review: toggle(state.review, item.id) })
              }}
            >
              <RotateCcw />
              {marked ? 'הסרה מהחזרה' : 'סימון לחזרה'}
            </button>
          </div>
          <div className="row">
            <button
              className="secondary"
              disabled={index === 0}
              onClick={() => {
                move(index - 1)
                show(false)
              }}
            >
              הקודמת
            </button>
            <button
              className="secondary"
              onClick={() => {
                move((index + 1) % list.length)
                show(false)
              }}
            >
              {index === list.length - 1 ? 'חזרה להתחלה' : 'השאלה הבאה'}
              <ArrowLeft />
            </button>
          </div>
        </div>
      ) : (
        <p className="empty">
          {filter === 'מסומנים'
            ? 'אין קטעים מסומנים. אפשר לסמן קטע מתוך שאלת החזרה שלו.'
            : 'השלבים שיסתיימו יופיעו כאן. אפשר כבר עכשיו לבחור בשאלות מכל הדף.'}
        </p>
      )}
    </>
  )
}
