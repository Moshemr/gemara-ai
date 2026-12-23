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
} from 'lucide-react'
import '@fontsource-variable/frank-ruhl-libre'
import '@fontsource-variable/heebo'
import { pageName, steps, lessons } from './data/megillah/lessons.ts'
import { Panels, type Panel } from './features/Panels.tsx'
import { Visuals } from './features/Visuals.tsx'
import { Reader } from './features/Reader.tsx'
import { useProgress, type Change } from './utils/state.ts'
import { Share, ShareButton } from './features/Share.tsx'
import { resolveTarget, type Scope } from './utils/sharing.ts'
import './styles/style.css'

const navigation = [
  ['לימוד', BookOpen, null],
  ['מפת המסכת', Map, 'map'],
  ['המחברת שלי', NotebookPen, 'notes'],
  ['חזרה', RotateCcw, 'review'],
] as const
function App() {
  const { state, change: update, error } = useProgress()
  const [incoming, setIncoming] = useState(() => resolveTarget(location.pathname))
  const [sharing, share] = useState<Scope | null>(null)
  const [panel, open] = useState<Panel | null>(
    incoming?.scope === 'lesson' ? 'full' : incoming?.scope === 'daf' ? 'map' : null,
  )
  // Visiting a shared link should not move an existing reader's saved place.
  const change: Change = (patch) => {
    if (incoming && patch.current) {
      history.replaceState(null, '', '/')
      setIncoming(undefined)
    }
    update(patch)
  }
  const [menu, toggle] = useState(false)
  const pos = steps.findIndex((e) => e.id === (incoming?.entry.id ?? state.current))
  const entry = steps[pos],
    { lesson, unit, index, id } = entry
  const last = index === lesson.steps.length - 1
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
    <div className={'app size' + state.size}>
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
              <button onClick={() => open('map')}>מסכת מגילה</button>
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
          </div>
          <button className="secondary whole" onClick={() => open('full')}>
            <ScrollText />
            הסוגיה המלאה
          </button>
        </div>
        <div className="workspace" key={id}>
          <Reader
            entry={entry}
            state={state}
            change={change}
            note={() => open('note')}
            origin={() => open('sources')}
          />
          <aside className="card visual" aria-label="המחשה">
            <Visuals entry={entry} />
          </aside>
        </div>
        <div className="controls">
          <ShareButton onClick={() => share('step')} />
          <button className="secondary prev" disabled={pos === 0} onClick={() => go(steps[pos - 1].id)}>
            <ArrowRight />
            הקודם
          </button>
          <div className="progress">
            <span>
              שלב {index + 1} מתוך {lesson.steps.length}
            </span>
            <div>
              {lesson.steps.map((s, i) => (
                <button
                  key={s.id}
                  title={s.title}
                  aria-label={'שלב ' + (i + 1) + ' · ' + s.title}
                  aria-current={i === index ? 'step' : undefined}
                  data-done={state.done.includes(s.id)}
                  onClick={() => go(s.id)}
                >
                  <span />
                </button>
              ))}
            </div>
          </div>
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
