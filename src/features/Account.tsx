import { memo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  CalendarCheck,
  ChartNoAxesColumnIncreasing,
  ChevronLeft,
  CircleCheck,
  CircleHelp,
  Cloud,
  CloudCheck,
  Ellipsis,
  House,
  Layers,
  LibraryBig,
  Map as MapIcon,
  MessageCircleQuestion,
  NotebookPen,
  NotebookText,
  RotateCcw,
  Search,
  Settings,
  Star,
  Target,
  UsersRound,
  MonitorSmartphone,
  type LucideIcon,
} from 'lucide-react'
import { brand, slogan } from '../brand.ts'
import type { Personal } from '../account/personal.ts'
import { Modal } from '../components/ui.tsx'
import { pageName, steps, pages, folios, type Entry } from '../data/megillah/lessons.ts'
import { dafNumber } from '../data/megillah/folio.ts'
import { tosafot } from '../data/megillah/tosafot.ts'
import type { Progress, Change } from '../utils/state.ts'
import { AccountSettings } from './AccountSettings.tsx'
import { Ornament } from './AccountArt.tsx'
import { Frontispiece } from './Home.tsx'
import { notebookEntries } from './Notebook.tsx'
import type { Panel } from './Panels.tsx'
import { summaries, DafSummary, LessonSummary } from './Summary.tsx'
import { completedDafim, dafim, totalDafim } from './TractateProgress.tsx'
import { Welcome } from './Welcome.tsx'
import { studyPace } from './pace.ts'
import '../styles/account-home.css'

type Props = {
  personal?: Personal
  guestHome: () => void
  storageError?: boolean
  state: Progress
  change: Change
  entry: Entry
  learn: () => void
  open: (panel: Panel) => void
  go: (id: string) => void
  goTosafot: (id: string) => void
  havruta: () => void
  more: () => void
  settings: boolean
  edit: (open: boolean) => void
}

function Sidebar({
  personal,
  learn,
  open,
  havruta,
  edit,
  deepen,
  more,
  guestHome,
}: Props & { deepen: () => void }) {
  const name = personal?.profile.settings.displayName || 'לומד'
  const links: [LucideIcon, string, () => void][] = [
    [
      House,
      personal ? 'האזור האישי' : 'הלימוד שלי',
      () => {
        document.getElementById('home')?.focus()
        window.scrollTo(0, 0)
      },
    ],
    [BookOpen, 'לימוד', learn],
    [MapIcon, 'מפת המסכת', () => open('map')],
    [UsersRound, 'חברותא', havruta],
    [NotebookPen, 'המחברת שלי', () => open('notes')],
    [RotateCcw, 'חזרה על הלימוד', () => open('review')],
    [Layers, 'תוספות וסיכומים', deepen],
    [LibraryBig, 'מושגי יסוד', () => open('concepts')],
    [Ellipsis, 'עוד', more],
  ]
  return (
    <aside className="dashboardSide">
      <div className="dashBrand">
        <img src="/learn/book.svg" alt="" />
        <b>{brand}</b>
        <span>{slogan}</span>
      </div>
      <nav aria-label="ניווט באזור האישי">
        {links.map(([Icon, title, action], index) => (
          <button key={title} onClick={action} aria-current={index === 0 ? 'page' : undefined}>
            <Icon aria-hidden="true" />
            {title}
          </button>
        ))}
      </nav>
      <div className="dashSpacer">
        <Ornament className="dashSideArt" />
      </div>
      {personal ? (
        <button className="dashProfile" aria-label="הגדרות החשבון" onClick={() => edit(true)}>
          <span aria-hidden="true">{Array.from(name)[0]}</span>
          <div>
            <bdi>{name}</bdi>
            <small>הגדרות החשבון</small>
          </div>
          <Settings aria-hidden="true" />
        </button>
      ) : (
        <button className="dashProfile dashBack" onClick={guestHome}>
          <ArrowRight aria-hidden="true" />
          חזרה לדף הבית
        </button>
      )}
    </aside>
  )
}

