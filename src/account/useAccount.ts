import { useEffect, useState } from 'react'
import type { AccountState } from './session.ts'

const callback = () => location.hash === '#account=new' || location.hash === '#account=returning'
const failed = 'הכניסה לא הושלמה. אפשר לנסות שוב או להמשיך כאורחים.'

export function useAccount(portable: boolean) {
  const [loading, wait] = useState(() => !portable && callback())
  const [current, set] = useState<AccountState>()
  // Wait for the profile check before showing a local-only notice to a guest.
  const [enabled, enable] = useState<boolean | undefined>(portable ? false : undefined)
  const [learningEnabled, track] = useState(false)
  const [message, report] = useState(() => {
    if (location.hash === '#account=expired') return 'החיבור לחשבון הסתיים. התחברו שוב להמשך הסנכרון.'
    if (location.hash === '#account=error') return failed
    return ''
  })
  useEffect(() => {
    if (portable) return
    let stop: (() => void) | undefined
    let disposed = false
    let pending = false
    async function start() {
      if (stop || disposed || pending) return
      const login = callback()
      pending = true
      track(false)
      try {
        if (!navigator.onLine) throw new Error()
        const signal = AbortSignal.timeout(12000)
        const response = await fetch('/learn/account.json', {
          cache: 'no-store',
          signal,
        })
        if (!response.ok) throw new Error()
        const { enabled, profile, mailAvailable, learningEnabled } = await response.json()
        if (disposed) return
        if (!profile) {
          enable(!!enabled && navigator.onLine)
          if (login) report(failed)
          else track(enabled === true && learningEnabled === true)
          return
        }
        // A stalled module download should not trap the callback on a spinner.
        signal.throwIfAborted()
        const { connect } = await Promise.race([
          import('./session.ts'),
          new Promise<never>((_, reject) => signal.addEventListener('abort', reject, { once: true })),
        ])
        if (disposed || stop || signal.aborted) return
        stop = connect(profile, mailAvailable, set)
        enable(!!enabled)
        track(learningEnabled === true && !!profile.csrf)
        report('')
      } catch {
        if (!disposed) enable(false)
        if (login && !disposed)
          report('לא ניתן לפתוח את החשבון. בדקו את החיבור ואת האחסון בדפדפן ורעננו את הדף.')
      } finally {
        pending = false
        if (!disposed) wait(false)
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
    function offline() {
      if (!stop) enable(false)
    }
    window.addEventListener('online', start)
    window.addEventListener('offline', offline)
    return () => {
      disposed = true
      stop?.()
      window.removeEventListener('online', start)
      window.removeEventListener('offline', offline)
    }
  }, [portable])
  return { current, enabled, message, loading, learningEnabled }
}
