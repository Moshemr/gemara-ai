import {
  consentKey,
  consentVersion,
  noticeKey,
  parseDecision,
  type Decision,
  type Choices,
} from './consent.ts'
import { origin } from './urls.ts'
import './styles/cookies.css'

const settings = 'הגדרות עוגיות'
const bannerHTML = `
  <div class="cookieInner">
    <div class="cookieIntro">
      <svg viewBox="0 0 32 36" width="32" height="36" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M16 2Q22 7 29 7V17Q29 27 16 34Q3 27 3 17V7Q10 7 16 2Z"/>
        <path d="m10 17 4 4 8-9"/>
      </svg>
      <p>עוגיות הכרחיות משמשות לתפעול האתר. רק באישורכם נמדוד פעילות למידה. בחשבון מחובר המנהלים יוכלו לראות את הפעולות שלכם.
        <a href="/privacy/">מדיניות הפרטיות</a></p>
    </div>
    <div class="cookieActions">
      <button type="button" value="all">אישור הכול</button>
      <button type="button" value="essential">רק הכרחיות</button>
      <button type="button" data-cookie-settings aria-haspopup="dialog">התאמה אישית</button>
    </div>
  </div>`

const categories = [
  ['essential', 'הכרחיות', 'לכניסה מאובטחת, לשמירת ההעדפות ולתפעול האתר. תמיד פעילות.'],
  [
    'analytics',
    'מדידה ואנליטיקה',
    'לשיפור הלימוד, מנהלים יראו בחשבון מחובר את פעולות הלמידה שלכם ל־90 יום וסיכומים עד מחיקת החשבון. לאורחים נספור מפגשי לימוד בלבד, ללא מזהה.',
  ],
  ['marketing', 'שיווק', 'כדי להתאים פרסום ולבדוק את יעילותו.'],
] as const

function preferences(decision: Choices | null, save: (choice: Choices) => void) {
  const dialog = document.createElement('dialog')
  dialog.id = 'cookieDialog'
  dialog.dir = 'rtl'
  dialog.setAttribute('aria-labelledby', 'cookieHeading')
  dialog.setAttribute('aria-describedby', 'cookieInfo')
  dialog.innerHTML = `
    <form method="dialog">
      <h2 id="cookieHeading">${settings}</h2>
      <p id="cookieInfo">הבחירה חלה על האתר ועל אפליקציית הלימוד בדפדפן הזה. כרגע אין באתר כלי מדידה או פרסום חיצוניים.</p>
      ${categories
        .map(
          ([name, title, description]) => `
        <label>
          <span><strong id="cookie-${name}">${title}</strong>
          <span id="cookie-${name}-help">${description}</span></span>
          <input type="checkbox" role="switch" name="${name}" aria-labelledby="cookie-${name}"
            aria-describedby="cookie-${name}-help" ${name === 'essential' ? 'checked disabled' : decision?.[name] ? 'checked' : ''}>
        </label>`,
        )
        .join('')}
      <div class="cookieActions">
        <button type="submit" value="save">שמירת הבחירה</button>
        <button type="submit" value="cancel">ביטול</button>
      </div>
    </form>`
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') event.stopPropagation()
  })
  dialog.addEventListener(
    'close',
    () => {
      if (dialog.returnValue === 'save') {
        const data = new FormData(dialog.querySelector('form')!)
        save({ analytics: data.has('analytics'), marketing: data.has('marketing') })
      }
      dialog.remove()
    },
    { once: true },
  )
  document.body.append(dialog)
  dialog.showModal()
}

