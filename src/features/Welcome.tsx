import { useState } from 'react'
import { ArrowLeft, BookOpen, Files, SlidersHorizontal, Target, CircleCheck } from 'lucide-react'
import type { Personal } from '../account/personal.ts'
import { AccountScreen } from './AccountScreen.tsx'

const choices = [
  ['daf', 'דף בשבוע', BookOpen],
  ['amud', '3 עמודים בשבוע', Files],
  ['custom', 'יעד אחר', SlidersHorizontal],
] as const

export function Welcome({
  personal,
  learn,
  close,
}: {
  personal: Personal
  learn: () => void
  close: () => void
}) {
  const [name, setName] = useState(personal.profile.settings.displayName)
  const [edit, editName] = useState(false)
  const [choice, choose] = useState<(typeof choices)[number][0]>()
  const [unit, setUnit] = useState<'daf' | 'amud'>('amud')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, report] = useState(false)
  const displayName = name.trim()
  const target = choice === 'custom' ? Number(amount) : choice === 'daf' ? 1 : choice === 'amud' ? 3 : 0
  function skip() {
    close()
    learn()
  }
  const valid = !!choice && !!displayName && Number.isInteger(target) && target > 0 && target <= 31
  async function submit() {
    if (!valid || busy) return
    report(false)
    setBusy(true)
    try {
      await personal.save({
        ...personal.profile.settings,
        displayName,
        paceType: choice === 'custom' ? unit : choice,
        paceTarget: target,
      })
      skip()
    } catch {
      report(true)
      setBusy(false)
    }
  }
  return (
    <AccountScreen label="ברוכים הבאים" close={skip} disabled={busy}>
      <form
        className="setupCard welcomeCard"
        aria-busy={busy}
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <div className="accountMedal">
          <Target aria-hidden="true" />
        </div>
        <h1>
          {displayName ? (
            <>
              שלום, <bdi>{displayName}</bdi>
            </>
          ) : (
            'שלום'
          )}
        </h1>
        {edit ? (
          <label className="nameEdit">
            שם לתצוגה
            <input
              value={name}
              autoFocus
              required
              autoComplete="nickname"
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        ) : (
          <div className="nameFrom">
            השם מחשבון Google <span>·</span>{' '}
            <button type="button" disabled={busy} onClick={() => editName(true)}>
              עריכת השם
            </button>
          </div>
        )}
        {personal.syncStatus && <p role="status">{personal.syncStatus}</p>}
        <h2 id="targetTitle">מה הקצב שמתאים לך?</h2>
        <p>אפשר להתחיל בלי יעד ולבחור בהמשך.</p>
        <div className="paceOptions" role="radiogroup" aria-labelledby="targetTitle">
          {choices.map(([key, text, Icon]) => (
            <label key={key}>
              <input
                type="radio"
                name="pace"
                value={key}
                checked={choice === key}
                disabled={busy}
                onChange={() => choose(key)}
              />
              <Icon aria-hidden="true" />
              {text}
              {choice === key ? <CircleCheck aria-hidden="true" /> : <i />}
            </label>
          ))}
          {choice === 'custom' && (
            <div className="customPace">
              <input
                type="number"
                aria-label="כמות בשבוע"
                min={1}
                max={31}
                required
                value={amount}
                inputMode="numeric"
                onChange={(e) => setAmount(e.target.value)}
              />
              <select
                aria-label="יחידת הלימוד"
                value={unit}
                onChange={(e) => setUnit(e.target.value === 'daf' ? 'daf' : 'amud')}
              >
                <option value="amud">עמודים בשבוע</option>
                <option value="daf">דפים בשבוע</option>
              </select>
            </div>
          )}
        </div>
        {error && <p role="alert">שמירת היעד נכשלה. אפשר לנסות שוב או לדלג.</p>}
        <button type="submit" className="accountAction" disabled={!valid || busy}>
          {busy ? 'שומרים…' : 'שמירה והמשך ללימוד'}
          <ArrowLeft aria-hidden="true" />
        </button>
        <button type="button" className="accountSkip" onClick={skip} disabled={busy}>
          דלג והתחל ללמוד
        </button>
      </form>
    </AccountScreen>
  )
}
