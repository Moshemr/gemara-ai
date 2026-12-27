import { useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  CircleCheck,
  MessageCircleQuestion,
  NotebookPen,
  Printer,
  RotateCcw,
  Search,
  Settings,
  Star,
} from 'lucide-react'
import { slogan } from '../brand.ts'
import type { Personal } from '../account/types.ts'
import { Modal } from '../components/ui.tsx'
import { pageName, steps, type Entry } from '../data/megillah/lessons.ts'
import { tosafot } from '../data/megillah/tosafot.ts'
import type { Progress, Change } from '../utils/state.ts'
import { AccountSettings } from './AccountSettings.tsx'
import { ResumeCard } from './Home.tsx'
import { notebookEntries, printNotebook, searchNotes } from './Notebook.tsx'
import type { Panel } from './Panels.tsx'
import { summaries, DafSummary, LessonSummary } from './Summary.tsx'
import { studyPace } from './pace.ts'

type Props = {
  personal: Personal
  state: Progress
  change: Change
  entry: Entry
  learn: () => void
  open: (panel: Panel) => void
  go: (id: string) => void
  goTosafot: (id: string) => void
}

function Pace({ personal, edit, open }: { personal: Personal; edit: () => void; open: Props['open'] }) {
  const { paceType, paceTarget } = personal.profile.settings
  const { dafim, amudim, stages, streak } = studyPace(personal.profile.items)
  const count = paceType === 'daf' ? dafim : amudim
  const unit = paceType === 'daf' ? 'דפים' : 'עמודים'
  return (
    <section className="personalCard">
      <div className="row">
        <h2>
          <CalendarDays aria-hidden="true" />
          הקצב שלי
        </h2>
        <button className="textButton" onClick={edit}>
          {paceType === 'none' ? 'בחירת יעד' : 'שינוי יעד'}
        </button>
      </div>
      {paceType !== 'none' && (
        <>
          <p>
            יעד שבועי ב{unit} · <strong>{count}</strong> מתוך <strong>{paceTarget}</strong>
          </p>
          <progress
            value={Math.min(count, paceTarget)}
            max={paceTarget}
            aria-label="התקדמות ליעד השבועי"
          />
        </>
      )}
      <div className="weeklyStats">
        <span>
          <b>{stages}</b>
          {stages === 1 ? 'שלב השבוע' : 'שלבים השבוע'}
        </span>
        <span>
          <b>{dafim}</b>
          {dafim === 1 ? 'דף השבוע' : 'דפים השבוע'}
        </span>
        <span>
          <b>{streak}</b>
          {streak === 1 ? 'יום לימוד ברצף האחרון' : 'ימי לימוד ברצף האחרון'}
        </span>
      </div>
      <button className="textButton" onClick={() => open('map')}>
        למפת ההתקדמות במסכת <ArrowLeft aria-hidden="true" />
      </button>
    </section>
  )
}

function Notes({ state, go, goTosafot, open }: Props) {
  const [query, set] = useState('')
  const all = notebookEntries(state)
  const notes = searchNotes(
    all.filter((e) => e.text),
    query,
  ).sort((a, b) => (b.meta?.updatedAt ?? 0) - (a.meta?.updatedAt ?? 0))
  return (
    <section className="personalCard personalNotes">
      <div className="row">
        <h2>
          <NotebookPen aria-hidden="true" />
          המחברת שלי
        </h2>
        {!!all.length && (
          <button className="icon" aria-label="הדפסת המחברת" onClick={() => printNotebook(all)}>
            <Printer aria-hidden="true" />
          </button>
        )}
      </div>
      {all.some((e) => e.text) ? (
        <>
          <label className="search">
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="חיפוש במחברת"
              placeholder="חיפוש במחברת"
              value={query}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          {!notes.length && <p role="status">לא נמצאו הערות מתאימות.</p>}
          {(query ? notes : notes.slice(0, 3)).map(({ id, comment, source, text, meta }) => (
            <button
              key={id}
              className="listRow noteItem"
              onClick={() => (comment ? goTosafot(id) : go(id))}
            >
              <small>{source}</small>
              {meta?.title && <b>{meta.title}</b>}
              <span>{text}</span>
            </button>
          ))}
        </>
      ) : (
        <p>כאן יופיעו ההערות האישיות שכתבת לצד הגמרא והתוספות.</p>
      )}
      <button className="textButton" onClick={() => open('notes')}>
        לכל ההערות והסימניות <ArrowLeft aria-hidden="true" />
      </button>
    </section>
  )
}

