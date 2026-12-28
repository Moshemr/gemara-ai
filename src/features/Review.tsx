import { learning } from '../learning.ts'
import { useState } from 'react'
import { dafNumber } from '../data/megillah/folio.ts'
import { steps, pageName, type Entry } from '../data/megillah/lessons.ts'
import { tosafotFor } from '../data/megillah/tosafot.ts'
import { toggle, type Change, type Progress } from '../utils/state.ts'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  FileText,
  MessageCircleQuestion,
  RotateCcw,
} from 'lucide-react'

type Controls = { state: Progress; change: Change }
type Item = Pick<Entry, 'ref' | 'lesson' | 'index' | 'title' | 'question' | 'answer'> & {
  id: string
  comment?: boolean
}
type Links = { go: (id: string) => void; goTosafot: (id: string) => void }

// One position per passage or individual commentary, regardless of how many marks it carries.
const items = steps.flatMap<Item>((step) => [
  step,
  ...tosafotFor(step.id).map((t) => ({
    id: t.id,
    ref: step.ref,
    lesson: step.lesson,
    index: step.index,
    title: t.title,
    question: t.question ?? t.title,
    answer: t.answer ?? t.summary,
    comment: true,
  })),
])

function UnclearList({
  list,
  go,
  goTosafot,
  state,
  change,
  current,
}: Links & Controls & { list: Item[]; current: string }) {
  if (!list.length)
    return (
      <div className="empty unclearEmpty">
        <MessageCircleQuestion aria-hidden="true" />
        <b>אין כרגע קטעים ברשימה</b>
        <span>לחצו על ״לא הבנתי״ בגמרא או בתוספות כדי להוסיף לכאן קטע לחזרה.</span>
        <button className="textButton" onClick={() => go(current)}>
          חזרה ללימוד <ArrowLeft aria-hidden="true" />
        </button>
      </div>
    )

  // Keep reading order, including a sugya that continues onto the next amud.
  const groups = new Map<string, Map<Entry['lesson'], Item[]>>()
  for (const item of list) {
    const daf = item.ref.split('.')[0].slice(0, -1)
    const topics = groups.get(daf) ?? new Map<Entry['lesson'], Item[]>()
    const parts = topics.get(item.lesson) ?? []
    parts.push(item)
    topics.set(item.lesson, parts)
    groups.set(daf, topics)
  }
  return (
    <div className="unclearList">
      {[...groups].map(([daf, topics]) => {
        const title = 'דף ' + dafNumber(Number(daf))
        const count = [...topics.values()].reduce((n, parts) => n + parts.length, 0)
        return (
          <section key={daf} className="unclearDaf" aria-label={title}>
            <h3>
              <BookOpen aria-hidden="true" />
              {title}
              <small>{count === 1 ? 'קטע אחד' : count + ' קטעים'}</small>
            </h3>
            {[...topics].map(([lesson, parts]) => (
              <section key={lesson.steps[0].id} className="unclearLesson" aria-label={lesson.title}>
                <h4>{lesson.title}</h4>
                {parts.map((item) => (
                  <div className="unclearRow" key={item.id}>
                    <button
                      className="unclearLink"
                      data-step={item.comment ? undefined : item.id}
                      data-comment={item.comment ? item.id : undefined}
                      onClick={() => (item.comment ? goTosafot(item.id) : go(item.id))}
                    >
                      <span>
                        <small>
                          <b>{item.comment ? 'תוספות' : 'גמרא'}</b>
                          {pageName(item.ref)} · שלב {item.index + 1}
                        </small>
                        {item.title}
                      </span>
                      <ChevronLeft aria-hidden="true" />
                    </button>
                    <button
                      className="understood"
                      title={'סימון ״הובן״ עבור ' + item.title}
                      onClick={() => {
                        const field = item.comment ? 'tosafotUnclear' : 'unclear'
                        change({ [field]: state[field].filter((id) => id !== item.id) })
                      }}
                    >
                      <Check aria-hidden="true" />
                      הובן
                    </button>
                  </div>
                ))}
              </section>
            ))}
          </section>
        )
      })}
    </div>
  )
}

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
  printList,
  initialUnclear = false,
}: Controls & Links & { initialUnclear?: boolean; currentSteps: Entry[]; printList: () => void }) {
  const [filter, set] = useState(
    initialUnclear
      ? 'לא הבנתי'
      : state.review.length || state.unclear.length || state.tosafotUnclear.length
        ? 'מסומנים'
        : state.done.length
          ? 'למדתי'
          : 'כל הדף',
  )
  const markedSteps = new Set(
    filter === 'לא הבנתי' ? state.unclear : [...state.review, ...state.unclear],
  )
  const markedComments = new Set(state.tosafotUnclear)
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
      <div className="options reviewFilters" role="group" aria-label="סינון שאלות חזרה">
        {['כל הדף', 'למדתי', 'מסומנים', 'לא הבנתי'].map((x) => (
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
      {filter === 'לא הבנתי' ? (
        <>
          {list.length > 0 && !document.documentElement.hasAttribute('data-portable') && (
            <button className="unclearPrint" aria-haspopup="dialog" onClick={printList}>
              <FileText aria-hidden="true" />
              הדפסה לשבת <bdi>PDF</bdi>
              <ChevronLeft aria-hidden="true" />
            </button>
          )}
          <UnclearList
            list={list}
            go={go}
            goTosafot={goTosafot}
            change={change}
            state={state}
            current={state.current}
          />
        </>
      ) : item ? (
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
            <button
              className="primary"
              onClick={() => {
                learning.action('review_revealed', item.id)
                show(true)
              }}
            >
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
