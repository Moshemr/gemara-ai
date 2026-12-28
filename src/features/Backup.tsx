import { useRef, useState } from 'react'
import { ChevronLeft, Download, Layers, LockKeyhole, RotateCcw, Upload } from 'lucide-react'
import { exportProgress, parseBackup, mergeBackup } from '../utils/backup.ts'
import type { Progress, Change } from '../utils/state.ts'
import { steps } from '../data/megillah/lessons.ts'
import { label } from '../utils/labels.ts'
import { brand } from '../brand.ts'

const count = (n: number, singular: string, plural: string) => (n === 1 ? singular : n + ' ' + plural)

export function Backup({ state, change, more }: { state: Progress; change: Change; more?: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Progress | null>(null)
  const [message, notify] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, confirm] = useState(false)
  const resetButton = useRef<HTMLButtonElement>(null)
  const merge = pending && mergeBackup(state, pending)
  function download() {
    const blob = new Blob([exportProgress(state)], { type: 'application/json' })
    const a = document.createElement('a')
    a.download = 'gemara-megillah-' + new Date().toISOString().slice(0, 10) + '.json'
    a.href = URL.createObjectURL(blob)
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  }
  async function load(file: File) {
    setBusy(true)
    notify('')
    setPending(null)
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error('Too large')
      setPending(parseBackup(await file.text()))
    } catch {
      notify(`לא ניתן לקרוא את הקובץ. יש לבחור גיבוי JSON תקין של ${brand}. המחברת לא השתנתה.`)
    } finally {
      setBusy(false)
    }
  }
  function apply() {
    if (!merge) return
    if (!change(merge.data, 'import')) {
      notify('לא ניתן לשמור את השינויים. הייבוא לא בוצע והמחברת לא השתנתה.')
      return
    }
    setPending(null)
    notify('הייבוא הושלם. אפשר להמשיך מהמקום שנשמר בגיבוי.')
  }
  function finishReset(apply: boolean) {
    confirm(false)
    resetButton.current?.focus()
    if (!apply) return
    notify(
      change({}, 'reset')
        ? 'ההתקדמות אופסה. אפשר להתחיל שוב בדף ד׳. ההערות והסימניות נשמרו.'
        : 'האיפוס לא בוצע. לא ניתן לקרוא או לשמור את המחברת בבטחה. בדקו את הגדרות האחסון בדפדפן.',
    )
  }
  return (
    <section className="backup" aria-label="גיבוי ושחזור">
      {more ? (
        <h2>
          <button onClick={more}>
            <Layers aria-hidden="true" /> גיבוי ושחזור <ChevronLeft aria-hidden="true" />
          </button>
        </h2>
      ) : (
        <p className="muted">
          {change.account ? 'הייבוא ימוזג עם המחברת בחשבון.' : 'המחברת נשמרת בדפדפן הזה בלבד.'} אפשר
          לשמור עותק ולעבור איתו למכשיר אחר. הקובץ קריא וכולל את ההתקדמות, הסימונים וההערות האישיות בגמרא
          ובתוספות.
        </p>
      )}
      <div className="toolRows">
        <button onClick={download}>
          <Download />
          ייצוא גיבוי
          <ChevronLeft aria-hidden="true" />
        </button>
        <button disabled={busy || confirming} onClick={() => input.current?.click()}>
          <Upload />
          ייבוא גיבוי
          <ChevronLeft aria-hidden="true" />
        </button>
        <input
          hidden
          type="file"
          accept=".json,application/json"
          ref={input}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (file) void load(file)
          }}
        />
      </div>
      {more && (
        <p className="muted backupWarning">
          <LockKeyhole aria-hidden="true" />
          קובץ הגיבוי מכיל מידע אישי.
        </p>
      )}
      {pending && merge && (
        <div className="importSummary">
          <strong>אחרי המיזוג</strong>
          <p>
            {count(Object.keys(merge.data.notes).length, 'הערה אחת', 'הערות')} לגמרא ·{' '}
            {count(merge.data.saved.length, 'סימנייה אחת', 'סימניות')} ·{' '}
            {count(merge.data.done.length, 'שלב אחד שנלמד', 'שלבים שנלמדו')}
          </p>
          <p>
            {count(Object.keys(merge.data.tosafotNotes).length, 'הערה אחת', 'הערות')} לתוספות ·{' '}
            {count(merge.data.tosafotDone.length, 'פירוש תוספות אחד שנלמד', 'פירושי תוספות שנלמדו')}
          </p>
          <p>
            {count(merge.data.review.length, 'סימון אחד', 'סימונים')} לחזרה ·{' '}
            {count(merge.data.unclear.length + merge.data.tosafotUnclear.length, 'סימון אחד', 'סימונים')}{' '}
            ״לא הבנתי״
          </p>
          {merge.conflicts > 0 && <p>נמצאו הערות שונות לאותו קטע. שני הנוסחים יישמרו זה לצד זה.</p>}
          <p>הגדרות התצוגה ומקום הלימוד יילקחו מהגיבוי.</p>
          <p>{label(steps.find((s) => s.id === pending.current)!)}</p>
          <div className="actions">
            <button className="primary" onClick={apply}>
              אישור ומיזוג
            </button>
            <button
              className="secondary"
              onClick={() => {
                setPending(null)
                notify('')
              }}
            >
              ביטול
            </button>
          </div>
        </div>
      )}
      <div className="resetProgress">
        <button
          ref={resetButton}
          className="secondary danger"
          aria-expanded={confirming}
          disabled={busy || !!pending}
          onClick={() => {
            notify('')
            confirm(!confirming)
          }}
        >
          <RotateCcw aria-hidden="true" />
          איפוס התקדמות
        </button>
        {confirming && (
          <div
            className="resetConfirm"
            role="group"
            aria-labelledby="resetTitle"
            aria-describedby="resetDetails"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                finishReset(false)
              }
            }}
          >
            <h4 id="resetTitle">להתחיל מחדש בדף ד׳?</h4>
            <p id="resetDetails">
              {change.account
                ? 'האיפוס יחול על החשבון בכל המכשירים לאחר הסנכרון.'
                : 'האיפוס יחול בדפדפן הזה בלבד.'}{' '}
              יימחקו מקום הלימוד וסימוני ההשלמה של שלבים, תוספות ודפים. ההערות, הסימניות, סימוני החזרה
              ו״לא הבנתי״ והגדרות התצוגה יישמרו. כדי לשחזר את ההתקדמות בהמשך, ייצאו גיבוי לפני האיפוס.
            </p>
            <div className="actions">
              <button className="secondary" autoFocus onClick={() => finishReset(false)}>
                ביטול
              </button>
              <button className="primary" onClick={() => finishReset(true)}>
                אישור איפוס
              </button>
            </div>
          </div>
        )}
      </div>
      <div role="status">{message}</div>
    </section>
  )
}
