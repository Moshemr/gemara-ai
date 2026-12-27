import { useEffect, useState } from 'react'
import { brand, dedication, slogan } from './brand.ts'
import { tosafot } from './data/megillah/tosafot.ts'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  NotebookPen,
  Map,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronLeft,
  ScrollText,
  ArrowRight,
  ArrowLeft,
  Check,
  Menu,
  X,
  BookOpenText,
  Waypoints,
  CircleHelp,
  Heart,
  UsersRound,
} from 'lucide-react'
import '@fontsource-variable/frank-ruhl-libre'
import '@fontsource-variable/heebo'
import { pageName, steps, lessons, type Entry } from './data/megillah/lessons.ts'
import { Panels, type Panel } from './features/Panels.tsx'
import { Visuals } from './features/Visuals.tsx'
import { LessonSummary } from './features/Summary.tsx'
import { Reader } from './features/Reader.tsx'
import { useProgress, type Change } from './utils/state.ts'
import { Share } from './features/Share.tsx'
import { Print, PrintButton } from './features/Print.tsx'
import { resolveTarget, type Scope } from './utils/sharing.ts'
import { Concepts } from './features/Concepts.tsx'
import { FlowMap } from './features/StudyFlow.tsx'
import { guideFor } from './data/megillah/dialogue.ts'
import { TractateProgress } from './features/Helpers.tsx'
import './styles/style.css'
import './styles/guide.css'
import './styles/print.css'
import './styles/study.css'
import { Havruta } from './room/Havruta.tsx'
import { invitation } from './room/connection.ts'

