import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  ChevronDown,
  Download,
  FileText,
  ListChecks,
  LoaderCircle,
  MessageCircleQuestion,
  NotebookPen,
} from 'lucide-react'
import { brand } from '../brand.ts'
import { pageName } from '../data/megillah/lessons.ts'
import { lessonSummaries } from '../data/megillah/summaries.ts'
import { LessonSummary } from '../features/Summary.tsx'
import { roomStudy, type StudyPart } from '../utils/roomPrint.ts'
import { toggle, type Change, type Progress } from '../utils/state.ts'
import type { Room } from './protocol.ts'
import './recap.css'

type Study = ReturnType<typeof roomStudy>
type Personal = { state: Progress; change: Change }
type Props = Personal & { room: Room; attended: string[]; leave: () => void }

function label({ comment, entry }: StudyPart) {
  return (
    (comment ? 'תוספות' : 'גמרא') + ' · מגילה ' + pageName(entry.ref) + ' · שלב ' + (entry.index + 1)
  )
}

function RecapDownload({ study }: { study: Study }) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  const filename = brand + ' - מגילה - סיכום המפגש.pdf'
  async function download() {
    controller.current = new AbortController()
    const { signal } = controller.current
    setFailed(false)
    setBusy(true)
    try {
      const { composePdf } = await import('../utils/composePdf.ts')
      const pdf = await composePdf(study.sheets, signal, study.topics)
      if (signal.aborted) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(pdf)
      link.download = filename
      setUrl(link.href)
      link.click()
    } catch {
      if (!signal.aborted) setFailed(true)
    } finally {
      if (!signal.aborted) setBusy(false)
    }
  }
  return (
    <div className="recapDownload">
      <h2>
        <FileText aria-hidden="true" />
        דפי חזרה להדפסה
      </h2>
      <p>
        סיכום הסוגיות במפגש
        {study.flagged.length
          ? ' והקטעים שסומנו לחזרה עם מקור מלא וביאור.'
          : study.sheets.length
            ? ' וקטעי הלימוד מהסוגיות החלקיות עם מקור מלא וביאור.'
            : ' עם מקום לכתיבה אישית.'}
      </p>
      {url ? (
        <>
          <a className="primary" href={url} download={filename}>
            <Download aria-hidden="true" />
            הורדת סיכום המפגש ב־PDF
          </a>
          <a className="textButton" href={url} target="_blank" rel="noreferrer">
            פתיחת הקובץ להדפסה
          </a>
        </>
      ) : (
        <button className="primary" onClick={download} disabled={busy}>
          {busy ? (
            <>
              <LoaderCircle aria-hidden="true" />
              מכינים את הקובץ…
            </>
          ) : (
            <>
              <Download aria-hidden="true" />
              הורדת סיכום המפגש ב־PDF
            </>
          )}
        </button>
      )}
      {failed && <p role="alert">הכנת הקובץ נכשלה. בדקו את החיבור ונסו להוריד שוב.</p>}
    </div>
  )
}

function GroupReview({ flagged }: Pick<Study, 'flagged'>) {
  return (
    <section className="recapReview" aria-labelledby="group-review">
      <h2 id="group-review">
        <MessageCircleQuestion aria-hidden="true" />
        לחזרה בקבוצה
      </h2>
      {flagged.length ? (
        <p>קטעים שסומנו ״לא הבנתי״, בלי שמות. לחצו על קטע לעיון במקור ובביאור.</p>
      ) : (
        <p>לא סומנו קטעים לחזרה במפגש הזה.</p>
      )}
      {flagged.map(({ id, entry, comment }) => (
        <details className="recapFlag" key={id} data-id={id}>
          <summary>
            <span>
              <small>
                {label({ id, entry, comment })} · {entry.lesson.title}
              </small>
              {comment?.title ?? entry.title}
            </span>
            <ChevronDown aria-hidden="true" />
          </summary>
          <div className="recapReading">
            <b>{comment ? 'לשון התוספות' : 'לשון הגמרא'}</b>
            <p>{comment?.text ?? [entry.before, entry.text, entry.after].filter(Boolean).join(' ')}</p>
            <b>ביאור</b>
            <p>{comment?.summary ?? entry.explanation}</p>
            {comment && (
              <>
                {comment.question && (
                  <p>
                    <strong>{comment.question}</strong>
                  </p>
                )}
                {comment.answer && <p>{comment.answer}</p>}
                {comment.insight && <p>{comment.insight}</p>}
                {comment.rashi && <p>{comment.rashi}</p>}
              </>
            )}
            {!comment && (
              <details className="summaryQuiz">
                <summary>
                  {entry.question}
                  <ChevronDown aria-hidden="true" />
                </summary>
                <p>{entry.answer}</p>
              </details>
            )}
          </div>
        </details>
      ))}
    </section>
  )
}

