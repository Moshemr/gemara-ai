import { Suspense, startTransition, use, useEffect, useRef, useState } from 'react'
import { brand, slogan } from './brand.ts'
import { studyPath } from './urls.ts'
import { tosafot } from './data/megillah/tosafot.ts'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Ellipsis,
  ArchiveRestore,
  CheckCircle2,
  Printer,
  Settings,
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
  UsersRound,
  UserRound,
} from 'lucide-react'
import '@fontsource-variable/frank-ruhl-libre'
import '@fontsource-variable/heebo'
import './fonts/numerals.css'
import { pageName, steps, lessons, type Entry } from './data/megillah/lessons.ts'
import type { Panel } from './features/Panels.tsx'
import { useProgress, toggle as flip, isStep, startedKey, type Change } from './utils/state.ts'
import { resolveTarget, type Scope } from './utils/sharing.ts'
import { TractateProgress } from './features/TractateProgress.tsx'
// Keep the original cascade stable regardless of the order in which routes load.
import './styles/notebook.css'
import './styles/review.css'
import './styles/helpers.css'
import './styles/concepts.css'
import './styles/conceptSheets.css'
import './styles/visuals.css'
import './styles/five.css'
import './styles/tosafot.css'
import './styles/style.css'
import './styles/guide.css'
import './styles/print.css'
import './styles/study.css'
import './room/study.css'
import './room/recap.css'
import './room/room.css'
import { invitation } from './room/connection.ts'

import { Home } from './features/Home.tsx'
import { Install, InstallButton } from './features/Install.tsx'
import { PanelNavigation } from './components/ui.tsx'
import { ProfileAvatar } from './components/ProfileAvatar.tsx'
import './styles/lessonApp.css'
import './styles/shell.css'
import './styles/account.css'
import './styles/signIn.css'
import { useAccount } from './account/useAccount.ts'
import './styles/footer.css'
import { StudyFooter } from './components/StudyFooter.tsx'

// React's use() must receive the same promise when a suspended render retries.
// The service worker also stores these chunks for offline navigation.
function deferred<T>(load: () => Promise<T>) {
  let pending: Promise<T | null> | undefined
  return () => (pending ??= load().catch(() => null))
}
const studyTools = deferred(() => import('./features/StudyTools.ts'))
const accountTools = deferred(() => import('./features/Account.tsx'))
const mergeTools = deferred(() => import('./features/MergePreview.tsx'))
const signInTools = deferred(() => import('./features/SignIn.tsx'))
const groupTools = deferred(() => import('./room/Havruta.tsx'))

