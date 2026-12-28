import {
  initial,
  read,
  resetProgress,
  startedKey,
  storageKey,
  type Change,
  type Progress,
} from '../utils/state.ts'
import { learning } from '../learning.ts'
import { batch, changed, nameOf, preview, progress } from './records.ts'
import { LastSuperAdminError, type Item, type Snapshot } from './types.ts'
import type { GuestMerge, Personal } from './personal.ts'
import { approveGuest, downloadGuest, resumeGuest, savedGuest } from './guest.ts'

export type AccountState = { personal: Personal; state: Progress; change: Change; error: boolean }
const offline = 'הסנכרון ממתין לחיבור. ננסה שוב אוטומטית.'
const expired = 'פג תוקף החיבור. התחברו שוב כדי לסנכרן.'
const storageError = 'האחסון במכשיר אינו זמין. פנו מקום או אפשרו אחסון ורעננו את הדף.'
const prefix = storageKey + '.account.'
const eventKey = prefix + 'session'

// A hash-only location.replace keeps the old document and its personal data.
function reloadGuest(path: string) {
  history.replaceState(null, '', path)
  location.reload()
}

function load(key: string): Item[] {
  const stored = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(stored)) throw new Error('Invalid queue')
  return stored
}

function sameGuest(source: Item[], guest: Progress) {
  const current = changed(initial, guest, Date.now(), true)
  if (current.length !== source.length) return false
  const records = new Map(current.map((item) => [nameOf(item), item]))
  return source.every(({ field, key, value, updatedAt }) => {
    const item = records.get(nameOf({ field, key }))
    return item?.updatedAt === updatedAt && JSON.stringify(item.value) === JSON.stringify(value)
  })
}

