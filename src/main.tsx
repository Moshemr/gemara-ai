import { Suspense, startTransition, use, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { brand, slogan, studyDescription, studyMetadata } from './brand.ts'
import { studyPath } from './urls.ts'
import { steps, lessons, tosafot } from './data/megillah/directory.ts'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Ellipsis,
  CheckCircle2,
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
  Maximize,
  BookOpenText,
  Waypoints,
  CircleHelp,
  UsersRound,
  UserRound,
} from 'lucide-react'
import '@fontsource-variable/frank-ruhl-libre'
import '@fontsource-variable/heebo'
import './fonts/numerals.css'
import { pageName } from './data/megillah/folio.ts'
import type { Entry } from './data/megillah/lessons.ts'
import type { Panel } from './features/Panels.tsx'
import {
  useProgress,
  toggle as flip,
  isStep,
  startedKey,
  storageKey,
  type Change,
} from './utils/state.ts'
import type { Scope } from './utils/sharing.ts'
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
import { invitation, restore as restoreRoom } from './room/connection.ts'

import { GuestSync, Home } from './features/Home.tsx'
import { Install } from './features/Install.tsx'
import { MainNavigation, SitePage, MorePage } from './components/SiteNavigation.tsx'
import { isPage, migrateHash, pageHash, pageTitles, readPanel, type Page } from './navigation.ts'
import './styles/account-home.css'
import { StudyBoundary, StudyLoading, StudyRecovery } from './components/StudyRecovery.tsx'
import './styles/lessonApp.css'
import './styles/shell.css'
import './styles/account.css'
import './styles/signIn.css'
import { useAccount } from './account/useAccount.ts'
import './styles/footer.css'
import { useLearning, learning } from './learning.ts'
import { setupCookieControls } from './cookieControls.ts'
import './styles/pages.css'
import './styles/focus.css'
import './styles/focusArt.css'
import './styles/focusNote.css'
import { useStudyFocus } from './features/useStudyFocus.ts'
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
// Focus keeps even a shared URL unchanged. After a deliberate step change,
// reloading that history entry should resume study, not replay the invitation.
const sharedLink = location.pathname.startsWith('/s/megillah/') ? import('./utils/sharing.ts') : null
// Retain the public reading material when React takes over. History may later
// return to this address, including after a visit to a personal screen.
const reference = document.querySelector<HTMLDetailsElement>('#study-reference')
function attachReference(slot: HTMLDivElement | null) {
  if (!slot || !reference) return
  const heading = reference.querySelector('h1')
  if (heading) {
    const title = document.createElement('h2')
    title.className = 'referenceHeading'
    title.append(...heading.childNodes)
    heading.replaceWith(title)
  }
  reference.open = false
  slot.append(reference)
}
migrateHash()
const routePanel = () => readPanel(location.hash)
const roomRoute = () => !portable && (!!invitation() || location.hash === '#havruta')
type Activity = { id: string; count: number; status: string; pending: number; ended: boolean }
function initialRoom() {
  if (portable) return null
  const id = history.state?.roomId
  return invitation() ?? (typeof id === 'string' && restoreRoom(id) ? id : roomRoute() ? '' : null)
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
const pageDescriptions: Partial<Record<Page, string>> = {
  map: `מפת מסכת מגילה ב״${brand}״. בוחרים דף ללימוד ועוקבים אחרי ההתקדמות במסכת.`,
  notes: `במחברת האישית של ״${brand}״ אפשר לשמור הערות וסימניות ולחזור לקטעים שסימנתם.`,
  concepts: `מושגי יסוד במסכת מגילה עם הגדרות ודוגמאות מתוך הסוגיות ב״${brand}״.`,
  timeline: `ציר הזמן של ״${brand}״ מציג את חכמי הגמרא ואת התקופות שבהן פעלו.`,
}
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
  const { current, enabled, message, loading, learningEnabled } = useAccount(portable)
  const { state, change: apply, error } = current ?? guest
  const update: Change = current
    ? apply
    : (patch, action) => {
        const saved = apply(patch, action)
        if (!action && patch.done?.some((id) => !state.done.includes(id))) learning.guestSession()
        return saved
      }
  const [signing, signIn] = useState(false)

  const [localHome, showLocalHome] = useState(!portable && location.hash === '#personal')
  const links = sharedLink ? use(sharedLink) : null
  const sharedEntry = () =>
    history.state?.continuedStudy ? undefined : links?.resolveTarget(location.pathname)
  const [incoming, setIncoming] = useState(sharedEntry)
  const compact = useCompact()
  const [room, setRoom] = useState(initialRoom)
  const [inRoom, showRoom] = useState(roomRoute)
  const [activity, setActivity] = useState<Activity | null>(null)
  const roomId = activity?.id ?? (room || undefined)
  // A page may predate joining the room. Persist only the public invitation ID,
  // never credentials, so a reload of that history entry can resume this tab.
  useEffect(() => {
    if (activity && history.state?.roomId !== activity.id)
      history.replaceState({ ...history.state, roomId: activity.id }, '')
  }, [activity, inRoom])
  const roomHash = roomId ? '#havruta=' + roomId : '#havruta'
  const [flow, showFlow] = useState(false)
  const [hideLater, toggleLater] = useState(false)
  const [topic, showTopic] = useState<string | null>(null)
  const [reading, setReading] = useState<{ id: string; visit: number }>()
  const [layer, setLayer] = useState<{ id: string; tab: number }>()
  const [turn, selectTurn] = useState(0)
  const [sharing, share] = useState<{ scope: Scope; entry: Entry } | null>(null)
  const [panel, setPanel] = useState<Panel | null>(
    routePanel() ?? (incoming?.scope === 'lesson' ? 'full' : incoming?.scope === 'daf' ? 'map' : null),
  )
  const [home, setHome] = useState(
    () =>
      !incoming &&
      !location.hash.startsWith('#study') &&
      routePanel() !== 'print' &&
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
  const importEpoch = useRef(history.state?.importEpoch ?? 0)
  const studyEpoch = useRef(history.state?.studyEpoch ?? 0)
  const page = isPage(panel) ? panel : null
  const studyScreen = !home && !inRoom && !page
  const scrollTarget = useRef<number | undefined>(history.state?.y)
  function saveRoute() {
    history.replaceState(
      {
        ...history.state,
        importEpoch: importEpoch.current,
        studyEpoch: studyEpoch.current,
        study: !home,
        position: state.current,
        turn,
        y: scrollY,
        roomId,
      },
      '',
    )
    if (studyScreen && !panel) lastStudyScroll.current = scrollY
  }
  function writeRoute(hash: string, study: boolean, position: string, replace = false) {
    scrollTarget.current = 0
    const toRoom = hash.startsWith('#havruta')
    showRoom(toRoom)
    if (!toRoom && !activity && !roomId) setRoom(null)
    const path =
      history.state?.continuedStudy ||
      (incoming && (!study || (hash === '#study' && position !== state.current) || toRoom))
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
    history[replace ? 'replaceState' : 'pushState'](
      {
        study,
        localHome,
        position,
        importEpoch: importEpoch.current,
        roomId,
        fromSite: !replace,
        turn: position === state.current ? turn : 0,
        studyEpoch: studyEpoch.current,
      },
      '',
      destination || location.pathname,
    )
  }
  function guestView(show: boolean) {
    writeRoute(show ? '#personal' : '', false, state.current)
    setPanel(null)
    showLocalHome(show)
    setHome(true)
    setIncoming(undefined)
    window.scrollTo(0, 0)
  }
  function open(value: Panel | null, name = '') {
    if (value === panel && !inRoom && value && location.hash === pageHash(value, name)) {
      window.scrollTo(0, 0)
      return
    }
    if (value === 'timeline') setEra(undefined)
    if (value !== null && value !== 'note') writeRoute(pageHash(value, name), !home, state.current)
    if (!value && routePanel()) {
      if (history.state?.fromSite) {
        history.back()
        return
      }
      writeRoute(
        home ? (localHome ? '#personal' : '') : incoming ? '' : '#study',
        !home,
        state.current,
        true,
      )
    }
    startTransition(() => setPanel(value))
  }
  function learn() {
    if (studyScreen && !panel) return
    writeRoute('#study', true, state.current)
    scrollTarget.current = lastStudyScroll.current
    startTransition(() => {
      setPanel(null)
      setHome(false)
      visit(true)
    })
  }
  function toHome() {
    if (!home || panel || inRoom)
      writeRoute(localHome && !current ? '#personal' : '', false, state.current)
    setPanel(null)
    setHome(true)
    setIncoming(undefined)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (!studyScreen || incoming) return
    setOpened(true)
    try {
      localStorage.setItem(startedKey, 'yes')
    } catch {
      /* private mode */
    }
  }, [studyScreen, incoming])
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
    function restore() {
      migrateHash()
      if (history.state?.position && (history.state.studyEpoch ?? 0) !== studyEpoch.current) {
        history.replaceState({ studyEpoch: studyEpoch.current }, '', portable ? '#home' : studyPath)
      }
      const snapshot = history.state
      const enteringRoom = roomRoute()
      if (enteringRoom) {
        if (room === null || !activity) setRoom(invitation() ?? '')
        else if (roomId && invitation() !== roomId) history.replaceState(snapshot, '', roomHash)
      } else if (!activity && !roomId) setRoom(null)
      showRoom(enteringRoom)
      scrollTarget.current = snapshot?.y ?? 0
      const shared = sharedEntry()
      const target = routePanel()
      const view =
        !!shared ||
        !!snapshot?.continuedStudy ||
        location.hash === '#study' ||
        target === 'print' ||
        (!!target && !!snapshot?.study)
      setHome(!view)
      showLocalHome(!portable && (location.hash === '#personal' || !!(target && snapshot?.localHome)))
      signIn(false)

      if (view) visit(true)
      setIncoming(shared)
      setPanel(target ?? (shared?.scope === 'lesson' ? 'full' : shared?.scope === 'daf' ? 'map' : null))
      showFlow(false)
      showTopic(null)
      share(null)
      if (
        !target &&
        !enteringRoom &&
        view &&
        (snapshot?.importEpoch ?? 0) === importEpoch.current &&
        isStep(snapshot?.position) &&
        !shared &&
        snapshot.position !== state.current
      ) {
        update({ current: snapshot.position })
        setLayer(undefined)
        setReading(undefined)
      }
      if (typeof snapshot?.turn === 'number') selectTurn(snapshot.turn)
      if (target === panel && target === 'notes')
        requestAnimationFrame(() => window.scrollTo(0, snapshot?.y ?? 0))
      if (activity && !snapshot?.roomId)
        history.replaceState({ ...history.state, roomId: activity.id }, '')
    }
    history.scrollRestoration = 'manual'
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [room, activity, panel, state.current])
  // Visiting a shared link should not move an existing reader's saved place.
  const change: Change = (patch, action) => {
    const saved = update(patch, action)
    if (action && !saved) return false
    if (action === 'import') {
      history.replaceState(
        { ...history.state, importEpoch: ++importEpoch.current, position: patch.current },
        '',
      )
    }
    if (action === 'reset') {
      setOpened(false)
      setHome(true)
      setIncoming(undefined)
      lastStudyScroll.current = 0
      history.replaceState(
        { study: false, position: steps[0].id, studyEpoch: ++studyEpoch.current },
        '',
        (portable ? '' : studyPath) + (panel ? pageHash(panel) : ''),
      )
      window.scrollTo(0, 0)
    } else if (incoming && patch.current) {
      if (!focus.active)
        history.replaceState({ study: true, position: patch.current }, '', studyPath + '#study')
      setIncoming(undefined)
    }
    if (action === 'reset' || patch.current || patch.mode) {
      selectTurn(0)
      setLayer(undefined)
      setReading(undefined)
    }
    return saved
  }

  change.account = !!current
  change.owner = current?.change
  const dashboard = home && !page && !inRoom && (!!current || localHome)
  const landing = home && !page && !dashboard && !inRoom
  const activePage: Page | 'home' | 'study' | 'room' = inRoom
    ? 'room'
    : (page ?? (home ? 'home' : 'study'))
  const pending = current?.personal.merge
  const merge = pending ? use(mergeTools()) : null
  const account =
    (dashboard || page === 'account' || page === 'deepen') && !pending ? use(accountTools()) : null
  const sign = signing ? use(signInTools()) : null
  const pos = steps.findIndex((e) => e.id === (incoming?.entry.id ?? state.current))
  const position = steps[pos]
  const { lesson, unit, index, id } = position
  const needsStudy = visited || (!!panel && !['account', 'more', 'deepen'].includes(panel)) || !!sharing
  const study = needsStudy ? use(studyTools()) : null
  const group = room !== null ? use(groupTools()) : null
  const entry = study?.steps[pos]
  const guide = entry && study?.guideFor(entry)
  const active = guide?.turns[turn] ? turn : 0
  const scope = storageKey + (current ? '.account.' + current.personal.profile.userId : '.guest')
  const focus = useStudyFocus(scope, id, active)
  const tab = layer?.id === id ? layer.tab : reading ? 2 : 0
  const onTabChange = (tab: number) => setLayer({ id, tab })
  function rememberTosafot(comment: string) {
    setReading({ id: comment, visit: reading?.visit ?? 0 })
  }
  function enterFocus() {
    const comment = document.querySelector<HTMLElement>('.reader .tosafotCard[data-open="true"]')
      ?.dataset.comment
    if (comment) rememberTosafot(comment)
    focus.enter()
  }
  const mode = state.mode ?? 'guided'
  const last = index === lesson.steps.length - 1
  const endOfDaf =
    position.ref.split('.')[0].slice(0, -1) !== steps[pos + 1]?.ref.split('.')[0].slice(0, -1)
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
  const content = useRef<HTMLDivElement>(null)
  const showReference =
    !!reference &&
    incoming?.path === reference.dataset.studyPath &&
    !focus.active &&
    !inRoom &&
    !home &&
    (!page || !location.hash)
  useLayoutEffect(() => {
    if (!showReference && !loading) reference?.remove()
  }, [showReference, loading])
  function focusPage() {
    content.current
      ?.querySelector<HTMLElement>('main:not([hidden]):not([hidden] *)')
      ?.focus({ preventScroll: true })
  }
  useLayoutEffect(() => {
    if (loading || inRoom) return
    const section = page ? pageTitles[page] : dashboard ? 'הלימוד שלי' : 'מסכת מגילה'
    let metadata = {
      title: section + ' — ' + brand,
      description: (page && pageDescriptions[page]) ?? studyDescription,
    }
    if (pending || signing) metadata.title = (pending ? 'אישור מיזוג' : 'התחברות') + ' — ' + brand
    // Keep the specific server-rendered title when a shared lesson or daf opens.
    else if (links && incoming && (!page || !location.hash)) metadata = links.shareMetadata(incoming)
    else if (studyScreen) metadata = studyMetadata(pageName(position.ref).split(' ')[0])
    document.title = metadata.title
    document.querySelector('meta[name="description"]')?.setAttribute('content', metadata.description)
  }, [loading, !!pending, signing, inRoom, page, dashboard, incoming, studyScreen, position.ref])
  useLayoutEffect(() => {
    if (loading || pending) return
    if (!inRoom && !focus.active && !document.querySelector('dialog[open]')) focusPage()
    const y = scrollTarget.current
    if (y !== undefined) window.scrollTo(0, y)
    scrollTarget.current = undefined
  }, [loading, !!pending, inRoom, activePage, dashboard, studyScreen ? id : null])
  const consent = useLearning(
    learningEnabled && !loading && !pending && !portable,
    current?.personal.profile.csrf,
    studyScreen && study && entry && visited && guide ? id : undefined,
    !panel && !signing && !sharing && !flow && topic === null,
  )
  // Consent is shared by guest and personal screens and stays outside the notebook.
  const leaveNotice = useRef<ReturnType<typeof setupCookieControls> | null>(null)
  useEffect(() => {
    if (portable || loading || pending) return
    if (!leaveNotice.current) leaveNotice.current = setupCookieControls(true, [consent])
    else leaveNotice.current()
  }, [loading, !!pending, activePage, dashboard, studyScreen ? id : null, focus.active])
  if (loading) return <StudyLoading>פותחים את האזור האישי…</StudyLoading>
  if (pending && merge) return <merge.MergePreview merge={pending} profile={current.personal.profile} />
  if ((pending && !merge) || (needsStudy && !study) || (room !== null && !group)) {
    return <StudyRecovery />
  }
  function roomStart() {
    if (inRoom) return
    writeRoute(roomHash, !home, state.current)
    if (!roomId) setRoom('')
    setPanel(null)
    setIncoming(undefined)
  }
  function exitRoom() {
    history.replaceState(
      { study: !home, localHome },
      '',
      studyPath + (home ? (localHome ? '#personal' : '') : '#study'),
    )
    setActivity(null)
    setRoom(null)
    showRoom(false)
    scrollTarget.current = home ? 0 : lastStudyScroll.current
    if (!home) visit(true)
  }
  function navigate(destination: Page | 'home' | 'study' | 'room') {
    switch (destination) {
      case 'room':
        return startTransition(roomStart)
      case 'home':
        return current ? toHome() : guestView(true)
      case 'study':
        return learn()
      default:
        return open(destination)
    }
  }
  const bottom = compact && (
    <nav className="bottomNav" aria-label="ניווט תחתון">
      <button
        aria-current={studyScreen ? 'page' : undefined}
        onClick={() => (studyScreen && !panel ? toHome() : learn())}
      >
        <BookOpen />
        לימוד
      </button>
      <button aria-current={panel === 'map' ? 'page' : undefined} onClick={() => open('map')}>
        <Map />
        מפה
      </button>
      {!portable && (
        <button aria-current={inRoom ? 'page' : undefined} onClick={() => navigate('room')}>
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
        aria-current={page && !['map', 'notes', 'review', 'unclear'].includes(page) ? 'page' : undefined}
        onClick={() => open('more')}
      >
        <Ellipsis />
        עוד
      </button>
    </nav>
  )
  const navProps = {
    active: activePage,
    compact,
    portable,
    profile: current?.personal.profile,
    navigate,
    backHome: () => (localHome && !current ? guestView(false) : toHome()),
    signIn: enabled ? () => startTransition(() => signIn(true)) : undefined,
  }
  const guestNotice = !current && !error && enabled !== undefined && (
    <GuestSync signIn={navProps.signIn} />
  )
  const focusButton = (
    <button className="focusEnter" aria-label="מצב לימוד" onClick={enterFocus}>
      <Maximize aria-hidden="true" />
      {focus.offer ? 'המשך במצב לימוד' : 'מצב לימוד'}
    </button>
  )
  const featurePanel =
    panel && !['account', 'deepen', 'more'].includes(panel) && study && entry && guide ? (
      <study.Panels
        timelineEra={era ?? study.topicFor(entry, guide.turns[active]?.speaker, active)?.period}
        key={panel + (current?.personal.profile.userId ?? 'guest')}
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
    ) : null
  return (
    <div
      className={
        'app pageShell size' +
        state.size +
        (studyScreen ? ' studyApp' : ' homeApp') +
        (landing ? ' landing' : '') +
        (activity && !inRoom ? ' withRoom' : '')
      }
      data-mode={mode}
    >
      <a
        className="skipLink"
        href="#content"
        onClick={(e) => {
          e.preventDefault()
          focusPage()
        }}
      >
        דילוג לתוכן
      </a>
      {!landing && !compact && <MainNavigation {...navProps} />}
      <div ref={content} className="pageContent" id="content">
        {!landing && compact && !(inRoom && activity) && <MainNavigation {...navProps} />}
        {activity && !inRoom && (
          <div className="activeRoomBar">
            <div role="status">
              <UsersRound aria-hidden="true" />
              <b>{activity.status}</b>
              <span>
                {activity.pending ? activity.pending + ' ממתינים לאישור' : activity.count + ' משתתפים'}
              </span>
            </div>
            <button onClick={() => navigate('room')}>
              חזרה לחדר <ChevronLeft aria-hidden="true" />
            </button>
          </div>
        )}
        {room !== null && group && (
          <div hidden={!inRoom} className="roomView">
            <group.Havruta
              id={room}
              scope={scope}
              entry={group.steps[pos]}
              state={state}
              change={update}
              compact={compact}
              visible={inRoom}
              onActivity={setActivity}
              displayName={current?.personal.profile.settings.displayName}
              exit={exitRoom}
            />
          </div>
        )}
        {landing && (
          <header>
            <div className="wrap top">
              <button className="menu icon" aria-label="תפריט" onClick={() => open('more')}>
                <Menu />
              </button>
              <button className="brand" aria-label={brand + ' — דף הבית'} onClick={toHome}>
                <img src="/learn/book.svg" alt="" />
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
                    onClick={() => (target ? open(target) : learn())}
                  >
                    <Icon />
                    {name}
                  </button>
                ))}
                {!portable && (
                  <button onClick={() => navigate('room')}>
                    <UsersRound />
                    חברותא
                  </button>
                )}
                <button onClick={() => open('more')}>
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
                      current
                        ? toHome()
                        : enabled
                          ? startTransition(() => signIn(true))
                          : guestView(true)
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
                  onClick={() => open('search')}
                >
                  <Search />
                </button>
                <i />
                <button
                  className="fontButton"
                  aria-label="הגדרות תצוגה"
                  onClick={() => open('settings')}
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
        <Install completed={state.done.length} safe={landing && !activity && !signing && !sharing} />
        {sign && (
          <sign.SignIn
            close={() => signIn(false)}
            guest={() => {
              signIn(false)
              if (home) guestView(true)
            }}
          />
        )}
        {signing && !sign && (
          <p className="syncNotice" role="alert">
            הטעינה נכשלה. בדקו את החיבור ורעננו את הדף.
          </p>
        )}
        {(message || (!dashboard && current?.personal.syncStatus)) && (
          <p className="syncNotice" role="status">
            {message || current?.personal.syncStatus}
          </p>
        )}
        {dashboard && (
          <StudyBoundary learn={learn}>
            {account ? (
              <account.Account
                personal={current?.personal}
                guestNotice={guestNotice}
                storageError={error}
                edit={() => open('account')}
                state={state}
                change={change}
                entry={account.steps[pos]}
                learn={learn}
                open={open}
                go={go}
                goTosafot={goTosafot}
              />
            ) : (
              <StudyRecovery learn={learn} />
            )}
          </StudyBoundary>
        )}
        {landing && (
          <Home
            guestNotice={guestNotice}
            storageError={error}
            state={state}
            entry={position}
            started={started}
            learn={learn}
            open={open}
          />
        )}
        {focus.active && study && entry && guide && (
          <study.FocusReader
            key={scope}
            entry={entry}
            state={state}
            change={change}
            active={active}
            select={selectTurn}
            tab={tab}
            onTabChange={onTabChange}
            initialTosafot={reading?.id}
            onTosafotChange={rememberTosafot}
            go={(target: string) => {
              if (isStep(target)) change({ current: target })
              else focus.exit()
            }}
            place={focus.place}
            exit={focus.exit}
            hint={focus.hint}
            dismissHint={focus.dismissHint}
            scope={scope}
            error={error}
          />
        )}
        {!focus.active && study && entry && visited && guide && (
          <main id="study" tabIndex={-1} hidden={!studyScreen} className="wrap">
            {error && <p role="alert">אין גישה לאחסון המקומי. השינויים יישמרו רק עד לרענון הדף.</p>}
            <div className="readerUtilities">
              {compact && focusButton}
              {compact && current && (
                <button aria-label="הגדרות תצוגה" onClick={() => open('settings')}>
                  <Settings />
                  תצוגה
                </button>
              )}
              {compact && (
                <button aria-label="חיפוש בדפים" onClick={() => open('search')}>
                  <Search />
                  חיפוש
                </button>
              )}
            </div>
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
                    דף {pageName(position.ref)} <ChevronDown />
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
                {!compact && focusButton}
                <button className="secondary flowOpen" onClick={() => showFlow(true)}>
                  <Waypoints />
                  מהלך הסוגיה
                </button>
                <button className="secondary whole" onClick={() => open('full')}>
                  <ScrollText />
                  הסוגיה המלאה
                </button>
                <study.PrintButton open={() => open('print', 'lesson')} />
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
                visible={studyScreen && !panel && !sharing && !flow && topic === null}
                key={reading?.visit}
                tab={tab}
                onTabChange={onTabChange}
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
              <study.LessonSummary
                lesson={entry.lesson}
                finish={endOfDaf ? () => open('finish') : undefined}
              />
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
                    {steps[pos + 1].ref.split('.')[0] !== position.ref.split('.')[0]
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
        {page && !inRoom && (
          <SitePage key={page} page={page} back={() => open(null)}>
            {page === 'more' && (
              <MorePage
                navigate={navigate}
                state={state}
                canAdmin={current?.personal.profile.canAdmin}
              />
            )}
            {page === 'account' && (
              <>
                <button className="textButton displayLink" onClick={() => open('settings')}>
                  <Settings />
                  הגדרות תצוגה
                </button>
                <button
                  type="button"
                  className="textButton displayLink"
                  data-cookie-settings=""
                  aria-haspopup="dialog"
                >
                  הגדרות עוגיות
                </button>
                {current && account ? (
                  <account.AccountSettings personal={current.personal} close={() => open(null)} />
                ) : (
                  <button className="primary" onClick={() => (enabled ? signIn(true) : toHome())}>
                    {enabled ? 'התחברות' : 'דף הבית'}
                  </button>
                )}
              </>
            )}
            {page === 'deepen' && account && (
              <account.Deepen entry={account.steps[pos]} state={state} goTosafot={goTosafot} go={go} />
            )}
            {featurePanel}
          </SitePage>
        )}
        {!page && featurePanel}
        {showReference && <div ref={attachReference} />}
        {!inRoom && (
          <StudyFooter
            passage={studyScreen ? position.ref : undefined}
            showSources={() => open('sources')}
          />
        )}
      </div>
      {bottom}

      {study && entry && topic !== null && (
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
      {study && entry && flow && (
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
      {study && sharing && (
        <study.Share entry={sharing.entry} initial={sharing.scope} close={() => share(null)} />
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <StudyBoundary>
    <Suspense fallback={<StudyLoading>טוענים את הלימוד…</StudyLoading>}>
      <App />
    </Suspense>
  </StudyBoundary>,
)
