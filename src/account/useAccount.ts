import { useEffect, useState } from 'react'
import type { AccountState } from './session.ts'

export function useAccount(portable: boolean) {
  const [current, set] = useState<AccountState>()
  const [enabled, enable] = useState(false)
  const [message, report] = useState(() => {
    if (location.hash === '#account=expired') return 'החיבור לחשבון הסתיים. התחברו שוב להמשך הסנכרון.'
    if (location.hash === '#account=error') return 'הכניסה לא הושלמה. אפשר לנסות שוב או להמשיך כאורחים.'
    if (location.hash.startsWith('#account=')) return 'פותחים את האזור האישי…'
    return ''
  })
  useEffect(() => {
    if (portable) return
    let stop: (() => void) | undefined
    let disposed = false
    async function start() {
      if (stop || disposed || !navigator.onLine) return
      try {
        const response = await fetch('/learn/account.json', {
          cache: 'no-store',
          signal: AbortSignal.timeout(12000),
        })
        if (!response.ok) throw new Error()
        const { enabled, profile, mailAvailable } = await response.json()
        if (disposed) return
        enable(!!enabled)
        if (!profile) return
        const { connect } = await import('./session.ts')
        if (disposed || stop) return
        stop = connect(profile, mailAvailable, set)
        report('')
      } catch {
        if (location.hash.startsWith('#account='))
          report('לא ניתן לפתוח את החשבון. בדקו את החיבור ואת האחסון בדפדפן ורעננו את הדף.')
      }
    }
    const mail = /^#mail=(confirm|stop)\.([a-f\d-]{36})$/.exec(location.hash)
    if (mail) {
      history.replaceState(null, '', location.pathname)
      report('מעדכנים את העדפות הדיוור…')
      void fetch('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: mail[1], token: mail[2] }),
        signal: AbortSignal.timeout(12000),
      })
        .then((res) =>
          res.ok
            ? mail[1] === 'stop'
              ? 'תזכורות הלימוד הופסקו.'
              : 'ההרשמה לעדכונים אושרה.'
            : 'הקישור אינו בתוקף. אפשר לשנות את ההעדפות באזור האישי.',
        )
        .catch(() => 'אין חיבור. פתחו שוב את הקישור מהמייל לאחר החיבור לרשת.')
        .then(async (result) => {
          await start()
          report(result)
        })
    } else void start()
    window.addEventListener('online', start)
    return () => {
      disposed = true
      stop?.()
      window.removeEventListener('online', start)
    }
  }, [portable])
  return { current, enabled, message }
}
