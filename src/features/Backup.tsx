import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { exportProgress, parseBackup, mergeBackup } from '../utils/backup.ts'
import { storageKey, type Progress, type Change } from '../utils/state.ts'
import { steps } from '../data/megillah/lessons.ts'
import { label } from '../utils/labels.ts'

export function Backup({ state, change }: { state: Progress; change: Change }) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Progress | null>(null)
  const [message, notify] = useState('')
  const [busy, setBusy] = useState(false)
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
      notify('לא ניתן לקרוא את הקובץ. יש לבחור גיבוי JSON תקין של גמרא חיה. המחברת לא השתנתה.')
    } finally {
      setBusy(false)
    }
  }
  function apply() {
    if (!merge) return
    try {
      // setItem is atomic. Keep the in-memory state intact if storage is full or disabled.
      localStorage.setItem(storageKey, JSON.stringify(merge.data))
    } catch {
      notify('אין מקום פנוי או שהאחסון חסום. הייבוא לא בוצע והמחברת לא השתנתה.')
      return
    }
    change(merge.data)
    setPending(null)
    notify('הייבוא הושלם. אפשר לסגור את המחברת ולהמשיך מהמקום שנשמר בגיבוי.')
  }
  return (
    <section className="backup" aria-label="גיבוי והעברה">
      <h3>גיבוי והעברה</h3>
      <p className="muted">
        המחברת נשמרת בדפדפן הזה בלבד. למעבר למכשיר או לאתר אחר, ייצאו קובץ וייבאו אותו שם. הקובץ כולל את
        ההערות האישיות שלכם.
      </p>
      <div className="actions">
        <button className="secondary" onClick={download}>
          <Download />
          ייצוא גיבוי
        </button>
        <button className="secondary" disabled={busy} onClick={() => input.current?.click()}>
          <Upload />
          ייבוא גיבוי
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
      {pending && merge && (
        <div className="importSummary">
          <strong>אחרי המיזוג</strong>
          <p>
            {Object.keys(merge.data.notes).length} הערות · {merge.data.saved.length} סימניות ·{' '}
            {merge.data.done.length} שלבים שנלמדו · {merge.data.review.length} לחזרה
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
      <div role="status">{message}</div>
    </section>
  )
}