// Measure the active navigation and study controls, including mobile safe areas.
function showNotice(study: boolean, save: (choice: Choices) => void) {
  const banner = document.createElement('section')
  banner.id = 'cookieBanner'
  banner.setAttribute('aria-label', 'בחירת עוגיות')
  banner.dir = 'rtl'
  banner.innerHTML = bannerHTML
  if (study) {
    const privacy = banner.querySelector('a')!
    privacy.href = origin + '/privacy/'
    privacy.target = '_blank'
    privacy.rel = 'noreferrer'
  }
  banner.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button')
    if (!button?.value) return
    const all = button.value === 'all'
    save({ analytics: all, marketing: all })
  })
  const root = document.documentElement
  const dock = [
    ...document.querySelectorAll(
      '.bottomNav, #study .controls, .activeRoomBar, .roomStudyBar, .hvReturn',
    ),
  ]
  function resize() {
    let bottom = 0
    for (const element of dock) {
      if (getComputedStyle(element).position !== 'fixed') continue
      const box = element.getBoundingClientRect()
      if (box.height) bottom = Math.max(bottom, innerHeight - box.top)
    }
    root.style.setProperty('--cookie-dock', bottom + 'px')
    root.style.setProperty('--cookie-height', banner.getBoundingClientRect().height + 'px')
  }
  const observer = new ResizeObserver(resize)
  document.body.prepend(banner)
  root.classList.add('cookiePrompt')
  resize()
  observer.observe(banner)
  dock.forEach((el) => observer.observe(el))
  window.addEventListener('resize', resize)
  return () => {
    observer.disconnect()
    window.removeEventListener('resize', resize)
    banner.remove()
    root.classList.remove('cookiePrompt')
    root.style.removeProperty('--cookie-height')
    root.style.removeProperty('--cookie-dock')
  }
}

export function setupCookieControls(
  study: boolean,
  services: ((decision: Choices | null) => void)[] = [],
) {
  let current: Decision | null = null
  let removeNotice: ReturnType<typeof showNotice> | undefined
  let memoryOnly = false
  function leavePage() {
    removeNotice?.()
    removeNotice = undefined
  }
  function apply(next: Decision | null) {
    current = next
    for (const service of services) service(next)
  }
  function save(choices: Choices) {
    const record = { version: consentVersion, decidedAt: new Date().toISOString(), ...choices }
    document.querySelector('.cookieWarning')?.remove()
    try {
      localStorage.setItem(consentKey, JSON.stringify(record))
      memoryOnly = false
    } catch {
      // Continue to honor this page's decision if the browser blocks storage.
      memoryOnly = true
      // If storage is full, an earlier grant must not survive a revocation.
      try {
        localStorage.removeItem(consentKey)
      } catch {
        /* browser restrictions */
      }
    }
    if (!memoryOnly) {
      try {
        localStorage.removeItem(noticeKey)
      } catch {
        /* decision takes precedence */
      }
    }
    apply(record)
    leavePage()
    if (memoryOnly) {
      const message = document.createElement('p')
      message.className = 'cookieWarning'
      message.role = 'status'
      message.textContent = 'אחסון הדפדפן אינו זמין. הבחירה תחול בעמוד הזה בלבד.'
      document.querySelector('main:not([hidden])')?.prepend(message)
    }
  }
  function sync() {
    if (memoryOnly) return
    let decision = null
    let seen = false
    try {
      decision = parseDecision(localStorage.getItem(consentKey))
      seen = localStorage.getItem(noticeKey) === String(consentVersion)
    } catch {
      /* unavailable storage grants nothing */
    }
    apply(decision)
    if (decision) leavePage()
    else if (!seen && !removeNotice) {
      removeNotice = showNotice(study, save)
      // Seeing the notice never counts as consent. Remember just its revision.
      try {
        localStorage.setItem(noticeKey, String(consentVersion))
      } catch {
        /* private browsing */
      }
    }
  }
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('[data-cookie-settings]')) return
    if (!document.getElementById('cookieDialog')) preferences(current, save)
  })
  window.addEventListener('storage', (event) => {
    if (event.key === consentKey || event.key === null) {
      memoryOnly = false
      document.querySelector<HTMLDialogElement>('#cookieDialog[open]')?.close('cancel')
      sync()
    }
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) sync()
  })
  sync()
  return leavePage
}