const navigation = [
  ['לימוד', BookOpen, null],
  ['מפת המסכת', Map, 'map'],
  ['המחברת שלי', NotebookPen, 'notes'],
  ['חזרה על הלימוד', RotateCcw, 'review'],
] as const
function useCompact() {
  const [query] = useState(() => window.matchMedia('(max-width: 790px)'))
  const [compact, setCompact] = useState(query.matches)
  useEffect(() => {
    function adjust() {
      setCompact(query.matches)
    }
    query.addEventListener('change', adjust)
    return () => query.removeEventListener('change', adjust)
  }, [query])
  return compact
}
function App() {
  const { state, change: update, error } = useProgress()
  const [incoming, setIncoming] = useState(() => resolveTarget(location.pathname))
  const compact = useCompact()
  const [room, setRoom] = useState(invitation)
  useEffect(() => {
    function followInvite() {
      const next = invitation()
      if (next && room === null) {
        open(null)
        toggle(false)
        showPrint(false)
        setRoom(next)
      }
    }
    window.addEventListener('hashchange', followInvite)
    return () => window.removeEventListener('hashchange', followInvite)
  }, [room])
  const [flow, showFlow] = useState(false)
  const [hideLater, toggleLater] = useState(false)
  const [topic, showTopic] = useState<string | null>(null)
  const [reading, setReading] = useState<{ id: string; visit: number }>()
  const [turn, selectTurn] = useState(0)
  const [sharing, share] = useState<{ scope: Scope; entry: Entry } | null>(null)
  const [printing, showPrint] = useState(
    () => location.hash === '#print' && (!incoming || incoming.scope === 'step'),
  )
  const [panel, open] = useState<Panel | null>(
    incoming?.scope === 'lesson' ? 'full' : incoming?.scope === 'daf' ? 'map' : null,
  )
  useEffect(() => {
    if (incoming && incoming.scope !== 'step') return
    function onHashChange() {
      showPrint(location.hash === '#print')
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [incoming])
  // Visiting a shared link should not move an existing reader's saved place.
  const change: Change = (patch) => {
    if (incoming && patch.current) {
      history.replaceState(null, '', '/')
      setIncoming(undefined)
    }
    if (patch.current || patch.mode) {
      selectTurn(0)
      setReading(undefined)
    }
    update(patch)
  }
  const [menu, toggle] = useState(false)
  const pos = steps.findIndex((e) => e.id === (incoming?.entry.id ?? state.current))
  const entry = steps[pos],
    { lesson, unit, index, id } = entry
  const guide = guideFor(entry)
  const active = guide.turns[turn] ? turn : 0
  const mode = state.mode ?? 'guided'
  const last = index === lesson.steps.length - 1
  const endOfDaf =
    entry.ref.split('.')[0].slice(0, -1) !== steps[pos + 1]?.ref.split('.')[0].slice(0, -1)
  function jump(target: string, index: number) {
    showFlow(false)
    if (target !== id) go(target)
    selectTurn(index)
    requestAnimationFrame(() => {
      const node =
        document.querySelector<HTMLElement>('[data-source-part="' + index + '"]') ??
        document.querySelector<HTMLElement>('.passage')
      if (node) node.scrollIntoView({ block: 'center' })
    })
  }
  function go(target: string) {
    open(null)
    change({ current: target })
    window.scrollTo(0, 0)
  }
  function goTosafot(commentId: string) {
    const item = tosafot.find((t) => t.id === commentId)
    if (!item) return
    open(null)
    change({ current: item.stepId, explain: true })
    setReading({ id: commentId, visit: (reading?.visit ?? 0) + 1 })
  }
  function advance() {
    if (!state.done.includes(id)) change({ done: [...state.done, id] })
    if (endOfDaf) open('finish')
    else go(steps[pos + 1].id)
  }
  useEffect(() => {
    if (room !== null) return
    document.title = lesson.title + ' | מגילה ' + pageName(entry.ref) + ' · ' + brand
  }, [entry, room])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') toggle(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [])
  if (room !== null)
    return (
      <Havruta
        id={room}
        entry={entry}
        state={state}
        change={update}
        compact={compact}
        exit={() => {
          history.replaceState(null, '', location.pathname + location.search)
          setRoom(null)
          window.scrollTo(0, 0)
        }}
      />
    )
  return (
    <div className={'app size' + state.size} data-mode={mode}>
      <header>
        <div className="wrap top">
          <button
            className="menu icon"
            aria-expanded={menu}
            aria-label="תפריט"
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <button
            className="brand"
            onClick={() => {
              toggle(false)
              go(id)
            }}
          >
            <img src="/book.svg" alt="" />
            <span className="brandText">
              <span className="brandName">{brand}</span>
              <small>{slogan}</small>
            </span>
          </button>
          <nav aria-label="תפריט ראשי">
            {navigation.map(([name, Icon, target]) => (
              <button
                key={name}
                aria-current={target === null ? 'page' : undefined}
                onClick={() => {
                  toggle(false)
                  target ? open(target) : go(id)
                }}
              >
                <Icon />
                {name}
              </button>
            ))}
            <button onClick={() => toggle(true)}>
              <BookOpenText />
              כלי עזר
            </button>
          </nav>
          <div className="flex utilities">
            <button
              className="icon"
              title="חיפוש בדפים"
              aria-label="חיפוש בדפים"
              onClick={() => {
                toggle(false)
                open('search')
              }}
            >
              <Search />
            </button>
            <i />
            <button
              className="fontButton"
              aria-label="הגדרות תצוגה"
              onClick={() => {
                toggle(false)
                open('settings')
              }}
            >
              <span>
                א<small>א</small>
              </span>{' '}
              <span>תצוגה</span>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      {menu && (
        <div className="sideDrawer" role="dialog" aria-label="תפריט צדדי">
          <div className="drawerBackdrop" onClick={() => toggle(false)} />
          <aside>
            <button className="drawerClose" aria-label="סגירת תפריט" onClick={() => toggle(false)}>
              <X />
            </button>
            <h2>{brand}</h2>
            <p className="drawerSlogan">{slogan}</p>
            <TractateProgress state={state} />
            <nav aria-label="תפריט צדדי">
              <button
                onClick={() => {
                  toggle(false)
                  go(id)
                }}
              >
                <BookOpen aria-hidden="true" /> לימוד
              </button>
              {!document.documentElement.hasAttribute('data-portable') && (
                <button
                  onClick={() => {
                    toggle(false)
                    setRoom('')
                  }}
                >
                  <UsersRound aria-hidden="true" /> חברותא
                </button>
              )}
              <button
                onClick={() => {
                  toggle(false)
                  open('map')
                }}
              >
                <Map aria-hidden="true" /> מפת המסכת
              </button>
              <button
                onClick={() => {
                  toggle(false)
                  open('notes')
                }}
              >
                <NotebookPen aria-hidden="true" /> המחברת שלי
              </button>
              <button
                onClick={() => {
                  toggle(false)
                  open('review')
                }}
              >
                <RotateCcw aria-hidden="true" /> חזרה על הלימוד
              </button>
              <span className="drawerGroup">כלי עזר ללימוד</span>
              <button
                onClick={() => {
                  toggle(false)
                  open('concepts')
                }}
              >
                <ScrollText aria-hidden="true" /> מושגי יסוד
              </button>
              <button
                onClick={() => {
                  toggle(false)
                  open('timeline')
                }}
              >
                <Waypoints aria-hidden="true" /> ציר הזמן
              </button>
            </nav>
          </aside>
        </div>
      )}
      <main className="wrap">
        {error && <p role="alert">אין גישה לאחסון המקומי. השינויים יישמרו רק עד לרענון הדף.</p>}
        <div className="intro">
          <div>
            <div className="breadcrumbs flex">
              <button onClick={() => open('map')} aria-label="מסכת מגילה">
                <span>
                  <span className="tractateLabel">מסכת </span>מגילה
                </span>
              </button>
              <ChevronLeft />
              <button onClick={() => open('page')}>
                דף {pageName(entry.ref)} <ChevronDown />
              </button>
              <i />
              <button onClick={() => open('map')}>
                סוגיה {unit + 1} מתוך {lessons.length}
              </button>
            </div>
            <h1>{lesson.title}</h1>
            {mode === 'guided' && (
              <p className="guideQuestion">
                <CircleHelp aria-label="שאלת הסוגיה" />
                {guide.question}
              </p>
            )}
          </div>
          <div className="introLinks">
            <button className="secondary flowOpen" onClick={() => showFlow(true)}>
              <Waypoints />
              מהלך הסוגיה
            </button>
            <button className="secondary whole" onClick={() => open('full')}>
              <ScrollText />
              הסוגיה המלאה
            </button>
            <PrintButton open={() => showPrint(true)} />
          </div>
        </div>
        <div className="workspace" key={id + mode}>
          <Reader
            key={reading?.visit}
            initialTosafot={reading?.id}
            goTosafot={goTosafot}
            entry={entry}
            state={state}
            change={change}
            note={() => open('note')}
            share={() => share({ scope: 'step', entry })}
            origin={() => open('sources')}
            active={active}
            select={selectTurn}
            more={showTopic}
            compact={compact}
          />
          {!compact && mode !== 'independent' && (
            <aside className="card visual" aria-label="המחשה">
              <Visuals entry={entry} turnIndex={active} compact={false} />
            </aside>
          )}
        </div>
        {last && <LessonSummary lesson={lesson} finish={endOfDaf ? () => open('finish') : undefined} />}
        <div className="controls">
          <button className="secondary prev" disabled={pos === 0} onClick={() => go(steps[pos - 1].id)}>
            <ArrowRight />
            הקודם
          </button>
          <button
            className="progress"
            aria-haspopup="dialog"
            aria-label={'מהלך הסוגיה, שלב ' + (index + 1) + ' מתוך ' + lesson.steps.length}
            onClick={() => showFlow(true)}
          >
            <Waypoints />
            <span>
              שלב {index + 1} מתוך {lesson.steps.length}
            </span>
            <i aria-hidden="true" />
            <b>מהלך הסוגיה</b>
            <ChevronDown />
          </button>
          <button className="primary next" onClick={advance}>
            {endOfDaf ? (
              <>
                סיום הדף
                <Check />
              </>
            ) : (
              <>
                {steps[pos + 1].ref.split('.')[0] !== entry.ref.split('.')[0]
                  ? 'לדף ' + pageName(steps[pos + 1].ref)
                  : last
                    ? 'לסוגיה הבאה'
                    : 'השלב הבא'}
                <ArrowLeft />
              </>
            )}
          </button>
        </div>
      </main>
      <footer className="wrap">
        <p className="dedication">
          <svg aria-hidden="true" width="14" height="19" viewBox="0 0 18 24" fill="none">
            <path
              d="M9 1c.4 3.6-3.9 4.7-3.9 8.2a3.9 3.9 0 0 0 7.8 0C12.9 6 10.5 3 9 1Z"
              fill="#b58236"
            />
            <path d="M9 7c0 1.6-1.6 2.4-1.6 4a1.6 1.6 0 0 0 3.2 0C10.6 9.3 9.6 8 9 7Z" fill="#fff1c4" />
            <path
              d="M9 13v2m-5 0h10l-1 6H5l-1-6Zm-2 7h14"
              stroke="#996728"
              strokeWidth="1.3"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
          <span>{dedication}</span>
        </p>
        <div className="rights">
          <b>כל הזכויות לא שמורות</b>
          <p>
            לזיכוי הרבים, ניתן לשכפל ולהפיץ כמה שיותר{' '}
            <Heart className="rightsHeart" aria-hidden="true" />
          </p>
          <small>
            ההיתר מתייחס לתוכן המקורי של האתר. נוסח הגמרא המנוקד כפוף לרישיון שימוש לא מסחרי במתן קרדיט.
          </small>
        </div>
        <div className="row footerLinks">
          <button onClick={() => open('sources')}>
            <BookOpenText />
            מקורות וקרדיטים
          </button>
          <small>ללימוד בלבד · אין לפסוק הלכה מהביאורים</small>
        </div>
      </footer>
      {topic !== null && (
        <Concepts
          done={state.done}
          turnIndex={active}
          entry={entry}
          initial={topic}
          onJump={go}
          onTimeline={(period) => {
            sessionStorage.setItem('timelineEra', period)
            showTopic(null)
            open('timeline')
          }}
          close={() => showTopic(null)}
        />
      )}
      {flow && (
        <FlowMap
          entry={entry}
          active={active}
          done={state.done}
          hideLater={hideLater}
          toggle={() => toggleLater(!hideLater)}
          jump={jump}
          close={() => showFlow(false)}
        />
      )}
      {printing && (
        <Print
          entry={entry}
          startCustom={location.hash === '#print'}
          close={() => {
            if (location.hash === '#print')
              history.replaceState(null, '', location.pathname + location.search)
            showPrint(false)
          }}
        />
      )}
      {sharing && <Share entry={sharing.entry} initial={sharing.scope} close={() => share(null)} />}
      {panel && (
        <Panels
          key={panel}
          panel={panel}
          goTosafot={goTosafot}
          share={(scope, target = entry) => share({ scope, entry: target })}
          entry={entry}
          open={open}
          state={state}
          change={change}
          error={error}
          go={go}
        />
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
