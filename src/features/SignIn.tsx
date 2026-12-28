import {
  BookmarkCheck,
  ChartNoAxesColumnIncreasing,
  NotebookPen,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { brand, brandParts, slogan } from '../brand.ts'
import { GoogleMark } from '../components/GoogleMark.ts'
import { origin } from '../urls.ts'
import { AccountScreen } from './AccountScreen.tsx'
import { Dedication, Ornament } from './AccountArt.tsx'
import '../styles/login.css'

function Divider() {
  return (
    <svg className="brandDivider" aria-hidden="true" viewBox="0 0 210 18" fill="none">
      <path d="M4 9H89M121 9H206M105 2L112 9L105 16L98 9Z" stroke="currentColor" />
      <path
        d="M50 9Q86 9 94 6L90 9L94 12Q86 9 50 9M160 9Q124 9 116 6L120 9L116 12Q124 9 160 9M105 5L108 9L105 13L102 9Z"
        fill="currentColor"
      />
    </svg>
  )
}
function Emblem() {
  return (
    <div className="loginEmblem" aria-hidden="true">
      <svg viewBox="-125 -83 250 141" fill="none" stroke="currentColor" strokeLinejoin="round">
        <g opacity=".75">
          {Array.from({ length: 25 }, (_, i) => (
            <path
              key={i}
              d={'M0 -42v-' + (i % 4 === 0 ? 20 : i % 2 ? 7 : 13)}
              transform={'translate(0 -7) rotate(' + (i - 12) * 7.5 + ')'}
              strokeWidth=".85"
            />
          ))}
        </g>
        <path d="M-68 18A72 72 0 0 1 68 18" strokeWidth=".8" opacity=".66" />
        <path d="M0 -80Q1 -72 8 -71Q1 -70 0 -62Q-1 -70 -8 -71Q-1 -72 0 -80Z" fill="currentColor" />
        {[-1, 1].map((d) => (
          <g key={d} transform={'scale(' + d + ' 1)'} strokeWidth="1.2">
            <path d="M4 42H122Q94 42 82 25Q68 6 57 19Q52 26 62 26Q65 26 62 22M60 37Q77 37 85 26Q91 20 98 23Q106 27 102 32Q98 37 94 32M106 42Q83 39 78 28Q76 20 66 20M73 42L79 37L85 42" />
            <path d="M50 -50L52 -47L50 -44L48 -47Z" fill="currentColor" />
          </g>
        ))}
      </svg>
      <img src="/learn/book.svg" alt="" />
    </div>
  )
}
export function SignIn({ close, guest }: { close: () => void; guest: () => void }) {
  const start =
    '/auth/google/start?' +
    new URLSearchParams({ returnTo: location.pathname + location.search + location.hash })
  return (
    <AccountScreen login label="התחברות" close={close}>
      <div className="loginPanel">
        <div className="loginOrnaments">
          <Ornament className="accountOrn topOrn" />
          <Ornament className="accountOrn bottomOrn" />
        </div>
        <Emblem />
        <div className="loginName">
          <span>{brandParts[0]}</span> <span>{brandParts[1]}</span>
        </div>
        <Divider />
        <p>{slogan}</p>
        <div className="loginBenefits">
          <span>
            <BookmarkCheck aria-hidden="true" />
            שמירת מקום
          </span>
          <span>
            <NotebookPen aria-hidden="true" />
            מחברת אישית
          </span>
          <span>
            <ChartNoAxesColumnIncreasing aria-hidden="true" />
            קצב אישי
          </span>
        </div>
      </div>
      <div className="loginBody">
        <div className="loginIntro">
          <Divider />
          <h1>ברוכים הבאים ל{brand}</h1>
          <p>
            בהתחברות עם <bdi>Google</bdi> ההתקדמות והמחברת שלך זמינות בכל מכשיר.
          </p>
        </div>
        <a href={start} className="googleButton">
          <GoogleMark />
          <span>
            המשך עם <bdi>Google</bdi>
          </span>
        </a>
        <div className="loginOr">או</div>
        <button className="continueGuest" onClick={guest}>
          <UserRound aria-hidden="true" />
          המשך כאורח
        </button>
        <div className="loginPrivacy">
          <ShieldCheck aria-hidden="true" />
          <div>
            <strong>הפרטיות שלך נשמרת</strong>
            <p>נבקש מ־Google רק שם, כתובת מייל ותמונת פרופיל. אין לנו גישה לתיבת ה־Gmail שלך.</p>
          </div>
        </div>
        <div className="loginLegal">
          בהתחברות מאשרים את{' '}
          <a href={origin + '/terms/'} target="_blank" rel="noreferrer">
            תנאי השימוש
          </a>{' '}
          ואת{' '}
          <a href={origin + '/privacy/'} target="_blank" rel="noreferrer">
            מדיניות הפרטיות
          </a>
        </div>
        <Dedication />
      </div>
    </AccountScreen>
  )
}