const portable = document.documentElement.hasAttribute('data-portable')
const routePanel = () => {
  const path = location.hash.slice(1).split('/')[0]
  return (
    [
      'map',
      'notes',
      'backup',
      'review',
      'unclear',
      'timeline',
      'concepts',
      'settings',
      'search',
      'full',
      'page',
      'sources',
      'finish',
    ] as Panel[]
  ).find((p) => p === path)
}
function hasStarted() {
  try {
    return localStorage.getItem(startedKey) === 'yes'
  } catch {
    return false
  }
}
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
  const guest = useProgress()
  const { current, enabled, message, loading } = useAccount(portable)
  const { state, change: update, error } = current ?? guest
  const [signing, signIn] = useState(false)
  const [settings, edit] = useState(false)
  const [localHome, showLocalHome] = useState(!portable && location.hash === '#personal')
  const [hint, showHint] = useState(false)
  useEffect(() => {
    if (!enabled || current || !state.done.length) return
    try {
      if (!localStorage.getItem('gemara.loginHint')) {
        localStorage.setItem('gemara.loginHint', 'yes')
        showHint(true)
      }
    } catch {
      /* No persistent hint in private mode. */
    }
  }, [enabled, !!current, state.done.length])
  const [incoming, setIncoming] = useState(() => resolveTarget(location.pathname))
  const compact = useCompact()
  const [room, setRoom] = useState(invitation)
  useEffect(() => {
    function followInvite() {
      const next = invitation()
      if (next && room === null) {
        setPanel(null)
        toggle(false)
        showPrint(false)
        startTransition(() => setRoom(next))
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
  const [panel, setPanel] = useState<Panel | null>(
    routePanel() ?? (incoming?.scope === 'lesson' ? 'full' : incoming?.scope === 'daf' ? 'map' : null),
  )
  useEffect(() => {
    if (incoming && incoming.scope !== 'step') return
    function onHashChange() {
      showPrint(location.hash === '#print')
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [incoming])
  const [home, setHome] = useState(
    () =>
      !incoming &&
      !location.hash.startsWith('#study') &&
      location.hash !== '#print' &&
      !invitation() &&
      !history.state?.study,
  )
  const [opened, setOpened] = useState(hasStarted)
  const started =
    opened ||
    state.current !== steps[0].id ||
    !!(state.done.length || state.tosafotDone.length || state.manualDafim.length)
  const [visited, visit] = useState(!home)
  const [era, setEra] = useState<string>()
  const lastStudyScroll = useRef(0)
  // Ignore positions from before a reset even when navigating back after a reload.
  const studyEpoch = useRef(history.state?.studyEpoch ?? 0)
  const drawer = useRef<HTMLDialogElement>(null)
  const touch = useRef(0)
  const [menu, toggle] = useState(false)
  useEffect(() => {
    if (!menu) return
    const node = drawer.current!
    node.showModal()
    return () => node.close()
  }, [menu])
  function saveRoute() {
    history.replaceState(
      {
        ...history.state,
        studyEpoch: studyEpoch.current,
        study: !home,
        position: state.current,
        turn,
        y: scrollY,
        panelY: document.querySelector('.appPanel[open]')?.scrollTop,
      },
      '',
    )
    if (!home && !panel) lastStudyScroll.current = scrollY
  }
  function writeRoute(hash: string, study: boolean, position: string, replace = false) {
    const path =
      incoming && (!study || (hash === '#study' && position !== state.current))
        ? studyPath
        : location.pathname
    const destination = (portable ? '' : path + location.search) + hash
    if (
      path === location.pathname &&
      location.hash === hash &&
      !replace &&
      position === history.state?.position
    )
      return
    saveRoute()
    const panelOrigin =
      !replace && !panel && hash !== '#study' && hash !== '' ? location.hash || '#home' : undefined
    history[replace ? 'replaceState' : 'pushState'](
      {
        study,
        localHome,
        position,
        panelOrigin,
        turn: position === state.current ? turn : 0,
        studyEpoch: studyEpoch.current,
      },
      '',
      destination || location.pathname,
    )
  }
  function guestView(show: boolean) {
    writeRoute(show ? '#personal' : '', false, state.current)
    showLocalHome(show)
    setHome(true)
    setIncoming(undefined)
    window.scrollTo(0, 0)
  }
  function open(value: Panel | null) {
    toggle(false)
    if (value === 'timeline') setEra(undefined)
    if (value !== null && value !== 'note') writeRoute('#' + value, !home, state.current)
    if (!value && routePanel()) {
      if (
        history.state?.panelOrigin === (home ? (localHome ? '#personal' : '#home') : '#study') &&
        history.state?.position === state.current
      ) {
        history.back()
      } else writeRoute(home ? '' : '#study', !home, state.current, true)
    }
    startTransition(() => setPanel(value))
  }
  function learn() {
    toggle(false)
    setPanel(null)
    if (!home) {
      if (panel) open(null)
      return
    }
    writeRoute('#study', true, state.current, !!panel)
    // Leave the current screen in place while the first reader chunk is arriving.
    startTransition(() => {
      setHome(false)
      visit(true)
    })
    requestAnimationFrame(() => window.scrollTo(0, lastStudyScroll.current))
  }
  function toHome() {
    setPanel(null)
    toggle(false)
    if (!home || panel)
      writeRoute(localHome && !current ? '#personal' : '', false, state.current, !!panel)
    setHome(true)
    setIncoming(undefined)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (home || incoming || room !== null) return
    setOpened(true)
    try {
      localStorage.setItem(startedKey, 'yes')
    } catch {
      /* private mode */
    }
  }, [home, incoming, room])
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== startedKey) return
      setOpened(event.newValue === 'yes')
      if (event.newValue === null) {
        studyEpoch.current++
        lastStudyScroll.current = 0
        history.replaceState(
          { ...history.state, studyEpoch: studyEpoch.current, position: steps[0].id },
          '',
        )
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => {
    if (room !== null) return
    function restore() {
      if (invitation()) return
      if (history.state?.position && (history.state.studyEpoch ?? 0) !== studyEpoch.current) {
        history.replaceState({ studyEpoch: studyEpoch.current }, '', portable ? '#home' : studyPath)
      }
      const snapshot = history.state
      const shared = resolveTarget(location.pathname)
      const target = routePanel()
      const view =
        !!shared ||
        location.hash === '#study' ||
        location.hash === '#print' ||
        (!!target && !!snapshot?.study)
      setHome(!view)
      showLocalHome(!portable && (location.hash === '#personal' || !!(target && snapshot?.localHome)))
      signIn(false)
      edit(false)
      if (view) visit(true)
      setIncoming(shared)
      setPanel(target ?? (shared?.scope === 'lesson' ? 'full' : shared?.scope === 'daf' ? 'map' : null))
      showFlow(false)
      showTopic(null)
      share(null)
      toggle(false)
      showPrint(location.hash === '#print')
      if (view && isStep(snapshot?.position) && !shared && snapshot.position !== state.current) {
        update({ current: snapshot.position })
        setReading(undefined)
      }
      if (typeof snapshot?.turn === 'number') selectTurn(snapshot.turn)
      requestAnimationFrame(() => {
        window.scrollTo(0, snapshot?.y ?? 0)
        const body = document.querySelector('.appPanel[open]')
        if (body && typeof snapshot?.panelY === 'number') body.scrollTop = snapshot.panelY
      })
    }
    history.scrollRestoration = 'manual'
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [room, state.current])
  // Visiting a shared link should not move an existing reader's saved place.
  const change: Change = (patch, action) => {
    const saved = update(patch, action)
    if (action && !saved) return false
    if (action === 'reset') {
      setOpened(false)
      setHome(true)
      setIncoming(undefined)
      lastStudyScroll.current = 0
      history.replaceState(
        { study: false, position: steps[0].id, studyEpoch: ++studyEpoch.current },
        '',
        (portable ? '' : studyPath) + '#' + panel,
      )
      window.scrollTo(0, 0)
    } else if (incoming && patch.current) {
      history.replaceState({ study: true, position: patch.current }, '', studyPath + '#study')
      setIncoming(undefined)
    }
    if (action === 'reset' || patch.current || patch.mode) {
      selectTurn(0)
      setReading(undefined)
    }
    return saved
  }

  change.account = !!current
  const dashboard = home && (!!current || localHome)
  const pending = current?.personal.merge
  const merge = pending ? use(mergeTools()) : null
  const account = dashboard && !pending ? use(accountTools()) : null
  const sign = signing ? use(signInTools()) : null
  const pos = steps.findIndex((e) => e.id === (incoming?.entry.id ?? state.current))
  const entry = steps[pos],
    { lesson, unit, index, id } = entry
  const needsStudy = room === null && (visited || !!panel || printing || !!sharing)
  const study = needsStudy ? use(studyTools()) : null
  const group = room !== null ? use(groupTools()) : null
  const guide = study?.guideFor(entry)
  const active = guide?.turns[turn] ? turn : 0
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
    if (incoming) setIncoming(undefined)
    writeRoute('#study', true, target)
    setPanel(null)
    setHome(false)
    visit(true)
    lastStudyScroll.current = 0
    change({ current: target })
    window.scrollTo(0, 0)
  }
  function goTosafot(commentId: string) {
    const item = tosafot.find((t) => t.id === commentId)
    if (!item) return
    go(item.stepId)
    change({ explain: true })
    setReading({ id: commentId, visit: (reading?.visit ?? 0) + 1 })
  }
  function advance() {
    if (endOfDaf) open('finish')
    else go(steps[pos + 1].id)
  }
  useEffect(() => {
    if (room !== null) return
    document.title = home
      ? brand + ' · מסכת מגילה'
      : lesson.title + ' | מגילה ' + pageName(entry.ref) + ' · ' + brand
  }, [entry, room, home])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') toggle(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [])
  if (loading)
    return (
      <main className="studyLoading" role="status">
        פותחים את האזור האישי…
      </main>
    )
  if (pending && merge) return <merge.MergePreview merge={pending} profile={current.personal.profile} />
  if ((pending && !merge) || (needsStudy && !study) || (room !== null && !group)) {
    return (
      <main className="studyLoading" role="alert">
        <p>טעינת הלימוד נכשלה. בדקו את החיבור ונסו שוב.</p>
        <button className="secondary" onClick={() => location.reload()}>
          ניסיון חוזר
        </button>
      </main>
    )
  }
  if (room !== null && group)
    return (
      <group.Havruta
        id={room}
        entry={entry}
        state={state}
        change={update}
        compact={compact}
        exit={() => {
          history.replaceState(
            { study: !home },
            '',
            location.pathname + location.search + (home ? '' : '#study'),
          )
          setRoom(null)
          requestAnimationFrame(() => window.scrollTo(0, home ? 0 : lastStudyScroll.current))
        }}
      />
    )
  function roomStart() {
    if (!home) lastStudyScroll.current = scrollY
    toggle(false)
    setPanel(null)
    startTransition(() => setRoom(navigator.onLine ? '' : 'offline'))
  }
  const bottom = compact && (
    <nav className="bottomNav" aria-label="ניווט תחתון">
      <button
        aria-current={!panel && !dashboard ? 'page' : undefined}
        onClick={() => (panel ? learn() : home ? learn() : toHome())}
      >
        <BookOpen />
        לימוד
      </button>
      <button aria-current={panel === 'map' ? 'page' : undefined} onClick={() => open('map')}>
        <Map />
        מפה
      </button>
      {!portable && (
        <button onClick={roomStart}>
          <UsersRound />
          חברותא
        </button>
      )}
      <button
        aria-current={
          panel === 'notes' || panel === 'review' || panel === 'unclear' ? 'page' : undefined
        }
        onClick={() => open('notes')}
      >
        <NotebookPen />
        מחברת
      </button>
      <button
        aria-current={panel === 'timeline' || panel === 'concepts' ? 'page' : undefined}
        onClick={() => {
          if (panel) {
            writeRoute(home ? '' : '#study', !home, state.current, true)
            setPanel(null)
          }
          toggle(true)
        }}
      >
        <Ellipsis />
        עוד
      </button>
    </nav>
  )
  return (
    <div className={'app size' + state.size + (home ? ' homeApp' : ' studyApp')} data-mode={mode}>
      <a
        className="skipLink"
        href={home ? '#home' : '#study'}
        onClick={(e) => {
          e.preventDefault()
          document.getElementById(home ? 'home' : 'study')?.focus()
        }}
      >
        דילוג לתוכן
      </a>
      {dashboard ? (
        compact && (
          <header className="dashboardHeader">
            <div className="dashboardLogo">
              <img src="/learn/book.svg" alt="" />
              <div>
                <b>{brand}</b>
                <small>{slogan}</small>
              </div>
            </div>
            {current ? (
              <button aria-label="הגדרות החשבון" onClick={() => edit(true)}>
                <ProfileAvatar profile={current.personal.profile} />
                <Settings aria-hidden="true" />
              </button>
            ) : (
              <button onClick={() => guestView(false)}>
                <ArrowRight aria-hidden="true" />
                דף הבית
              </button>
            )}
          </header>
        )
      ) : (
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
                toHome()
              }}
            >
              <img src="/learn/book.svg" alt="" />
              <span className="brandText">
                <span className="brandName">{brand}</span>
                <small>{home ? 'תלמוד בבלי · מסכת מגילה' : slogan}</small>
              </span>
            </button>
            <nav aria-label="תפריט ראשי">
              {navigation.map(([name, Icon, target]) => (
                <button
                  key={name}
                  aria-current={target === null ? 'page' : undefined}
                  onClick={() => {
                    toggle(false)
                    target ? open(target) : learn()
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
              {!portable && (enabled || home) && (
                <button
                  className="accountButton"
                  aria-label={current ? 'האזור האישי' : enabled ? 'התחברות' : 'הלימוד שלי'}
                  onClick={() =>
                    current ? toHome() : enabled ? startTransition(() => signIn(true)) : guestView(true)
                  }
                >
                  <UserRound aria-hidden="true" />
                  <span>{current ? 'האזור האישי' : enabled ? 'התחברות' : 'הלימוד שלי'}</span>
                </button>
              )}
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
                <span aria-hidden="true" className="fontGlyph">
                  <small />
                </span>{' '}
                <span>תצוגה</span>
                <ChevronDown />
              </button>
            </div>
          </div>
        </header>
      )}
      {menu && (
        <dialog
          ref={drawer}
          className="sideDrawer"
          aria-label="תפריט צדדי"
          onCancel={() => toggle(false)}
          onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (e.changedTouches[0].clientX - touch.current > 85) toggle(false)
          }}
        >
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
                  learn()
                }}
              >
                <BookOpen aria-hidden="true" /> לימוד
              </button>
              {!document.documentElement.hasAttribute('data-portable') && (
                <button
                  onClick={() => {
                    toggle(false)
                    roomStart()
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
              <button
                onClick={() => {
                  toggle(false)
                  startTransition(() => showPrint(true))
                }}
              >
                <Printer />
                הדפסה לשבת
              </button>
              <button onClick={() => open('backup')}>
                <ArchiveRestore />
                גיבוי ושחזור
              </button>
              <button onClick={() => open('settings')}>
                <Settings />
                הגדרות תצוגה
              </button>
              <InstallButton />
            </nav>
          </aside>
        </dialog>
      )}
      <Install
        completed={state.done.length}
        safe={home && !dashboard && !signing && !menu && !panel && !printing && !sharing}
      />
      {sign && (
        <sign.SignIn
          close={() => signIn(false)}
          guest={() => {
            signIn(false)
            if (home) guestView(true)
          }}
        />
      )}
      {((signing && !sign) || (dashboard && !account)) && (
        <p className="syncNotice" role="alert">
          הטעינה נכשלה. בדקו את החיבור ורעננו את הדף.
        </p>
      )}
      {(message || (!dashboard && current?.personal.syncStatus)) && (
        <p className="syncNotice" role="status">
          {message || current?.personal.syncStatus}
        </p>
      )}
      {home && !dashboard && hint && (
        <div className="syncNotice">
          <button onClick={() => startTransition(() => signIn(true))}>
            התחברו כדי שההתקדמות תישמר בכל מכשיר
          </button>
          <button aria-label="הסתרת הצעת התחברות" onClick={() => showHint(false)}>
            <X />
          </button>
        </div>
      )}
      {dashboard && account && (
        <account.Account
          personal={current?.personal}
          guestHome={() => guestView(false)}
          storageError={error}
          settings={settings}
          edit={edit}
          more={() => toggle(true)}
          havruta={roomStart}
          state={state}
          change={change}
          entry={entry}
          learn={learn}
          open={open}
          go={go}
          goTosafot={goTosafot}
        />
      )}
      {home && !dashboard && (
        <Home
          storageError={error}
          state={state}
          entry={entry}
          started={started}
          learn={learn}
          open={open}
        />
      )}
      {study && visited && guide && (
        <main id="study" tabIndex={-1} hidden={home} className="wrap">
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
              <study.PrintButton open={() => showPrint(true)} />
            </div>
          </div>
          <div className="stepRow" aria-live="polite">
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
            <progress aria-label="מיקום בסוגיה" max={lesson.steps.length} value={index + 1} />
          </div>
          <div className="workspace" key={id + mode}>
            <study.Reader
              visible={!home && !panel && !menu && !printing && !sharing && !flow && topic === null}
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
                <study.Visuals entry={entry} turnIndex={active} compact={false} />
              </aside>
            )}
          </div>
          <study.MarkScope entry={entry} state={state} change={change} />
          {last && (
            <study.LessonSummary lesson={lesson} finish={endOfDaf ? () => open('finish') : undefined} />
          )}
          <div className="controls">
            <button
              className="secondary prev"
              disabled={pos === 0}
              onClick={() => go(steps[pos - 1].id)}
            >
              <ArrowRight />
              הקודם
            </button>
            <button
              className="markDone"
              aria-pressed={state.done.includes(id)}
              aria-label="הושלם"
              title="סימון השלב כנלמד או ביטול הסימון"
              onClick={() => change({ done: flip(state.done, id) })}
            >
              <CheckCircle2 />
              הושלם
            </button>
            <div className="studyReview">
              <study.UnclearButton id={id} state={state} change={change} />
            </div>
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
                      : 'לשלב הבא'}
                  <ArrowLeft />
                </>
              )}
            </button>
          </div>
        </main>
      )}
      {!panel && !menu && bottom}
      <StudyFooter passage={home ? undefined : entry.ref} showSources={() => open('sources')} />
      {study && topic !== null && (
        <study.Concepts
          done={state.done}
          turnIndex={active}
          entry={entry}
          initial={topic}
          onJump={go}
          onTimeline={(period) => {
            showTopic(null)
            open('timeline')
            setEra(period)
          }}
          close={() => showTopic(null)}
        />
      )}
      {study && flow && (
        <study.FlowMap
          entry={entry}
          active={active}
          done={state.done}
          hideLater={hideLater}
          toggle={() => toggleLater(!hideLater)}
          jump={jump}
          close={() => showFlow(false)}
        />
      )}
      {study && printing && (
        <study.Print
          entry={entry}
          startCustom={location.hash === '#print'}
          close={() => {
            if (location.hash === '#print')
              history.replaceState(null, '', location.pathname + location.search)
            showPrint(false)
          }}
        />
      )}
      {study && sharing && (
        <study.Share entry={sharing.entry} initial={sharing.scope} close={() => share(null)} />
      )}
      {study && guide && panel && (
        <PanelNavigation.Provider value={bottom}>
          <study.Panels
            timelineEra={era ?? study.topicFor(entry, guide.turns[active]?.speaker, active)?.period}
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
        </PanelNavigation.Provider>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <Suspense
    fallback={
      <div className="studyLoading" role="status">
        טוענים את הלימוד…
      </div>
    }
  >
    <App />
  </Suspense>,
)
