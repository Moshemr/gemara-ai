import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { consentVersion, optionalService, guestKey, clearGuestActivity } from './consent.ts'
import type { Item } from './account/types.ts'

type Kind = 'step_opened' | 'review_revealed' | 'chavruta_created' | 'chavruta_joined'
type Event = { id: string; kind: Kind | 'step_completed'; key: string; at: number }
const inactivity = 30 * 60 * 1000

// A page has just one account connection. Identity stays unknown until the
// account probe succeeds. Failure (including offline startup) is not a guest.
export function createLearning() {
  let identity: { csrf?: string } | undefined
  let permission: AbortController | undefined
  let lastGuest = 0
  const completing = new Set<string>()
  const consent = optionalService(
    'analytics',
    () => {
      permission = new AbortController()
      return () => {
        permission?.abort()
        permission = undefined
        completing.clear()
      }
    },
    () => {
      lastGuest = 0
      clearGuestActivity()
    },
  )

  function setIdentity(next?: { csrf?: string }) {
    identity = next
    completing.clear()
  }

  // Fail silently and independently of study progress. A retry is safe only
  // for signed-in events, which carry an idempotency key. Never persist a queue.
  async function post(events?: Event[]) {
    if (!permission || !identity) return
    const session = identity
    const { signal } = permission
    const headers: Record<string, string> = { 'X-Learning-Consent': String(consentVersion) }
    if (events && session.csrf) {
      headers['Content-Type'] = 'application/json'
      headers['X-CSRF-Token'] = session.csrf
    }
    const path = events ? '/api/learning-events' : '/api/guest-activity'
    for (let i = 0; i < (events ? 2 : 1) && !signal.aborted && session === identity; i++) {
      try {
        const result = await fetch(path, {
          method: 'POST',
          headers,
          body: events && JSON.stringify(events),
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          redirect: 'error',
          signal,
          keepalive: true,
        })
        if (result.status < 500) return
      } catch {
        // An unavailable measurement endpoint has no effect on learning.
      }
    }
  }

  function guestSession() {
    if (!permission || !identity || identity.csrf || document.hidden || !navigator.onLine) return
    const now = Date.now()
    let last = lastGuest
    try {
      last = Number(sessionStorage.getItem(guestKey) ?? lastGuest)
      sessionStorage.setItem(guestKey, String(now))
    } catch {
      /* fall back to this page's in-memory timestamp */
    }
    lastGuest = now
    if (!last || last > now || now - last >= inactivity) void post()
  }

  function action(kind: Kind, key = '') {
    if (!permission || !identity || document.hidden || !navigator.onLine) return
    if (!identity.csrf) return guestSession()
    void post([{ kind, key, at: Date.now(), id: crypto.randomUUID() }])
  }

  // Only remember consented clicks made in this tab. Imports, merged guest
  // notebooks, older tabs' journals and undo operations do not become activity.
  function marking(items: Item[]) {
    if (!permission || !identity?.csrf || document.hidden) return
    for (const item of items) if (item.field === 'done' && item.value === true) completing.add(item.id)
  }
  function synced(items: Item[]) {
    if (!permission || !identity?.csrf || !completing.size) return
    const events: Event[] = []
    for (const { id, field, key, value, updatedAt } of items) {
      if (field === 'done' && value === true && completing.delete(id))
        events.push({ id, kind: 'step_completed', key, at: updatedAt })
    }
    for (let i = 0; i < events.length; i += 100) void post(events.slice(i, i + 100))
  }

  return { setIdentity, consent, guestSession, action, marking, synced }
}

export const learning = createLearning()

export function useLearning(
  enabled: boolean,
  csrf: string | undefined,
  step: string | undefined,
  visible: boolean,
) {
  const [permitted, allow] = useState(false)
  const opened = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    learning.setIdentity(enabled ? { csrf } : undefined)
    return () => learning.setIdentity()
  }, [enabled, csrf])
  useEffect(() => {
    if (!step || !permitted || !enabled) {
      opened.current = undefined
      return
    }
    if (!visible) return
    function check() {
      if (!document.hidden && step && opened.current !== step) {
        opened.current = step
        learning.action('step_opened', step)
      }
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [enabled, permitted, step, visible])
  return (choice: Parameters<typeof learning.consent>[0]) => {
    learning.consent(choice)
    allow(!!choice?.analytics)
  }
}