function ProgressChoice({ parts, state, change }: Pick<Study, 'parts'> & Personal) {
  const [picked, pick] = useState<string[]>([])
  const [saved, setSaved] = useState(0)
  const known = new Set([...state.done, ...state.tosafotDone])
  const eligible = parts.filter((part) => !known.has(part.id))
  const selected = eligible.filter((part) => picked.includes(part.id))
  const all = eligible.length === selected.length
  function save() {
    if (!selected.length) return
    // Add only explicitly chosen items; do not move the personal cursor or copy group marks.
    change({
      done: [...state.done, ...selected.filter((p) => !p.comment).map((p) => p.id)],
      tosafotDone: [...state.tosafotDone, ...selected.filter((p) => p.comment).map((p) => p.id)],
    })
    setSaved(selected.length)
    pick([])
  }
  return (
    <section className="recapProgress" aria-labelledby="recap-progress">
      <h2 id="recap-progress">
        <NotebookPen aria-hidden="true" />
        ההתקדמות שלי
      </h2>
      {eligible.length ? (
        <p>בחרו מה לסמן כ״למדתי״ במכשיר הזה. מקום הלימוד האישי יישאר כפי שהיה.</p>
      ) : (
        <p>
          {parts.length
            ? 'כל הקטעים שלמדתם במפגש כבר מסומנים כנלמדים.'
            : 'אין קטעים מהמפגש להוספה להתקדמות האישית.'}
        </p>
      )}
      {eligible.length > 1 && (
        <button
          className="textButton"
          onClick={() => {
            pick(all ? [] : eligible.map((part) => part.id))
            setSaved(0)
          }}
        >
          <ListChecks aria-hidden="true" />
          {all ? 'ביטול הבחירה' : 'בחירת כל הקטעים'}
        </button>
      )}
      {!!eligible.length && (
        <>
          <div className="recapChoices" role="group" aria-label="בחירת קטעים לסימון כנלמדים">
            {parts.map((part) => (
              <label key={part.id}>
                <input
                  type="checkbox"
                  value={part.id}
                  disabled={known.has(part.id)}
                  checked={known.has(part.id) || picked.includes(part.id)}
                  onChange={() => {
                    pick((old) => toggle(old, part.id))
                    setSaved(0)
                  }}
                />
                <span>
                  <small>
                    {label(part)}
                    {known.has(part.id) && ' · כבר נלמד'}
                  </small>
                  {part.comment?.title ?? part.entry.title}
                </span>
              </label>
            ))}
          </div>
          <button className="primary" onClick={save} disabled={!selected.length}>
            <Check aria-hidden="true" />
            סימון הבחירה כנלמדת
          </button>
        </>
      )}
      <div role="status">
        {saved > 0
          ? saved === 1
            ? 'קטע אחד סומן כנלמד.'
            : saved + ' קטעים סומנו כנלמדים.'
          : selected.length > 0
            ? selected.length === 1
              ? 'נבחר קטע אחד'
              : 'נבחרו ' + selected.length + ' קטעים'
            : null}
      </div>
    </section>
  )
}

export function Recap({ room, attended, state, change, leave }: Props) {
  // The group list is final once the host closes the room. Keep a stable snapshot
  // when other participants disconnect or personal checkboxes change.
  const [study] = useState(() => roomStudy(room.steps, room.tosafot, room.counts))
  const { topics, parts, flagged } = study
  const present = new Set(attended)
  const eligible = parts.filter((part) => present.has(part.id))
  const nSteps = parts.filter((part) => !part.comment).length
  const nComments = parts.length - nSteps
  return (
    <div className="roomRecap">
      <div className="recapTitle">
        <div>
          <h1>סיכום המפגש</h1>
          <p>
            {nSteps === 1 ? 'שלב אחד בגמרא' : nSteps + ' שלבי גמרא'} ·{' '}
            {nComments === 1 ? 'פירוש תוספות אחד' : nComments + ' פירושי תוספות'} ·{' '}
            {flagged.length === 1 ? 'קטע אחד לחזרה' : flagged.length + ' קטעים לחזרה'}
          </p>
          {room.expires > Date.now() && (
            <small>
              הסיכום זמין עד{' '}
              {new Date(room.expires).toLocaleTimeString('he-IL', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </small>
          )}
        </div>
        <button className="secondary" onClick={leave}>
          חזרה ללימוד האישי
          <ArrowLeft aria-hidden="true" />
        </button>
      </div>
      <div className="recapColumns">
        <div className="recapTopics">
          <h2>
            <BookOpenCheck aria-hidden="true" />
            מה למדנו יחד?
          </h2>
          {topics.map(({ lesson, complete }) => {
            const first = lesson.steps[0]
            const covered = lesson.steps.filter((step) => room.steps.includes(step.id))
            const from = pageName(covered[0]?.ref ?? first.ref)
            const to = pageName(covered.at(-1)?.ref ?? first.ref)
            return (
              <section className="recapTopic" key={first.id} data-complete={complete}>
                <small>
                  מגילה {from === to ? from : from + '–' + to} · {complete ? 'סוגיה מלאה' : 'לימוד חלקי'}
                  {lesson.steps.length > 1 &&
                    ' · ' + covered.length + ' מתוך ' + lesson.steps.length + ' שלבים'}
                </small>
                <h3>{lesson.title}</h3>
                {complete ? (
                  <LessonSummary lesson={lesson} />
                ) : (
                  <>
                    <p>{lessonSummaries[first.id].question}</p>
                    <ul>
                      {covered.map((step) => (
                        <li key={step.id}>{step.title}</li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            )
          })}
          {!topics.length && <p>המפגש הסתיים לפני שנלמד קטע.</p>}
          <GroupReview flagged={flagged} />
        </div>
        <div className="recapActions">
          {!!topics.length && <RecapDownload study={study} />}
          <ProgressChoice parts={eligible} state={state} change={change} />
        </div>
      </div>
    </div>
  )
}
