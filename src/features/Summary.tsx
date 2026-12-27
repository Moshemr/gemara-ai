import { useState } from 'react'
import { SummaryPrint } from './Print.tsx'
import {
  ArrowLeft,
  BookOpenCheck,
  Printer,
  ChevronDown,
  CircleHelp,
  Lightbulb,
  MessagesSquare,
} from 'lucide-react'
import { lessons, folios, type Entry } from '../data/megillah/lessons.ts'
import { dafNumber } from '../data/megillah/folio.ts'
import { lessonSummaries, dafPoints } from '../data/megillah/summaries.ts'

type Lesson = Entry['lesson']
const keyFor = (lesson: Lesson) => lesson.steps[0].id
const byDaf = (daf: string) => lessons.filter((l) => keyFor(l).split('.')[0].slice(0, -1) === daf)

export const summaries = folios.flatMap((daf) => {
  const label = 'דף ' + dafNumber(Number(daf))
  const topics = byDaf(daf)
  return [
    {
      daf,
      lesson: null,
      title: 'סיכום ' + label,
      caption: 'חמש נקודות מפתח ושאלות חזרה',
      text: [...dafPoints[daf], ...topics.map((t) => lessonSummaries[keyFor(t)].review)].join(' '),
    },
    ...topics.map((lesson) => ({
      daf,
      lesson,
      title: lesson.title,
      caption: 'סיכום סוגיה · ' + label,
      text: Object.values(lessonSummaries[keyFor(lesson)]).join(' '),
    })),
  ]
})

export function LessonSummary({ lesson, finish }: { lesson: Lesson; finish?: () => void }) {
  const summary = lessonSummaries[keyFor(lesson)]
  const rows = [
    [CircleHelp, 'השאלה', summary.question],
    [Lightbulb, 'המסקנה', summary.conclusion],
    [MessagesSquare, 'מצב הדיון', summary.open],
  ] as const
  return (
    <section className="lessonSummary" aria-label="סיכום הסוגיה">
      <h3>
        <BookOpenCheck aria-hidden="true" />
        סיכום הסוגיה
      </h3>
      <dl>
        {rows.map(([Icon, label, detail]) => (
          <div key={label}>
            <dt>
              <Icon aria-hidden="true" />
              {label}
            </dt>
            <dd>{detail}</dd>
          </div>
        ))}
      </dl>
      {finish && (
        <button className="textButton" onClick={finish}>
          סיכום דף {dafNumber(Number(keyFor(lesson).split('.')[0].slice(0, -1)))} ושאלות חזרה{' '}
          <ArrowLeft aria-hidden="true" />
        </button>
      )}
    </section>
  )
}

export function DafSummary({ daf, go }: { daf: string; go: (id: string) => void }) {
  const [printing, print] = useState(false)
  const title = 'סיכום דף ' + dafNumber(Number(daf))
  return (
    <section className="dafSummary" aria-label={title}>
      <h3>
        <BookOpenCheck aria-hidden="true" />
        {title}
      </h3>
      {!document.documentElement.hasAttribute('data-portable') && (
        <button className="textButton" onClick={() => print(true)}>
          <Printer />
          הדפסת סיכום הדף
        </button>
      )}
      {printing && <SummaryPrint daf={daf} close={() => print(false)} />}
      <ol aria-label="חמש נקודות מפתח">
        {dafPoints[daf].map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ol>
      <h4>שאלות חזרה לפי סוגיה</h4>
      {byDaf(daf).map((lesson) => {
        const id = keyFor(lesson)
        const { review, answer } = lessonSummaries[id]
        return (
          <details key={id} className="summaryQuiz">
            <summary>
              <span>
                <small>{lesson.title}</small>
                {review}
              </span>
              <ChevronDown aria-hidden="true" />
            </summary>
            <p>{answer}</p>
            <button className="textButton" onClick={() => go(id)}>
              חזרה לסוגיה
              <ArrowLeft aria-hidden="true" />
            </button>
          </details>
        )
      })}
    </section>
  )
}