const Book = memo(function Book() {
  return (
    <>
      <Ornament className="dashHeroArt" />
      <div className="dashBook" aria-hidden="true">
        <svg viewBox="0 0 460 330" fill="none" stroke="currentColor" strokeWidth=".7">
          <circle cx="226" cy="171" r="153" opacity=".48" />
          <circle cx="226" cy="171" r="160" opacity=".38" />
          <circle cx="226" cy="171" r="140" strokeDasharray="1 7" opacity=".6" />
          <path
            opacity=".64"
            d="M86 157C-39 219 29 299 235 232C455 162 523 16 313 92M50 234C90 235 140 232 157 222M313 106Q450 65 429 115"
          />
          {[
            [368, 96, 11],
            [332, 56, 4],
            [73, 180, 11],
            [110, 102, 5],
            [166, 33, 6],
            [316, 290, 7],
            [41, 201, 4],
            [382, 207, 5],
            [305, 144, 4],
          ].map(([x, y, r]) => (
            <path
              key={x}
              transform={`translate(${x} ${y}) scale(${r / 10})`}
              fill="currentColor"
              stroke="none"
              d="M0 -10Q1 -1 9 0Q1 1 0 10Q-1 1 -9 0Q-1 -1 0 -10Z"
            />
          ))}
        </svg>
        <Frontispiece />
      </div>
    </>
  )
})

function Resume({ entry, learn, personal, open, state, storageError }: Props) {
  const syncStatus = personal?.syncStatus
  const started =
    state.done.length > 0 ||
    state.current !== steps[0].id ||
    state.tosafotDone.length > 0 ||
    !!Object.keys(state.notes).length
  return (
    <>
      <div className="dashTop">
        <h1>
          {personal ? (
            <>
              שלום, <bdi>{personal.profile.settings.displayName}</bdi>
            </>
          ) : (
            'הלימוד שלי'
          )}
        </h1>
        <div className="dashSync" role="status">
          {personal ? (
            <>
              {syncStatus ? <Cloud aria-hidden="true" /> : <CloudCheck aria-hidden="true" />}
              {syncStatus || 'הלימוד סונכרן'}
            </>
          ) : (
            <>
              <MonitorSmartphone aria-hidden="true" />
              {storageError ? 'השינויים זמינים עד לרענון בלבד' : 'נשמר במכשיר הזה'}
            </>
          )}
        </div>
        <button onClick={() => open('search')}>
          <Search aria-hidden="true" />
          חיפוש בלימוד
        </button>
      </div>
      <section className="dashHero" aria-labelledby="dash-resume">
        <Book />
        <div className="dashText">
          <div className="dashWhere">
            <Bookmark aria-hidden="true" />
            {started ? 'כאן עצרת' : 'מתחילים כאן'}
          </div>
          <h2 id="dash-resume">
            מסכת <em>מגילה</em>
          </h2>
          <div className="dashPlace">
            <span>דף {pageName(entry.ref)}</span> {entry.lesson.title}
          </div>
          <div className="dashStep">
            שלב {entry.index + 1} מתוך {entry.lesson.steps.length} <span>·</span> {entry.title}
          </div>
          <button onClick={learn}>
            המשך לימוד
            <ArrowLeft aria-hidden="true" />
          </button>
        </div>
      </section>
    </>
  )
}

function CardTitle({
  icon: Icon,
  title,
  action,
  label,
  count,
}: {
  icon: LucideIcon
  title: string
  action: () => void
  label: string
  count?: number
}) {
  return (
    <div className="dashTitle">
      <h2>
        <Icon aria-hidden="true" />
        {title}
        {!!count && <span>{count}</span>}
      </h2>
      <button onClick={action}>
        {label}
        <ChevronLeft aria-hidden="true" />
      </button>
    </div>
  )
}

