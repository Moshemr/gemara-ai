import './negishot.css'

const src = document.querySelector('meta[name="negishot"]')?.content
if (src && ['https:', 'http:'].includes(location.protocol)) {
  const consent = 'gemara.negishot.enabled'
  const prefs = 'negishot_prefs_' + new URL(src).searchParams.get('code')
  const launcher = document.getElementById('widgetLauncher')
  const dialog = document.getElementById('widgetDialog')
  const info = document.getElementById('widgetInfo')
  const disable = document.getElementById('widgetDisable')
  const toggle = document.getElementById('widgetToggle')
  const error = document.getElementById('widgetError')
  let enabled = false
  try {
    enabled = localStorage.getItem(consent) === '1'
  } catch {
    // Storage may be blocked. Require a saved opt-in before any third-party request.
  }

  function showSettings() {
    info.hidden = enabled
    disable.hidden = !enabled
    dialog.setAttribute('aria-describedby', enabled ? disable.id : info.id)
    toggle.textContent = enabled ? 'כיבוי ומחיקה' : 'הפעלת התוסף'
    dialog.showModal()
  }

  function loadWidget(focus) {
    const script = document.createElement('script')
    script.src = src
    script.referrerPolicy = 'no-referrer'
    script.onload = () => {
      const host = document.getElementById('negishot-ui-host')
      if (!host) return script.onerror()
      launcher.hidden = true
      // The provider's hide option replaces the circle with a much wider text button.
      const restore = host.shadowRoot?.querySelector('.negishot-restore')
      if (restore && document.getElementById('stickyTrial')) {
        new ResizeObserver(([entry]) => {
          document.documentElement.classList.toggle('widgetRestore', entry.contentRect.width > 0)
        }).observe(restore)
      }
      if (focus) host.shadowRoot?.querySelector('.negishot-btn')?.focus()
    }
    script.onerror = () => {
      error.textContent = 'התוסף לא נטען. אפשר לרענן את העמוד כדי לנסות שוב.'
      if (focus && !dialog.open) showSettings()
    }
    document.head.append(script)
  }

  function clearWidget() {
    localStorage.removeItem(prefs)
    localStorage.removeItem('negishot_sid')
    document.cookie = 'negishot_prefs=; Max-Age=0; Path=/; SameSite=Lax'
  }

  function unloadWidget() {
    clearWidget()
    // Negishot writes its preferences on pagehide. Clear again after that handler.
    window.addEventListener('pagehide', clearWidget, { once: true })
    location.reload()
  }

  document.querySelector('.skip')?.after(launcher)
  for (const button of document.querySelectorAll('#widgetLauncher, [data-widget-settings]')) {
    button.hidden = false
    button.setAttribute('aria-haspopup', 'dialog')
    button.addEventListener('click', showSettings)
  }
  document.getElementById('widgetCancel').addEventListener('click', () => dialog.close())
  toggle.addEventListener('click', () => {
    try {
      if (enabled) {
        localStorage.removeItem(consent)
        unloadWidget()
        return
      }
      localStorage.setItem(consent, '1')
    } catch {
      error.textContent = 'אין גישה לאחסון בדפדפן. כדי לשנות את ההגדרה יש לאפשר שמירת נתונים באתר.'
      return
    }
    enabled = true
    dialog.close()
    loadWidget(true)
  })

  // Keep Escape in native dialogs from also opening the provider's panel.
  for (const modal of document.querySelectorAll('dialog')) {
    modal.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') e.stopPropagation()
    })
  }
  window.addEventListener('storage', (e) => {
    if (enabled && (e.key === consent || e.key === null) && e.newValue !== '1') unloadWidget()
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && enabled && localStorage.getItem(consent) !== '1') unloadWidget()
  })
  if (enabled) loadWidget(false)
}
