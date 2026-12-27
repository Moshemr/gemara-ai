import { useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  BookCheck,
  ChevronLeft,
  CircleCheck,
  CloudUpload,
  Download,
  MessageCircleQuestion,
  NotebookPen,
  ShieldCheck,
} from 'lucide-react'
import type { GuestMerge } from '../account/personal.ts'
import type { Snapshot } from '../account/types.ts'
import { pageName, steps } from '../data/megillah/lessons.ts'
import { dafNumber } from '../data/megillah/folio.ts'
import { AccountScreen } from './AccountScreen.tsx'

export function MergePreview({ merge, profile }: { merge: GuestMerge; profile: Snapshot }) {
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [details, expand] = useState(false)
  const { guest, done, notes } = merge
  const name = profile.settings.displayName
  const spot = steps.find((step) => step.id === guest.current)
  const unclear = guest.unclear.length + guest.tosafotUnclear.length
  const manual = guest.manualDafim.length
  const more =
    guest.saved.length +
    guest.review.length +
    guest.tosafotDone.length +
    (guest.tosafotStarred?.length ?? 0)
  async function run(task: () => Promise<void> | void) {
    if (busy) return
    report('')
    wait(true)
    try {
      await task()
    } catch (e) {
      report(e instanceof Error ? e.message : 'לא ניתן להשלים את הפעולה. נסו שוב.')
    } finally {
      wait(false)
    }
  }
  function skip() {
    void run(merge.skip)
  }
  return (
    <AccountScreen label="אישור מיזוג" close={skip} disabled={busy} back>
      <div className="setupCard mergeCard" aria-busy={busy}>
        <div className="accountMedal">
          <CloudUpload aria-hidden="true" />
        </div>
        <h1>לצרף את הלימוד לחשבון?</h1>
        <p>במכשיר משותף חשוב לוודא שהנתונים שלך.</p>
        <div className="mergeOwner">
          <span aria-hidden="true">{Array.from(name)[0]}</span>
          <div>
            <bdi>{name}</bdi>
            <small dir="ltr">{profile.email}</small>
          </div>
          <button disabled={busy} onClick={() => run(merge.switchAccount)}>
            החלפת חשבון
          </button>
        </div>
        <div className="mergeBox">
          <div>
            <b>מה יעבור לחשבון?</b>
            <button aria-expanded={details} onClick={() => expand(!details)}>
              {details ? 'סגירה' : 'פירוט'}
              <ChevronLeft aria-hidden="true" />
            </button>
          </div>
          <div className="mergeCounts">
            <span>
              <CircleCheck aria-hidden="true" />
              {done === 1 ? 'שלב אחד שהושלם' : done + ' שלבים שהושלמו'}
            </span>
            <span>
              <NotebookPen aria-hidden="true" />
              {notes === 1 ? 'הערה אחת במחברת' : notes + ' הערות במחברת'}
            </span>
            <span>
              <BookCheck aria-hidden="true" />
              {manual === 1 ? 'דף שסומן ידנית' : manual + ' דפים שסומנו ידנית'}
            </span>
            <span>
              <MessageCircleQuestion aria-hidden="true" />
              {unclear === 1 ? 'סימון ״לא הבנתי״' : unclear + ' סימוני ״לא הבנתי״'}
            </span>
          </div>
          {(details || more > 0) && (
            <div className="mergeDetail">
              {manual > 0 && details && (
                <p>סימון ידני · {guest.manualDafim.map(dafNumber).join(' · ')}</p>
              )}
              <p>
                {guest.saved.length} סימניות · {guest.review.length} לחזרה · {guest.tosafotDone.length}{' '}
                תוספות שנלמדו · {guest.tosafotStarred?.length ?? 0} בכוכב
              </p>
              {details && (
                <p>
                  גם העדפות התצוגה יצורפו. אם כבר שמרת מיקום או העדפות בחשבון, הם יישמרו. הערות שנמחקו
                  בחשבון לא יחזרו.
                </p>
              )}
            </div>
          )}
          {spot && (
            <div className="mergePlace">
              <BookOpen aria-hidden="true" />
              נקודת עצירה
              <b>
                מגילה, דף {pageName(spot.ref)} · שלב {spot.index + 1}
              </b>
            </div>
          )}
        </div>
        <p className="mergeSafety">
          <ShieldCheck aria-hidden="true" />
          נשמור גיבוי במכשיר לפני המיזוג. אם המיזוג ייכשל, הלימוד שלך יישאר במכשיר.
        </p>
        <button className="mergeDownload" onClick={() => run(merge.download)} disabled={busy}>
          <Download aria-hidden="true" />
          הורדת עותק גיבוי
        </button>
        {error && <p role="alert">{error}</p>}
        <button className="accountAction" onClick={() => run(merge.accept)} disabled={busy}>
          גיבוי ומיזוג לחשבון
          <ArrowLeft aria-hidden="true" />
        </button>
        <button className="accountSkip" onClick={skip} disabled={busy}>
          המשך בלי למזג
        </button>
      </div>
    </AccountScreen>
  )
}
