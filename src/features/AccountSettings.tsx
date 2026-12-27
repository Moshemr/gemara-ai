import { useState } from 'react'
import { Bell, Download, LogOut, Trash2, Mail } from 'lucide-react'
import type { Personal, Preferences } from '../account/types.ts'
import { Modal } from '../components/ui.tsx'

const dayNames = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

export function AccountSettings({
  personal,
  learn,
  close,
  welcome,
}: {
  personal: Personal
  welcome: boolean
  learn: () => void
  close: () => void
}) {
  const [original] = useState(personal.profile.settings)
  const stale = JSON.stringify(original) !== JSON.stringify(personal.profile.settings)
  const [data, set] = useState(personal.profile.settings)
  const [action, select] = useState<'remove' | 'logout'>()
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const update = (patch: Partial<Preferences>) => set({ ...data, ...patch })
  async function run(task: () => Promise<void>) {
    report('')
    wait(true)
    try {
      await task()
    } catch {
      report('הפעולה לא הושלמה. בדקו את החיבור ונסו שוב.')
    } finally {
      wait(false)
    }
  }
  const missingDays = data.reminders && !data.days.length
  return (
    <Modal
      title={welcome ? 'ברוכים הבאים' : 'הגדרות החשבון'}
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="personalSettings" aria-busy={busy}>
        {action ? (
          <div>
            {action === 'logout' ? (
              <>
                <h3>התנתקות מהחשבון</h3>
                <p>
                  במכשיר משותף כדאי לנקות את נתוני הלימוד אחרי הסנכרון. נתונים שטרם סונכרנו עלולים
                  להימחק.
                </p>
                <div className="actions">
                  <button
                    disabled={busy}
                    className="primary"
                    onClick={() => run(() => personal.logout(false))}
                  >
                    התנתק
                  </button>
                  <button
                    disabled={busy}
                    className="secondary"
                    onClick={() => run(() => personal.logout(true))}
                  >
                    התנתק ונקה נתונים מהמכשיר
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3>מחיקת החשבון לצמיתות</h3>
                <p>
                  כל ההערות, הסימונים וההתקדמות שבחשבון יימחקו והחיבור ייסגר בכל המכשירים. אי אפשר לבטל
                  את המחיקה. אפשר להוריד עותק לפני שממשיכים.
                </p>
                <div className="actions">
                  <button disabled={busy} className="secondary" onClick={() => run(personal.download)}>
                    <Download />
                    ייצוא כל הנתונים
                  </button>
                  <button
                    disabled={busy}
                    className="secondary danger"
                    onClick={() => run(personal.remove)}
                  >
                    אישור מחיקה לצמיתות
                  </button>
                </div>
              </>
            )}
            <button
              data-focus
              className="textButton"
              disabled={busy}
              onClick={() => {
                select(undefined)
                report('')
              }}
            >
              ביטול
            </button>
          </div>
        ) : (
          <>
            {welcome ? (
              <p>אפשר לבחור קצב לימוד עכשיו או לשנות אותו בכל עת בהגדרות.</p>
            ) : (
              <p>
                חשבון Google מחובר <bdi>{personal.profile.email}</bdi>
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!busy && !missingDays && !stale)
                  void run(async () => {
                    await personal.save({ ...data, displayName: data.displayName.trim() })
                    close()
                  })
              }}
            >
              <label>
                שם לתצוגה
                <input
                  autoComplete="nickname"
                  value={data.displayName}
                  onChange={(e) => update({ displayName: e.target.value })}
                  required
                  maxLength={80}
                />
              </label>
              {welcome && (
                <label>
                  מסכת להתחלה
                  <select defaultValue="מגילה">
                    <option>מגילה</option>
                  </select>
                </label>
              )}
              <label>
                יעד שבועי
                <select
                  value={data.paceType}
                  onChange={(e) => update({ paceType: e.target.value as Preferences['paceType'] })}
                >
                  <option value="none">בלי יעד</option>
                  <option value="daf">דפים בשבוע</option>
                  <option value="amud">עמודים בשבוע</option>
                </select>
              </label>
              {data.paceType !== 'none' && (
                <label>
                  {data.paceType === 'daf' ? 'מספר דפים' : 'מספר עמודים'}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={31}
                    required
                    value={data.paceTarget || ''}
                    onChange={(e) => update({ paceTarget: Number(e.target.value) })}
                  />
                </label>
              )}
              {!welcome && (
                <fieldset>
                  <legend>הודעות במייל</legend>
                  {!personal.mailAvailable && <p className="muted">שליחת הודעות אינה זמינה כעת.</p>}
                  <label className="mailChoice">
                    <input
                      type="checkbox"
                      checked={data.newsletter}
                      disabled={!personal.mailAvailable && !personal.profile.settings.newsletter}
                      onChange={(e) => update({ newsletter: e.target.checked })}
                    />
                    <Mail aria-hidden="true" /> אשמח לקבל עדכונים ודבר תורה שבועי
                  </label>
                  {data.newsletter && <small>להשלמת ההצטרפות יש לאשר את ההרשמה גם במייל.</small>}
                  <label className="mailChoice">
                    <input
                      type="checkbox"
                      checked={data.reminders}
                      disabled={!personal.mailAvailable && !personal.profile.settings.reminders}
                      onChange={(e) => update({ reminders: e.target.checked })}
                    />
                    <Bell aria-hidden="true" /> אשמח לקבל תזכורות לימוד
                  </label>
                  {data.reminders && (
                    <>
                      <p>באילו ימים לשלוח תזכורת? שאר הימים יישארו שקטים.</p>
                      <div className="reminderDays">
                        {dayNames.map((name, n) => (
                          <label key={name} className="mailChoice">
                            <input
                              type="checkbox"
                              checked={data.days.includes(n)}
                              onChange={(e) =>
                                update({
                                  days: e.target.checked
                                    ? [...data.days, n].sort()
                                    : data.days.filter((d) => d !== n),
                                })
                              }
                            />
                            {name}
                          </label>
                        ))}
                      </div>
                      {missingDays && <p role="alert">בחרו לפחות יום אחד או בטלו את התזכורות.</p>}
                      <label>
                        שעה לפי שעון ישראל
                        <input
                          required
                          type="time"
                          value={data.time}
                          onChange={(e) => update({ time: e.target.value })}
                        />
                      </label>
                    </>
                  )}
                </fieldset>
              )}
              {stale && !busy && (
                <p role="alert">ההגדרות השתנו במכשיר אחר. סגרו ופתחו מחדש לפני השמירה.</p>
              )}
              <div className="actions">
                <button
                  type="submit"
                  className="primary"
                  disabled={busy || stale || !data.displayName.trim() || missingDays}
                >
                  {welcome ? 'לאזור האישי' : 'שמירת הגדרות'}
                </button>
                {welcome && (
                  <button
                    type="button"
                    disabled={busy}
                    className="textButton"
                    onClick={() => {
                      close()
                      learn()
                    }}
                  >
                    דלג, אתחיל ללמוד
                  </button>
                )}
              </div>
            </form>
            {!welcome && (
              <div className="accountActions">
                <button disabled={busy} className="textButton" onClick={() => run(personal.download)}>
                  <Download />
                  ייצוא כל הנתונים
                </button>
                <button disabled={busy} className="textButton" onClick={() => select('logout')}>
                  <LogOut />
                  התנתקות
                </button>
                <button disabled={busy} className="textButton danger" onClick={() => select('remove')}>
                  <Trash2 />
                  מחיקת חשבון
                </button>
              </div>
            )}
          </>
        )}
        {busy && <p role="status">הפעולה מתבצעת…</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>
  )
}
