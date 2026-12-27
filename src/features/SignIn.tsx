import { ShieldCheck } from 'lucide-react'
import { Modal } from '../components/ui.tsx'
import { origin } from '../urls.ts'

export function SignIn({ close }: { close: () => void }) {
  const start =
    '/auth/google/start?' +
    new URLSearchParams({ returnTo: location.pathname + location.search + location.hash })
  return (
    <Modal title="התחברות" close={close}>
      <div className="signIn">
        <ShieldCheck aria-hidden="true" />
        <h3>הלימוד שלך בכל מכשיר</h3>
        <p>המחברת, המקום שבו עצרת וקצב הלימוד יישמרו בחשבון ויסתנכרנו בין הטלפון למחשב.</p>
        <p>
          נקבל מ־Google שם, כתובת דוא״ל ותמונת פרופיל כדי לזהות אותך. אין לנו גישה לסיסמה או לתיבת הדואר
          שלך.
        </p>
        <p>
          בכניסה נמזג את ההערות וההתקדמות שבדפדפן הזה לחשבון שבחרת. במכשיר משותף כדאי לבדוק שהמחברת שלך.
        </p>
        <a href={start} className="googleButton">
          <svg viewBox="0 0 18 18" width="20" height="20" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M17.64 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.909c1.702-1.567 2.683-3.875 2.683-6.614Z"
            />
            <path
              fill="#34A853"
              d="M9 18c2.43 0 4.468-.806 5.957-2.181l-2.909-2.258c-.806.54-1.837.859-3.048.859-2.344 0-4.329-1.584-5.036-3.711H.957v2.332A9 9 0 0 0 9 18Z"
            />
            <path
              fill="#FBBC05"
              d="M3.964 10.709a5.41 5.41 0 0 1 0-3.418V4.959H.957a9.004 9.004 0 0 0 0 8.082Z"
            />
            <path
              fill="#EA4335"
              d="M9 3.58c1.321 0 2.507.454 3.44 1.346l2.581-2.58C13.464.891 11.427 0 9 0A9 9 0 0 0 .957 4.959l3.007 2.332C4.671 5.164 6.656 3.58 9 3.58Z"
            />
          </svg>
          המשך עם Google
        </a>
        <button className="textButton" onClick={close}>
          המשך כאורח
        </button>
        <small>
          בהמשך הכניסה מסכימים ל
          <a href={origin + '/terms/'} target="_blank" rel="noreferrer">
            תנאי השימוש
          </a>{' '}
          ול
          <a href={origin + '/privacy/'} target="_blank" rel="noreferrer">
            מדיניות הפרטיות
          </a>
          . דיוור ותזכורות דורשים הסכמה נפרדת.
        </small>
      </div>
    </Modal>
  )
}