function Deepen({ state, entry, goTosafot, go }: Props) {
  const [summary, show] = useState<(typeof summaries)[number]>()
  const studied = steps.filter(
    (s) => s === entry || state.done.includes(s.id) || state.manualDafim.includes(parseInt(s.ref)),
  )
  const topics = summaries.filter((s) =>
    studied.some((step) => (s.lesson ? step.lesson === s.lesson : parseInt(step.ref) === Number(s.daf))),
  )
  const comments = tosafot.filter(
    (t) => state.tosafotDone.includes(t.id) || state.tosafotStarred?.includes(t.id),
  )
  return (
    <section className="personalCard">
      <h2>
        <BookOpen aria-hidden="true" />
        תוספות וסיכומים
      </h2>
      <details>
        <summary>
          תוספות · {state.tosafotDone.length} נלמדו · {state.tosafotStarred?.length ?? 0} בכוכב
        </summary>
        {!comments.length && <p>פירושים שתסמנו בכוכב או כ״למדתי״ יופיעו כאן.</p>}
        {comments.map((t) => (
          <button key={t.id} className="listRow" onClick={() => goTosafot(t.id)}>
            {state.tosafotStarred?.includes(t.id) && <Star aria-label="מסומן בכוכב" />}
            <span>
              <small>דף {pageName(t.stepId)}</small>
              {t.title}
            </span>
            {state.tosafotDone.includes(t.id) && <CircleCheck aria-label="נלמד" />}
          </button>
        ))}
      </details>
      <details>
        <summary>סיכומי סוגיה ודף ({topics.length})</summary>
        {topics.map((s) => (
          <button key={s.lesson?.steps[0].id ?? s.daf} className="listRow" onClick={() => show(s)}>
            <span>
              {s.lesson && <small>{s.caption}</small>}
              {s.title}
            </span>
            <ChevronLeft aria-hidden="true" />
          </button>
        ))}
      </details>
      {summary && (
        <Modal title={summary.title} close={() => show(undefined)}>
          {summary.lesson ? (
            <LessonSummary lesson={summary.lesson} />
          ) : (
            <DafSummary daf={summary.daf} go={go} />
          )}
        </Modal>
      )}
    </section>
  )
}

function ReviewCard({ personal, state, open, go, goTosafot }: Props) {
  const count = state.unclear.length + state.tosafotUnclear.length
  const understood = personal.profile.items.filter(
    (item) => (item.field === 'unclear' || item.field === 'tosafotUnclear') && item.value === null,
  )
  return (
    <section className="personalCard">
      <h2>
        <MessageCircleQuestion aria-hidden="true" />
        לא הבנתי
      </h2>
      <p>{count ? 'קטעים שמחכים לחזרה · ' + count : 'אין כרגע קטעים שמחכים להבהרה.'}</p>
      {!!count && (
        <button className="textButton" onClick={() => open('unclear')}>
          לקטעים שסימנתי <ArrowLeft aria-hidden="true" />
        </button>
      )}
      {!!understood.length && (
        <details>
          <summary>כבר הבנתי ({understood.length})</summary>
          {understood.map((item) => {
            const comment = item.field === 'tosafotUnclear'
            const title = (comment ? tosafot : steps).find((s) => s.id === item.key)?.title
            return (
              title && (
                <button
                  key={item.id}
                  className="listRow"
                  onClick={() => (comment ? goTosafot(item.key) : go(item.key))}
                >
                  {title}
                  <ChevronLeft aria-hidden="true" />
                </button>
              )
            )
          })}
        </details>
      )}
      <button className="textButton" onClick={() => open('review')}>
        <RotateCcw aria-hidden="true" />
        לתור החזרות שלי ({state.review.length})
      </button>
    </section>
  )
}

export function Account(props: Props) {
  const { personal, state, entry, learn, open } = props
  const [settings, edit] = useState(false)
  return (
    <main id="home" className="homePage personalHome" tabIndex={-1}>
      <div className="frontCover">
        <div className="personalGreeting">
          <h1>
            שלום, <bdi>{personal.profile.settings.displayName}</bdi>
          </h1>
          <p>{slogan}</p>
          <button className="textButton" onClick={() => edit(true)}>
            <Settings aria-hidden="true" />
            הגדרות החשבון
          </button>
        </div>
        <ResumeCard state={state} entry={entry} started personal learn={learn} />
      </div>
      <div className="personalGrid">
        <Pace open={open} personal={personal} edit={() => edit(true)} />
        <Notes {...props} />
        <ReviewCard {...props} />
        <Deepen {...props} />
      </div>
      {(settings || personal.welcome) && (
        <AccountSettings
          personal={personal}
          welcome={personal.welcome}
          learn={learn}
          close={() => {
            if (personal.welcome) personal.dismissWelcome()
            edit(false)
          }}
        />
      )}
    </main>
  )
}
