import { memo, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  LibraryBig,
  MessageCircleQuestion,
  Waypoints,
  MonitorSmartphone,
  X,
} from 'lucide-react'
import { GoogleMark } from '../components/GoogleMark.ts'
import { brand, brandParts, slogan } from '../brand.ts'
import { pageName } from '../data/megillah/folio.ts'
import type { Position } from '../data/megillah/directory.ts'
import { completedDafim, totalDafim } from './TractateProgress.tsx'
import type { Panel } from './Panels.tsx'
import type { Progress } from '../utils/state.ts'
import { dafNumber } from '../data/megillah/folio.ts'

const calendar = new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})
function hebrewDate() {
  const parts = calendar.formatToParts(new Date())
  const part = (name: string) => parts.find((x) => x.type === name)?.value
  const day = Number(part('day'))
  return day
    ? [part('weekday'), dafNumber(day) + ' ' + part('month')]
    : [part('weekday'), calendar.format(new Date())]
}

// Decorative linework. All readable content stays in the HTML.
export const Frontispiece = memo(function Frontispiece() {
  return (
    <svg className="homeBook" viewBox="0 0 210 205" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id="leaves">
          <stop stopColor="#e3c88b" />
          <stop offset=".22" stopColor="#fcf1d8" />
          <stop offset=".85" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#d6b47b" />
        </linearGradient>
        <linearGradient id="binding" x2="0.7" y2="1">
          <stop stopColor="#254465" />
          <stop offset="1" stopColor="#081930" />
        </linearGradient>
        <g id="folioHalf">
          <path
            d="M100 159Q59 130 9 147L4 53Q55 34 100 59"
            fill="url(#binding)"
            stroke="#05182d"
            strokeWidth="3"
          />
          <path d="M100 155Q57 126 11 143L6 55Q53 40 100 62" stroke="#e4bf71" strokeWidth="1.5" />
          <path d="M100 150Q63 122 16 137L11 47Q57 31 100 59Z" fill="#daba77" stroke="#9a7027" />
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d="M100 148Q60 120 17 135L12 46Q56 31 100 59"
              transform={'translate(0 ' + -2 * i + ')'}
              stroke="#a78442"
              strokeWidth=".65"
              fill="#fff0cd"
            />
          ))}
          <path
            d="M100 137Q64 108 16 125L10 33Q57 14 100 46Z"
            fill="url(#leaves)"
            stroke="#b79551"
            strokeWidth="1.2"
          />
          <path d="M92 124Q59 103 22 115L17 39Q55 25 92 50Z" stroke="#c3974d" />
          <path d="M86 53Q54 34 23 44M88 116Q57 98 27 107" stroke="#d2aa61" strokeWidth="1.4" />
          <path d="m48 49 7 -3 7 6 -7 2Z" fill="#ad833b" />
          {Array.from({ length: 13 }, (_, i) => (
            <path
              key={i}
              d="M24 51Q39 47 51 50M58 51Q74 55 86 61"
              transform={'translate(' + i * 0.32 + ' ' + i * 4.25 + ')'}
              stroke="#896d3c"
              strokeWidth={i % 4 === 0 ? 1.8 : 1}
              opacity=".78"
            />
          ))}
        </g>
        <g id="sprig" stroke="#b38636" strokeWidth="1.3">
          <path d="M2 191Q56 189 90 144" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g
              key={i}
              transform={
                'translate(' +
                (9 + i * 14) +
                ' ' +
                (190 - i * i * 1.6) +
                ') rotate(' +
                (-8 - i * 9) +
                ')'
              }
            >
              <path d="M0 0Q-13 -9 -8 -22Q4 -14 0 0Z" fill="#e9d3a5" />
              <path d="M4 0Q7 12 21 15Q14 0 4 0Z" fill="#e3c88e" />
            </g>
          ))}
        </g>
      </defs>
      <circle cx="100" cy="98" r="92" stroke="#d6b978" opacity=".6" />
      <circle cx="100" cy="98" r="85" stroke="#c3a15c" strokeDasharray="2 5" />
      <use href="#sprig" />
      <g transform="translate(5 16) rotate(-13 100 100)">
        <use href="#folioHalf" />
        <use href="#folioHalf" transform="translate(200 0) scale(-1 1)" />
        <path d="M96 139Q100 141 104 139L104 157Q100 160 96 157Z" fill="#a77e36" />
        <path d="M100 47V138" stroke="#b19355" strokeWidth="1.5" />
        <path d="M99 107L94 173L101 166L106 173L103 103Z" fill="#b8852f" stroke="#98651e" />
      </g>
    </svg>
  )
})

const hintKey = 'gemara.loginHint'

export function GuestSync({ signIn }: { signIn?: () => void }) {
  const [dismissed, hide] = useState(() => {
    try {
      // The old "yes" only meant the previous hint had been displayed.
      return localStorage.getItem(hintKey) === 'dismissed'
    } catch {
      return false
    }
  })
  if (dismissed) return null

  function dismiss() {
    hide(true)
    try {
      localStorage.setItem(hintKey, 'dismissed')
    } catch {
      // Keep the notice closed for this visit even if storage is unavailable.
    }
    document
      .querySelector<HTMLButtonElement>('#home .continueStudy, #home .dashText button')
      ?.focus({ preventScroll: true })
  }

  return (
    <aside className="guestSync" aria-label="שמירה וסנכרון">
      <MonitorSmartphone aria-hidden="true" />
      <p>
        ההתקדמות והמחברת נשמרות רק בדפדפן הזה.
        {signIn && <span>התחברו לסנכרון בין מכשירים.</span>}
      </p>
      {signIn && (
        <button type="button" className="guestLogin" onClick={signIn} aria-haspopup="dialog">
          <GoogleMark />
          <span>
            התחברות עם <bdi>Google</bdi>
          </span>
        </button>
      )}
      <button type="button" className="guestClose" aria-label="סגירת הודעת הסנכרון" onClick={dismiss}>
        <X aria-hidden="true" />
      </button>
    </aside>
  )
}