function Ring({ count, target, label }: { count: number; target: number; label: string }) {
  const percent = Math.min(100, (100 * count) / target)
  return (
    <div
      className="dashRing"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={target}
      aria-valuenow={Math.min(count, target)}
    >
      <svg aria-hidden="true" viewBox="0 0 100 100" fill="none" strokeWidth="8">
        <circle cx="50" cy="50" r="44" stroke="#ede5d5" />
        {count > 0 && (
          <circle
            cx="50"
            cy="50"
            r="44"
            stroke="#bc8c36"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={percent + ' 100'}
            transform="rotate(-90 50 50)"
          />
        )}
      </svg>
      <bdi>{Math.round(percent)}%</bdi>
    </div>
  )
}

function GuestPace({ state, open }: Props) {
  const done = new Set(state.done)
  const complete = pages.filter((page) =>
    steps.filter((s) => s.ref.startsWith(page + '.')).every((s) => done.has(s.id)),
  )
  return (
    <section className="dashCard">
      <CardTitle icon={Target} title="הקצב שלי" label="בחירת עמוד" action={() => open('page')} />
      <div className="dashPace">
        <Ring count={done.size} target={steps.length} label="שלבי הלימוד שהושלמו באתר" />
        <div>
          <div className="dashGoal">
            <b>{done.size}</b> מתוך <b>{steps.length}</b> שלבי לימוד
          </div>
          <div className="dashStreak">
            <BookOpen aria-hidden="true" />
            {complete.length} מתוך {pages.length} עמודים הושלמו
          </div>
          <small>יעד שבועי זמין בחשבון אישי.</small>
        </div>
      </div>
    </section>
  )
}

function Pace({ personal, edit }: { personal: Personal; edit: Props['edit'] }) {
  const { paceType, paceTarget } = personal.profile.settings
  const { dafim, amudim, stages, streak } = studyPace(personal.profile.items)
  const count = paceType === 'daf' ? dafim : amudim
  const unit = paceType === 'daf' ? 'דפים' : 'עמודים'
  const goal = paceType !== 'none'
  return (
    <section className="dashCard">
      <CardTitle
        icon={Target}
        title="הקצב שלי"
        label={goal ? 'שינוי יעד' : 'בחירת יעד'}
        action={() => edit(true)}
      />
      <div className="dashPace">
        {goal && <Ring count={count} target={paceTarget} label="התקדמות ליעד השבועי" />}
        <div>
          <div className="dashGoal">
            {goal ? (
              <>
                <b>{count}</b> מתוך <b>{paceTarget}</b> {unit} השבוע
              </>
            ) : (
              <>
                <b>{stages}</b> {stages === 1 ? 'שלב' : 'שלבים'} השבוע
              </>
            )}
          </div>
          <div className="dashStreak">
            <CalendarCheck aria-hidden="true" />
            {streak
              ? streak === 1
                ? 'יום לימוד אחד'
                : streak + ' ימי לימוד ברצף'
              : 'הרצף מתחיל בהשלמת שלב'}
          </div>
          <small>שבת ויום טוב אינם קוטעים את הרצף.</small>
        </div>
      </div>
    </section>
  )
}

function Tractate({ state, open }: Props) {
  const complete = completedDafim(state)
  const count = complete.length
  const percent = Math.round((1000 * count) / totalDafim) / 10
  const manual = state.manualDafim.length
  const available = folios.map((d) => dafNumber(Number(d))).join('–')
  return (
    <section className="dashCard dashProgress">
      <CardTitle
        icon={ChartNoAxesColumnIncreasing}
        title="התקדמות במסכת"
        label="למפה"
        action={() => open('map')}
      />
      <div className="dashTotal">
        <div>
          <strong>{count}</strong> מתוך {totalDafim} דפים הושלמו
        </div>
        <bdi>{percent}%</bdi>
      </div>
      <div
        className="dashTicks"
        role="progressbar"
        aria-label="דפים שהושלמו במסכת"
        aria-valuemin={0}
        aria-valuemax={totalDafim}
        aria-valuenow={count}
      >
        {dafim.map((d) => (
          <span key={d.number} data-done={complete.includes(d.number)} />
        ))}
      </div>
      <small>
        {manual > 0 && <>כולל {manual === 1 ? 'דף אחד' : manual + ' דפים'} בסימון ידני · </>}
        באתר דפים {available}
        {!manual && ' · אפשר לסמן דפים נוספים במפה'}
      </small>
    </section>
  )
}

