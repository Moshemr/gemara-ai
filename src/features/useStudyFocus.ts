import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// This preference belongs to a reader on this device, independently of the
// guided/standard/independent mode that travels with the notebook.
const memory = new Set<string>()
function used(key: string) {
  try {
    return localStorage.getItem(key) === 'yes' || memory.has(key)
  } catch {
    return memory.has(key)
  }
}

// Use original reading units, never page numbers or private text. These
// anchors only live for the current reader, independently for each room.
export type FocusPlace = {
  scope: string
  step: string
  turn: number
  anchor: number
  detail: boolean
  layer: string
  anchors: Record<string, number>
}

type Visit = {
  scope: string
  step: string
  turn: number
  y: number
  url: string
  fullscreen: boolean
  closing: boolean
  moved: boolean
  route?: Record<string, unknown>
}

function leaveFullscreen() {
  if (document.fullscreenElement === document.documentElement)
    void document.exitFullscreen().catch(() => {})
}

// A single same-URL entry makes the system Back gesture close focus. Keep the
// latest location on the underlying reader entry instead of replaying its old
// step via the app's normal popstate handler. Nothing here completes a step.
function restoreReader(snapshot: Record<string, unknown>) {
  const { studyFocus, ...route } = snapshot
  history.replaceState(route, '')
}

export function useStudyFocus(scope: string, step: string, turn: number, room = false) {
  const key = scope + '.focus.used'
  const kind = room ? 'room' : 'personal'
  const place = useRef<FocusPlace | null>(null)
  const visit = useRef<Visit | null>(null)
  const returning = useRef<Visit | null>(null)
  const [active, show] = useState(false)
  const [hint, setHint] = useState(false)
  const [offer, setOffer] = useState(() => used(key))
  const dismissHint = () => setHint(false)
  useLayoutEffect(() => setOffer(used(key)), [key])

  // A refresh resumes ordinary study. Consume the old Back entry without
  // treating it as a request to move to an earlier step or reopen fullscreen.
  useLayoutEffect(() => {
    const snapshot = history.state
    if (snapshot?.studyFocus !== kind) return
    function resume(event: PopStateEvent) {
      event.stopImmediatePropagation()
      restoreReader(snapshot)
    }
    window.addEventListener('popstate', resume, { capture: true, once: true })
    history.back()
    return () => window.removeEventListener('popstate', resume, true)
  }, [kind])

  function enter() {
    if (visit.current) return
    const start: Visit = {
      scope,
      step,
      turn,
      y: scrollY,
      url: location.href,
      fullscreen: false,
      closing: false,
      moved: false,
    }
    visit.current = start
    try {
      history.pushState({ ...history.state, studyFocus: kind }, '')
    } catch {
      // File readers can disallow history writes. The exit button still works.
    }
    const root = document.documentElement
    // Use the click's user activation. Embedded readers and iOS may not
    // provide this API, in which case the same layout fills the viewport.
    if (root.requestFullscreen && !document.fullscreenElement) {
      try {
        void root
          .requestFullscreen({ navigationUI: 'hide' })
          .then(() => {
            if (visit.current === start) start.fullscreen = true
            else if (!visit.current) leaveFullscreen()
          })
          .catch(() => {})
      } catch {
        // Some WebViews throw synchronously.
      }
    }
    setHint(!used(key))
    try {
      localStorage.setItem(key, 'yes')
    } catch {
      memory.add(key)
    }
    setOffer(true)
    show(true)
  }

  // Store step and turn only, never a screen number dependent on device size.
  useLayoutEffect(() => {
    const start = visit.current
    if (!active || !start) return
    start.moved = start.step !== step || start.turn !== turn
    if (history.state?.studyFocus !== kind) return
    const route = { ...history.state }
    if (!room) {
      Object.assign(route, { study: true, position: step, turn, y: start.moved ? 0 : start.y })
      if (start.step !== step && location.pathname.startsWith('/s/megillah/'))
        route.continuedStudy = true
      if (start.route?.position !== step) history.replaceState(route, '')
    }
    start.route = route
  }, [active, kind, room, step, turn])

  function exit() {
    const start = visit.current
    if (!start || start.closing) return
    start.closing = true
    if (history.state?.studyFocus === kind) history.back()
    else show(false)
  }

  useLayoutEffect(() => {
    const start = visit.current
    if (!active || !start) return
    const root = document.documentElement
    root.classList.add('studyFocusing')
    const timer = window.setTimeout(dismissHint, 6000)
    const back = (event: PopStateEvent) => {
      if (location.href === start.url && start.route) {
        event.stopImmediatePropagation()
        restoreReader(start.route)
      }
      show(false)
    }
    const fullscreen = () => {
      if (document.fullscreenElement === root) start.fullscreen = true
      else if (start.fullscreen) exit()
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) exit()
    }
    window.addEventListener('popstate', back, true)
    document.addEventListener('fullscreenchange', fullscreen)
    window.addEventListener('keydown', escape)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('popstate', back, true)
      document.removeEventListener('fullscreenchange', fullscreen)
      window.removeEventListener('keydown', escape)
      root.classList.remove('studyFocusing')
      visit.current = null
      returning.current = start
      if (start.fullscreen) leaveFullscreen()
      // A room may end while the focus layout is mounted.
      if (!start.closing && history.state?.studyFocus === kind) history.back()
    }
  }, [active, kind])

  // The reader's children can schedule their own focus on mount, notably a
  // Tosafot opened from search. Apply the return location after those effects.
  useEffect(() => {
    const start = returning.current
    if (active || !start) return
    returning.current = null
    const frame = requestAnimationFrame(() => {
      if (location.href !== start.url || visit.current) return
      const trigger = document.querySelector<HTMLElement>('.focusEnter:not([hidden] *)')
      if (!trigger) return
      trigger.focus({ preventScroll: true })
      if (start.moved) {
        document.querySelector('.speech[data-active="true"]')?.scrollIntoView({ block: 'center' })
      } else window.scrollTo(0, start.y)
    })
    return () => cancelAnimationFrame(frame)
  }, [active])

  useLayoutEffect(() => {
    if (visit.current && visit.current.scope !== scope) exit()
  }, [scope])

  useLayoutEffect(() => {
    if (
      !active &&
      place.current &&
      (place.current.scope !== scope || place.current.step !== step || place.current.turn !== turn)
    )
      place.current = null
  }, [active, scope, step, turn])
  return { active, enter, exit, hint, dismissHint, offer, place }
}
