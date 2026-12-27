import { BookOpenText } from 'lucide-react'
import { steps } from '../data/megillah/lessons.ts'
import { dafNumber } from '../data/megillah/folio.ts'
import type { Progress } from '../utils/state.ts'
import '../styles/helpers.css'

export const totalDafim = 31
export function completedDafim(state: Progress): number[] {
  const done = new Set(state.manualDafim)
  for (const daf of [4, 5]) {
    const dafSteps = steps.filter((s) => s.ref.split('.')[0].slice(0, -1) === String(daf))
    if (dafSteps.length && dafSteps.every((s) => state.done.includes(s.id))) done.add(daf)
  }
  return [...done].sort((a, b) => a - b)
}
export function TractateProgress({ state }: { state: Progress }) {
  const count = completedDafim(state).length
  const percent = Math.round((count / totalDafim) * 1000) / 10
  return (
    <section className="tractateProgress" aria-label="התקדמות במסכת מגילה">
      <div className="tpHead">
        <b className="tpTitle"><BookOpenText aria-hidden="true" /> מסכת מגילה</b>
        <strong>{percent}%</strong>
      </div>
      <div className="tpBar" role="progressbar" aria-valuenow={count} aria-valuemin={0} aria-valuemax={totalDafim} aria-label={`${count} מתוך ${totalDafim} דפים הושלמו`}>
        <i style={{ width: `${(count / totalDafim) * 100}%` }} />
      </div>
      <small>{count} מתוך {totalDafim} דפים הושלמו</small>
    </section>
  )
}
export function DafMarking({ state, change }: { state: Progress; change: (p: Partial<Progress>) => void }) {
  const auto = new Set(completedDafim({ ...state, manualDafim: [] }))
  return (
    <section className="dafMarking">
      <h4>סימון דפים שנלמדו מחוץ לאתר</h4>
      <p>מסכת מגילה: דף ב׳ עד ל״ב ע״א, {totalDafim} דפים. כל דף נספר פעם אחת.</p>
      <div className="dafGrid">
        {Array.from({ length: totalDafim }, (_, i) => i + 2).map((daf) => {
          const manual = state.manualDafim.includes(daf)
          const isAuto = auto.has(daf)
          return (
            <button key={daf} aria-pressed={manual || isAuto} disabled={isAuto}
              title={isAuto ? 'הושלם באתר' : manual ? 'סומן ידנית, לחיצה מבטלת' : 'סימון כנלמד מחוץ לאתר'}
              onClick={() => change({ manualDafim: manual ? state.manualDafim.filter((d) => d !== daf) : [...state.manualDafim, daf] })}>
              {dafNumber(daf)}{isAuto ? ' ✓' : ''}
            </button>
          )
        })}
      </div>
    </section>
  )
}
const eras = [
  ['אנשי כנסת הגדולה', 'המאות ה־5–3 לפנה״ס', 'עזרא הסופר', 'תקנת תפילות וקריאת התורה'],
  ['תנאים', 'כ־10–220 לספירה', 'רבי יהודה הנשיא', 'המשנה נערכת'],
  ['אמוראים', '220–500', 'רבי יהושע בן לוי', 'הגמרא מתהווה'],
  ['סבוראים', '500–600', 'רב סימונא', 'חתימת התלמוד'],
  ['גאונים', '600–1040', 'רב סעדיה גאון', 'ישיבות בבל'],
  ['ראשונים', '1040–1500', 'רש״י', 'פירושי הגמרא'],
  ['אחרונים', '1500 ועד ימינו', 'החפץ חיים', 'הלכה ומוסר'],
] as const
export function Timeline({ highlight }: { highlight?: string }) {
  const active = highlight === 'תנא' ? 'תנאים' : highlight === 'אמורא' ? 'אמוראים' : highlight
  return (
    <section className="timeline" aria-label="ציר הזמן של חכמי ישראל">
      <p className="timelineNote">התאריכים בקירוב, וקיימות שיטות תיארוך שונות.</p>
      <ol>
        {eras.map(([name, years, example, note]) => (
          <li key={name} className={name === active ? 'active' : ''} aria-current={name === active ? 'true' : undefined}>
            <span className="tlDot" aria-hidden="true" />
            <div>
              <h3>{name}</h3>
              <b>{years}</b>
              <p>{note} · {example}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