function StudyRow({
  step,
  title,
  action,
  note = false,
  comment = false,
  tag,
}: {
  step: Entry
  title: string
  action: () => void
  note?: boolean
  comment?: boolean
  tag?: string
}) {
  return (
    <button className={note ? 'dashRow noteItem' : 'dashRow'} onClick={action}>
      <i>{note ? <NotebookText aria-hidden="true" /> : <CircleHelp aria-hidden="true" />}</i>
      <div>
        <b>{title}</b>
        <div className="dashRef">
          {comment && 'תוספות · '}דף {pageName(step.ref)} · שלב {step.index + 1}
          {tag && <small>{tag}</small>}
        </div>
      </div>
      <ChevronLeft aria-hidden="true" />
    </button>
  )
}

function Notes({ state, go, goTosafot, open }: Props) {
  const notes = notebookEntries(state)
    .filter((e) => e.text)
    .sort((a, b) => (b.meta?.updatedAt ?? 0) - (a.meta?.updatedAt ?? 0))
  return (
    <section className="dashCard personalNotes">
      <CardTitle icon={NotebookPen} title="המחברת שלי" label="לכל ההערות" action={() => open('notes')} />
      {notes.slice(0, 2).map(({ id, step, comment, meta }) => (
        <StudyRow
          key={id}
          step={step}
          title={meta?.title || comment?.title || step.lesson.title}
          note
          comment={!!comment}
          tag={meta?.tags[0]}
          action={() => (comment ? goTosafot(id) : go(id))}
        />
      ))}
      {!notes.length && <p>כאן יופיעו ההערות האחרונות שלך מהלימוד.</p>}
    </section>
  )
}

function ReviewCard({ personal, state, open, go, goTosafot }: Props) {
  const count = state.unclear.length + state.tosafotUnclear.length
  const understood =
    personal?.profile.items.filter(
      (item) => (item.field === 'unclear' || item.field === 'tosafotUnclear') && item.value === null,
    ) ?? []
  return (
    <section className="dashCard">
      <CardTitle
        icon={MessageCircleQuestion}
        title="לא הבנתי"
        label="לחזרה"
        action={() => open('unclear')}
        count={count}
      />
      {[...state.unclear, ...state.tosafotUnclear].slice(0, 2).map((id) => {
        const comment = tosafot.find((t) => t.id === id)
        const step = steps.find((s) => s.id === (comment?.stepId ?? id))!
        return (
          <StudyRow
            key={id}
            step={step}
            title={comment?.title ?? step.title}
            comment={!!comment}
            action={() => (comment ? goTosafot(id) : go(id))}
          />
        )
      })}
      {!count && <p>אין כרגע קטעים שממתינים להבהרה.</p>}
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
    </section>
  )
}

function Deepen({ state, entry, goTosafot, go, close }: Props & { close: () => void }) {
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
    <Modal title="תוספות וסיכומים" close={close}>
      <div className="dashDeepen">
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
      </div>
    </Modal>
  )
}

export function Account(props: Props) {
  const { personal, settings, edit, learn } = props
  const [deepening, deepen] = useState(false)
  if (personal?.welcome)
    return <Welcome personal={personal} learn={learn} close={personal.dismissWelcome} />
  return (
    <>
      <Sidebar {...props} deepen={() => deepen(true)} />
      <main id="home" className="dashboardHome" tabIndex={-1}>
        <Resume {...props} />
        <div className="dashGrid">
          {personal ? <Pace personal={personal} edit={edit} /> : <GuestPace {...props} />}
          <Tractate {...props} />
          <Notes {...props} />
          <ReviewCard {...props} />
        </div>
        <button className="dashMore" onClick={() => deepen(true)}>
          <Layers aria-hidden="true" />
          תוספות וסיכומים
          <ChevronLeft aria-hidden="true" />
        </button>
      </main>
      {deepening && <Deepen {...props} close={() => deepen(false)} />}
      {personal && settings && <AccountSettings personal={personal} close={() => edit(false)} />}
    </>
  )
}