export function Home({
  state,
  entry,
  started,
  guestNotice,
  storageError,
  learn,
  open,
}: {
  state: Progress
  entry: Position
  started: boolean
  guestNotice: ReactNode
  storageError: boolean
  learn: () => void
  open: (panel: Panel) => void
}) {
  const flags = state.unclear.length + state.tosafotUnclear.length
  const [day, date] = hebrewDate()
  const [first, second] = brandParts
  return (
    <main id="home" className="homePage" tabIndex={-1}>
      <div className="frontCover">
        <div className="hero">
          <svg
            className="rosette"
            viewBox="-104 -104 208 208"
            stroke="currentColor"
            fill="none"
            aria-hidden="true"
          >
            {[66, 70, 79, 96, 100].map((r) => (
              <circle r={r} key={r} strokeWidth=".45" />
            ))}
            {Array.from({ length: 24 }, (_, i) => (
              <path
                key={i}
                transform={'rotate(' + 15 * i + ')'}
                d="M0 0Q38 -29 64 0Q38 29 0 0M70 0l5 -4 4 4 -4 4zm12 0 7 -6 7 6 -7 6Z"
                strokeWidth=".45"
              />
            ))}
          </svg>
          <div className="heroName">
            <h1 aria-label={brand}>
              {first} <span>{second}</span>
            </h1>
            <svg viewBox="0 0 200 40" className="swash" aria-hidden="true">
              <path
                d="M7 4C-15 37 56 39 118 22C206 -3 206 40 160 31C131 25 113 10 86 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M8 23Q35 42 118 21Q44 47 8 23M12 2l2 6 5 1 -5 2 -2 6 -2 -6 -5 -2 5 -1Z"
                fill="currentColor"
              />
            </svg>
            <p>{slogan}</p>
          </div>
          <div className="daily">
            <CalendarDays aria-hidden="true" />
            <span>{day}</span>
            <b>{date}</b>
          </div>
        </div>
        <ResumeCard
          storageError={storageError}
          state={state}
          entry={entry}
          started={started}
          learn={learn}
        />
      </div>
      {guestNotice}
      <section className="quickStudy" aria-labelledby="my-study">
        <div className="row">
          <h2 id="my-study">הלימוד שלי</h2>
          <button onClick={() => open('map')}>
            למפת המסכת <ArrowLeft />
          </button>
        </div>
        <div className="homeGrid">
          <button onClick={() => open('unclear')}>
            <MessageCircleQuestion />
            <b>לא הבנתי</b>
            <small>
              {flags === 1 ? 'קטע אחד לחזרה' : flags ? flags + ' קטעים לחזרה' : 'אין קטעים לחזרה'}
            </small>
          </button>
          <button onClick={() => open('concepts')}>
            <LibraryBig />
            <b>מושגי יסוד</b>
            <small>מילון הלימוד</small>
          </button>
          <button onClick={() => open('timeline')}>
            <Waypoints />
            <b>ציר הזמן</b>
            <small>תקופות וחכמים</small>
          </button>
        </div>
      </section>
    </main>
  )
}

export function ResumeCard({
  state,
  entry,
  started,
  learn,
  storageError = false,
}: {
  state: Progress
  entry: Position
  started: boolean
  learn: () => void
  storageError?: boolean
}) {
  const count = completedDafim(state).length
  const percent = Math.round((count / totalDafim) * 1000) / 10
  return (
    <section className="continueCard" aria-labelledby="resume-title">
      <div className="continueTop">
        <Frontispiece />
        <div className="resumeInfo">
          <div className="eyebrow">
            <BookOpen /> {started ? 'המקום שלי' : 'מתחילים בדף ד׳'}
          </div>
          <h2 id="resume-title">מסכת מגילה</h2>
          <div className="where">
            <span>דף {pageName(entry.ref)}</span>
            <span>
              שלב {entry.index + 1} מתוך {entry.lesson.steps.length}
            </span>
          </div>
          <p>{entry.lesson.title}</p>
        </div>
      </div>
      <div className="homeProgress" aria-label="התקדמות במסכת">
        <div>
          <span>התקדמות במסכת</span>
          <bdi>{percent}%</bdi>
        </div>
        <div className="meter">
          <progress value={count} max={totalDafim} aria-label="דפי גמרא שהושלמו" />
          <span>
            {count} מתוך {totalDafim} דפים הושלמו
          </span>
        </div>
      </div>
      <button className="continueStudy" onClick={learn}>
        <BookOpen />
        {started ? 'המשך לימוד' : 'התחילו ללמוד'}
        <ArrowLeft />
      </button>
      {storageError && <p className="localNotice">אין גישה לאחסון. שינויים יישמרו רק עד לרענון.</p>}
    </section>
  )
}