export function connect(
  snapshot: Snapshot,
  mailAvailable: boolean,
  publish: (value: AccountState) => void,
) {
  const uid = snapshot.userId
  const key = prefix + uid
  const queuePrefix = key + '.pending.'
  const mergeKey = key + '.merge'
  const archive = key + '.guest'
  let closed = false
  const login = location.hash === '#account=new' || location.hash === '#account=returning'
  let merge: GuestMerge | undefined
  let canDownload = false
  let switching = false
  let sessionEvent: string | null | undefined
  let merging: Item[] = []
  const recovered: { key: string; items: Item[] }[] = []
  let error = false
  let summary = ''
  try {
    const keys = Object.keys(localStorage)
    for (const name of keys) {
      if (name.startsWith(queuePrefix)) recovered.push({ key: name, items: load(name) })
    }
    canDownload = !!localStorage.getItem(archive)
    merging = resumeGuest(key, uid)
    // The untouched guest notebook is available on a future explicit login,
    // but a partially acknowledged merge belongs only to its original account.
    if (login && !merging.length && !approvalInProgress(keys)) offerGuest()
    if (login) localStorage.setItem(eventKey, crypto.randomUUID())
    sessionEvent = localStorage.getItem(eventKey)
  } catch {
    error = true
    summary = storageError
  }
  // Keep the callback flag on reload until the choice is made.
  function finishLogin() {
    if (location.hash === '#account=new' || location.hash === '#account=returning')
      history.replaceState(history.state, '', location.pathname + (location.search ?? ''))
  }
  if (login && !merge) finishLogin()
  let queue: Item[] = []
  let journal: string | undefined
  const pending = () => [...recovered.flatMap((copy) => copy.items), ...queue]
  const view = () => progress(preview(snapshot.items, merging), pending())
  let state = view()
  let status = merging.length ? 'ממזגים את הלימוד מהמכשיר…' : ''
  let timestamp = Math.max(
    Date.now(),
    ...[...snapshot.items, ...pending()].map((item) => item.updatedAt),
  )
  let timer: number
  let active: Promise<void> | undefined

  function refresh() {
    if (!closed)
      publish({
        personal: {
          ...actions,
          profile: snapshot,
          syncStatus: status || summary,
          merge,
          downloadGuestBackup: canDownload ? recoverBackup : undefined,
        },
        state,
        change,
        error,
      })
  }
  function approvalInProgress(keys: string[]) {
    return keys.some(
      (name) =>
        name.startsWith(prefix) &&
        name.endsWith('.merge') &&
        localStorage.getItem(name)?.startsWith('{'),
    )
  }
  // Read the marker synchronously too. A second tab can change the session
  // before this tab receives the corresponding storage event.
  function verifySession() {
    if (closed) throw new Error(expired)
    if (sessionEvent === undefined) return
    let latest
    try {
      latest = localStorage.getItem(eventKey)
    } catch {
      // Storage can become unavailable mid-session. The Worker still checks
      // the session and CSRF token, including for logout.
      return
    }
    if (latest !== sessionEvent) {
      stop()
      reloadGuest('/learn/')
      throw new Error(expired)
    }
  }
  function recoverBackup() {
    verifySession()
    try {
      const backup = savedGuest(key)
      if (!backup) throw new Error()
      downloadGuest(backup)
    } catch {
      throw new Error('לא ניתן להוריד את הגיבוי מהמכשיר הזה.')
    }
  }
  function offerGuest() {
    merge = undefined
    const notebook = read()
    if (notebook.error) {
      summary = 'לא ניתן למזג את המחברת מהמכשיר בבטחה. העותק המקורי נשמר בדפדפן.'
      return
    }
    const guest = notebook.state
    if (!changed(initial, guest, Date.now(), true).length) return
    function check() {
      verifySession()
      if (merge !== choice || switching) throw new Error(expired)
    }
    const choice: GuestMerge = {
      guest,
      done: guest.done.length,
      notes: Object.keys(guest.notes).length + Object.keys(guest.tosafotNotes).length,
      download() {
        check()
        try {
          downloadGuest(guest)
        } catch {
          throw new Error('לא ניתן להוריד את הגיבוי. נסו שוב.')
        }
      },
      skip() {
        check()
        merge = undefined
        finishLogin()
        refresh()
      },
      async switchAccount() {
        check()
        switching = true
        try {
          await signOut(false, true)
        } catch {
          switching = false
          throw new Error('לא ניתן להחליף חשבון. בדקו את החיבור ונסו שוב.')
        }
      },
      async accept() {
        check()
        const current = read()
        if (current.error) throw new Error(storageError)
        if (approvalInProgress(Object.keys(localStorage))) {
          throw new Error('כבר התחיל מיזוג בלשונית אחרת. רעננו את הדף.')
        }
        if (current.raw !== notebook.raw) {
          offerGuest()
          if (!merge) finishLogin()
          refresh()
          throw new Error('הנתונים במכשיר השתנו. בדקו את הפרטים המעודכנים לפני המיזוג.')
        }
        try {
          merging = approveGuest(key, uid, current.state)
        } catch (cause) {
          if (cause instanceof RangeError)
            throw new Error('הערה ארוכה מדי למיזוג. הורידו גיבוי ובחרו להמשיך בלי למזג.')
          throw new Error('לא ניתן לשמור גיבוי במכשיר. המיזוג לא התחיל. פנו מקום ונסו שוב.')
        }
        canDownload = true
        merge = undefined
        finishLogin()
        state = view()
        status = 'ממזגים את הלימוד מהמכשיר…'
        refresh()
        sync()
      },
    }
    merge = choice
  }
  function stop() {
    closed = true
    clearTimeout(timer)
    window.removeEventListener('online', sync)
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('pageshow', onShow)
    document.removeEventListener('visibilitychange', onVisible)
  }
  function leave(clear: boolean, deleted = false, swap = false) {
    stop()
    try {
      if (clear || deleted) {
        for (const item of Object.keys(localStorage)) {
          // Guest data may belong to somebody else on a shared device.
          if (item.startsWith(key + '.')) localStorage.removeItem(item)
        }
      }
      localStorage.setItem(eventKey, crypto.randomUUID())
    } finally {
      if (swap) location.replace('/auth/google/start?returnTo=%2Flearn%2F')
      else reloadGuest('/learn/')
    }
  }
  function onStorage(e: StorageEvent) {
    if (e.key === eventKey || !e.key) {
      stop()
      reloadGuest('/learn/')
    }
  }
  function onShow(e: PageTransitionEvent) {
    if (e.persisted) location.reload()
  }
  function onVisible() {
    if (!document.hidden) sync()
  }

  async function request(path: string, method = 'GET', data?: unknown) {
    verifySession()
    const result = await fetch(path, {
      method,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      headers: {
        'X-CSRF-Token': snapshot.csrf,
        // The zone uses exact Worker routes. A query string would hit the marketing site.
        ...(path === '/api/me' ? { 'X-Study-Revision': String(snapshot.revision) } : {}),
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
    })
    if (result.status === 401 || result.status === 403) {
      if (!closed) {
        stop()
        reloadGuest('/learn/#account=expired')
      }
      throw new Error(expired)
    }
    if (result.status === 409 && path === '/api/account') throw new LastSuperAdminError()
    if (result.status === 413) throw new RangeError('Item too large')
    if (!result.ok || closed) throw new Error('לא הצלחנו לשמור בחשבון. נסו שוב.')
    return result
  }
  async function receive(res: Response) {
    const next: Snapshot = await res.json()
    if (closed) throw new Error(expired)
    if (next.userId !== uid) {
      stop()
      location.reload()
      throw new Error(expired)
    }
    if (next.revision >= snapshot.revision) {
      snapshot = next
      timestamp = Math.max(timestamp, ...snapshot.items.map((item) => item.updatedAt))
    }
  }

  // Each write uses an immutable journal key. Another tab recovering this queue
  // cannot remove newer edits while a previous acknowledgement is in flight.
  function saveQueue(next: Item[], reset = false) {
    const previous = journal
    const name = next.length ? queuePrefix + crypto.randomUUID() : undefined
    if (name) localStorage.setItem(name, JSON.stringify(next))
    try {
      if (reset) localStorage.removeItem(startedKey)
      if (previous) localStorage.removeItem(previous)
      journal = name
    } catch (cause) {
      if (name) localStorage.removeItem(name)
      throw cause
    }
  }
  const change: Change = (patch, action) => {
    if (closed) return false
    const next = action === 'reset' ? resetProgress(state) : { ...state, ...patch }
    timestamp = Math.max(timestamp + 1, Date.now())
    const edits = changed(state, next, timestamp)
    if (edits.length || action === 'reset') {
      const touched = new Set(edits.map(nameOf))
      const nextQueue = [...queue.filter((item) => !touched.has(nameOf(item))), ...edits]
      try {
        saveQueue(nextQueue, action === 'reset')
        error = false
      } catch {
        // Keep the old state intact for reset/import unless the entire queue is durable.
        if (action) return false
        error = true
      }
      if (!action) learning.marking(edits)
      queue = nextQueue
      if (queue.length) {
        status = 'שומרים בחשבון…'
        schedule(450)
      }
    }
    state = next
    refresh()
    return !error
  }
  change.account = true

  async function transfer(path: string, records: Item[]) {
    const remaining = [...records]
    while (remaining.length) {
      const items = batch(remaining)
      await receive(await request(path, 'POST', { items }))
      remaining.splice(0, items.length)
    }
  }
  function finishMerge() {
    const notes = merging.filter(
      (item) => item.field === 'notes' || item.field === 'tosafotNotes',
    ).length
    const done = merging.filter((item) => item.field === 'done').length
    // The guest may have continued learning elsewhere during an outage. Only
    // retire the exact source we sent, after acknowledgement of every chunk.
    if (resumeGuest(key, uid)[0]?.id === merging[0].id) {
      const guest = read()
      if (!guest.error && sameGuest(merging, guest.state)) localStorage.removeItem(storageKey)
      localStorage.removeItem(mergeKey)
    }
    summary = 'הלימוד מהמכשיר מוזג לחשבון · ' + done + ' שלבים שהושלמו · ' + notes + ' הערות'
    merging = []
  }
  const dirty = () => !!(merging.length || recovered.length || queue.length)
  async function exchange() {
    if (!dirty()) {
      const res = await request('/api/me')
      if (res.status === 204 && !dirty()) {
        if (status === offline) {
          status = ''
          refresh()
        }
        return
      }
      if (res.status !== 204) await receive(res)
    }
    if (merging.length) {
      await transfer('/api/merge', merging)
      if (closed) return
      finishMerge()
    }
    while (recovered.length) {
      const copy = recovered[0]
      await transfer('/api/progress', copy.items)
      localStorage.removeItem(copy.key)
      recovered.shift()
    }
    while (queue.length) {
      const items = batch(queue)
      await receive(await request('/api/progress', 'POST', { items }))
      learning.synced(items)
      const sent = new Set(items.map((i) => i.id))
      const remaining = queue.filter((i) => !sent.has(i.id))
      saveQueue(remaining)
      queue = remaining
    }
    state = view()
    status = ''
    refresh()
  }
  function schedule(delay: number) {
    clearTimeout(timer)
    if (!closed) timer = window.setTimeout(sync, delay)
  }
  function sync() {
    if (closed || active) return
    if (document.hidden && !dirty()) return
    active = exchange()
      .catch((cause) => {
        status =
          cause instanceof RangeError
            ? 'הערה ארוכה מדי לסנכרון. שמרו גיבוי לפני העריכה.'
            : cause instanceof DOMException &&
                ['QuotaExceededError', 'SecurityError'].includes(cause.name)
              ? storageError
              : offline
        refresh()
      })
      .finally(() => {
        active = undefined
        schedule(4000)
      })
  }
  async function flush() {
    await active
    if (dirty()) {
      sync()
      await active
    }
    if (dirty()) throw new Error('ממתינים לשמירת השינויים. בדקו את החיבור ונסו שוב.')
  }
  async function signOut(clear: boolean, swap = false) {
    try {
      await flush()
    } catch (cause) {
      // A failed upload must not trap a learner on a shared device. Durable
      // edits will retry for the same account. Never discard memory-only work
      // unless the learner specifically chose the clear-device action.
      if (!clear && error && queue.length) throw cause
    }
    await request('/auth/logout', 'POST')
    leave(clear, false, swap)
  }
  const actions: Omit<Personal, 'profile' | 'syncStatus'> = {
    mailAvailable,
    async save(prefs) {
      await flush()
      await receive(await request('/api/settings', 'PUT', prefs))
      state = view()
      refresh()
    },
    logout: signOut,
    async remove() {
      await request('/api/account', 'DELETE')
      leave(false, true)
    },
    async download() {
      await flush()
      const data = await (await request('/api/export')).blob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(data)
      a.download = 'gemara-account.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 60000)
    },
  }
  window.addEventListener('online', sync)
  window.addEventListener('storage', onStorage)
  window.addEventListener('pageshow', onShow)
  document.addEventListener('visibilitychange', onVisible)
  refresh()
  schedule(dirty() ? 0 : 4000)
  return stop
}
