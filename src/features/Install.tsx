/// <reference types="vite/client" />
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Download, RefreshCw, WifiOff, X } from 'lucide-react'
import { Modal } from '../components/ui.tsx'
import { brand } from '../brand.ts'
import '../styles/install.css'

type Prompt = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
const portable = document.documentElement.hasAttribute('data-portable')
const apple =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const standalone =
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true
const snoozeKey = 'gemara.install.after'
function deferred() {
  try {
    return Number(localStorage.getItem(snoozeKey)) > Date.now()
  } catch {
    return false
  }
}

// Keep the install event while navigating between home, study and the drawer.
let status = {
  installed: standalone,
  dismissed: deferred(),
  online: navigator.onLine,
  ready: false,
  waiting: null as ServiceWorker | null,
  prompt: null as Prompt | null,
}
const listeners = new Set<() => void>()
function update(changes: Partial<typeof status>) {
  status = { ...status, ...changes }
  for (const listener of listeners) listener()
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const useStatus = () => useSyncExternalStore(subscribe, () => status)
function dismiss() {
  update({ dismissed: true })
  try {
    localStorage.setItem(snoozeKey, String(Date.now() + 7 * 86400000))
  } catch {
    // Private browsing may limit dismissal to the current visit.
  }
}
async function offer(prompt: Prompt) {
  update({ prompt: null })
  try {
    await prompt.prompt()
    if ((await prompt.userChoice).outcome === 'accepted') update({ installed: true })
    else dismiss()
  } catch {
    dismiss()
  }
}

if (!portable) {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    update({ prompt: event as Prompt })
  })
  window.addEventListener('appinstalled', () => update({ installed: true, prompt: null }))
  window.addEventListener('online', () => update({ online: true }))
  window.addEventListener('offline', () => update({ online: false }))
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    const sw = navigator.serviceWorker
    function register() {
      sw.register('/sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          // A first install also enters 'waiting' briefly before activation.
          // Only offer a refresh when this page is running a previous worker.
          const check = () => update({ waiting: sw.controller ? registration.waiting : null })
          function watch() {
            registration.installing?.addEventListener('statechange', check)
            check()
          }
          watch()
          registration.addEventListener('updatefound', watch)
          sw.addEventListener('controllerchange', check)
          sw.ready.then(() => update({ ready: true }))
        })
        .catch(() => window.addEventListener('online', register, { once: true }))
    }
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
  }
}

function InstallAction({ menu = false }: { menu?: boolean }) {
  const { prompt, ready, online } = useStatus()
  const [help, show] = useState(false)
  function close() {
    show(false)
    if (!menu) dismiss()
  }
  return (
    <>
      <button
        className="installAction"
        onClick={() => (prompt && online ? void offer(prompt) : show(true))}
      >
        <Download aria-hidden="true" />
        הוספה למסך הבית
      </button>
      {help &&
        createPortal(
          <Modal title="הוספה למסך הבית" close={close}>
            <div className="installHelp">
              <p>כך תוכלו לפתוח את {brand} ישירות ממסך הבית.</p>
              {apple ? (
                <p>פתחו את האתר ב־Safari, לחצו על ״שיתוף״, בחרו ״הוסף למסך הבית״ ואשרו ב״הוסף״.</p>
              ) : (
                <p>
                  בתפריט הדפדפן בחרו ״התקנת האפליקציה״ או ״הוספה למסך הבית״. אם האפשרות חסרה, פתחו את
                  האתר ב־Chrome או ב־Safari.
                </p>
              )}
              <p>
                {ready
                  ? 'דפי הלימוד זמינים במכשיר גם ללא חיבור.'
                  : 'כדי לשמור דפים ללימוד ללא חיבור, פתחו את האתר עם חיבור לרשת בדפדפן תומך.'}{' '}
                חברותא והורדת דפי הדפסה דורשות חיבור לאינטרנט.
              </p>
              <button className="primary" onClick={close}>
                הבנתי
              </button>
            </div>
          </Modal>,
          document.body,
        )}
    </>
  )
}

export function InstallButton() {
  const { installed } = useStatus()
  return portable || installed ? null : <InstallAction menu />
}

export function Install({ completed, safe }: { completed: number; safe: boolean }) {
  const { online, ready, waiting, prompt, installed, dismissed } = useStatus()
  const study = completed > 0 || !safe
  useEffect(() => {
    if (study && ready && online)
      navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage('study'))
  }, [study, ready, online])
  if (portable) return null
  if (!online)
    return (
      <div className="installNotice" role="status">
        <WifiOff aria-hidden="true" />
        <span>
          ללא חיבור{safe && (ready ? ' · דפי הלימוד זמינים במכשיר' : ' · אפשר להמשיך בלימוד הפתוח')}
        </span>
      </div>
    )
  if (!safe) return null
  if (waiting)
    return (
      <div className="installNotice" role="status">
        יש עדכון
        <button
          onClick={() => {
            navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
              once: true,
            })
            waiting.postMessage('refresh')
          }}
        >
          <RefreshCw aria-hidden="true" /> רענון
        </button>
      </div>
    )
  if (!completed || dismissed || installed || (!prompt && !apple)) return null
  return (
    <div className="installNotice installOffer">
      <InstallAction />
      <button className="installLater" onClick={dismiss} aria-label="אולי אחר כך">
        <X aria-hidden="true" />
      </button>
    </div>
  )
}
