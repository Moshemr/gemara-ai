import { useEffect, useState } from 'react'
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
} from 'lucide-react'
import '@fontsource-variable/frank-ruhl-libre'
import '@fontsource-variable/heebo'
import { pageName, steps, lessons } from './data/megillah/lessons.ts'
import { Panels, type Panel } from './features/Panels.tsx'
import { Visuals } from './features/Visuals.tsx'
import { Reader } from './features/Reader.tsx'
import { useProgress, type Change } from './utils/state.ts'
import { Share } from './features/Share.tsx'
import { Print, PrintButton } from './features/Print.tsx'
import { resolveTarget, type Scope } from './utils/sharing.ts'
import { Concepts } from './features/Concepts.tsx'
import { FlowMap } from './features/StudyFlow.tsx'
import { guideFor } from './data/megillah/dialogue.ts'
import './styles/style.css'
import './styles/guide.css'
import './styles/print.css'

const navigation = [
  ['לימוד', BookOpen, null],
  ['מפת המסכת', Map, 'map'],
  ['המחברת שלי', NotebookPen, 'notes'],
  ['חזרה', RotateCcw, 'review'],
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
  const [flow, showFlow] = useState(false)
  const [hideLater, toggleLater] = useState(false)
  const [topic, showTopic] = useState<string | null>(null)
  const [turn, selectTurn] = useState(0)
  const [sharing, share] = useState<Scope | null>(null)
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
    if (patch.current || patch.mode) selectTurn(0)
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
  function advance() {
    if (!state.done.includes(id)) change({ done: [...state.done, id] })
    if (pos === steps.length - 1) open('finish')
    else go(steps[pos + 1].id)
  }
  useEffect(() => {
    document.title = lesson.title + ' | מגילה ' + pageName(entry.ref) + ' · גמרא חיה'
  }, [entry])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') toggle(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [])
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
            גמרא חיה
          </button>
          <nav className={menu ? 'visible' : ''} aria-label="תפריט ראשי">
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
          </nav>
          <div className="flex utilities">
            <button
              className="icon"
              title="חיפוש בדף"
              aria-label="חיפוש בדף"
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
      {menu && <div className="backdrop" onClick={() => toggle(false)} />}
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
            entry={entry}
            state={state}
            change={change}
            note={() => open('note')}
            share={() => share('step')}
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
            {pos === steps.length - 1 ? (
              <>
                סיום הדף
                <Check />
              </>
            ) : (
              <>
                {last ? 'לסוגיה הבאה' : 'השלב הבא'}
                <ArrowLeft />
              </>
            )}
          </button>
        </div>
      </main>
      <footer className="wrap row">
        <button onClick={() => open('sources')}>
          <BookOpenText />
          מקורות וקרדיטים
        </button>
        <small>ללימוד בלבד · אין לפסוק הלכה מהביאורים</small>
      </footer>
      {topic !== null && (
        <Concepts
          done={state.done}
          turnIndex={active}
          entry={entry}
          initial={topic}
          onJump={go}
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
      {sharing && <Share entry={entry} initial={sharing} close={() => share(null)} />}
      {panel && (
        <Panels
          key={panel}
          panel={panel}
          share={share}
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
