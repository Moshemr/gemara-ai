import { useEffect, useRef, useState, type FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  Clipboard,
  Crown,
  DoorOpen,
  Link2,
  LockKeyhole,
  LockKeyholeOpen,
  LogOut,
  MessageCircle,
  Share2,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UsersRound,
  WifiOff,
  X,
} from 'lucide-react'
import { Modal } from '../components/ui.tsx'
import { brand } from '../brand.ts'
import { SiteFooter } from '../components/SiteFooter.ts'
import { StudyFooter } from '../components/StudyFooter.tsx'
import { origin, studyPath } from '../urls.ts'
import { pageName, steps, type Entry } from '../data/megillah/lessons.ts'
import { tosafot } from '../data/megillah/tosafot.ts'
import type { Change, Progress } from '../utils/state.ts'
import { enter, restore, useRoom, forget } from './connection.ts'
import type { Room, Send, Person } from './protocol.ts'
import { Study, PlacePicker } from './Study.tsx'
import { Recap } from './Recap.tsx'

type Props = {
  id: string
  entry: Entry
  state: Progress
  change: Change
  compact: boolean
  exit: () => void
}
type Session = Awaited<ReturnType<typeof enter>>

export function Havruta(props: Props) {
  const id = props.id === 'offline' ? '' : props.id
  const [session, join] = useState(() => restore(id))
  const [connected, setConnected] = useState(navigator.onLine)
  const [byCode, setByCode] = useState(false)
  const [code, setCode] = useState('')
  const [start, choose] = useState(props.entry)
  const [picker, showPicker] = useState(false)
  const [name, type] = useState('')
  const [error, notice] = useState('')
  const [busy, wait] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const invited = !!id || byCode
  const ready = !!name.trim() && !busy && (!byCode || /^\d{8}$/.test(code))
  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = 'חברותא | ' + brand
    const update = () => {
      setConnected(navigator.onLine)
      notice('')
    }
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      controller.current?.abort()
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready) return
    wait(true)
    notice('')
    controller.current = new AbortController()
    try {
      join(await enter(id, start.id, name.trim(), controller.current.signal, byCode ? code : undefined))
    } catch (e) {
      notice(e instanceof TypeError ? 'אין חיבור לחדר. בדקו את הרשת ונסו שוב.' : (e as Error).message)
      wait(false)
    }
  }
  if (session) return <Meeting {...props} session={session} />
  if (!connected)
    return (
      <Gateway title="חברותא ללא חיבור" exit={props.exit}>
        <p>נדרש חיבור לאינטרנט כדי להיכנס לחברותא. בינתיים אפשר להמשיך בלימוד האישי.</p>
        <button
          className="primary"
          onClick={() => {
            setConnected(navigator.onLine)
            notice(navigator.onLine ? '' : 'עדיין אין חיבור. המסך ייפתח כשהחיבור יחזור.')
          }}
        >
          ניסיון חוזר
        </button>
        {error && <p role="status">{error}</p>}
      </Gateway>
    )
  return (
    <Gateway title={invited ? 'הצטרפות לחברותא' : 'חברותא חדשה'} exit={props.exit}>
      {!id && (
        <div className="hvJoinMode" role="group" aria-label="דרך הכניסה לחברותא">
          {['חדר חדש', 'הצטרפות בקוד'].map((label, i) => (
            <button
              key={label}
              aria-pressed={byCode === !!i}
              disabled={busy}
              onClick={() => {
                setByCode(!!i)
                notice('')
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {invited ? (
        <p>המנחה יאשר את הכניסה שלכם לחדר.</p>
      ) : (
        <button
          id="hv-step"
          className="hvStart"
          disabled={busy}
          aria-haspopup="dialog"
          onClick={() => showPicker(true)}
        >
          <BookOpen />
          <span>
            <small>בחירת שלב פתיחה · {pageName(start.ref)}</small>
            <strong>{start.lesson.title}</strong>
            <small>
              שלב {start.index + 1} · {start.title}
            </small>
          </span>
          <ChevronLeft />
        </button>
      )}
      {picker && (
        <PlacePicker
          entry={start}
          close={() => showPicker(false)}
          jump={(step) => {
            choose(steps.find((s) => s.id === step)!)
            showPicker(false)
          }}
        />
      )}
      <form onSubmit={submit}>
        {byCode && (
          <>
            <label htmlFor="hv-code">קוד החדר · 8 ספרות</label>
            <input
              id="hv-code"
              inputMode="numeric"
              dir="ltr"
              autoComplete="off"
              maxLength={10}
              pattern="[0-9]{8}"
              required
              value={code}
              placeholder="0000 0000"
              onChange={(e) => setCode(e.target.value.replace(/[\s-]/g, ''))}
            />
          </>
        )}
        <label htmlFor="hv-name">השם שלי בחדר</label>
        <input
          id="hv-name"
          value={name}
          maxLength={28}
          placeholder="שם פרטי או כינוי"
          autoComplete="given-name"
          onChange={(e) => type(e.target.value)}
          required
        />
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={!ready}>
          {busy ? 'מתחברים…' : invited ? 'בקשת הצטרפות' : 'יצירת חדר'}
          <ChevronLeft />
        </button>
      </form>
      <p className="hvFine">
        <ShieldCheck />
        {invited
          ? 'השם יוצג לחברי החדר. המחברת והתשובות יישארו פרטיות.'
          : 'עד 12 לומדים. אחרי יצירת החדר תוכלו להזמין חברים ולאשר את כניסתם.'}
      </p>
    </Gateway>
  )
}
function Gateway({
  title,
  exit,
  children,
}: {
  title: string
  exit: () => void
  children: React.ReactNode
}) {
  return (
    <>
      <main className="hvGateway">
        <div className="hvIdentity">
          <img src="/learn/book.svg" alt="" />
          {brand}
        </div>
        <section className="card hvForm">
          <UsersRound className="hvSeal" />
          <h1>{title}</h1>
          {children}
          <button className="textButton hvBack" onClick={exit}>
            <ArrowRight />
            חזרה ללימוד האישי
          </button>
        </section>
        <p className="hvPrivacy">
          בחדר יוצג השם שתבחרו. פרטי המפגש נשמרים בשרת למשך שש שעות לכל היותר.{' '}
          <a href={origin + '/privacy/#rooms'} target="_blank" rel="noreferrer">
            פרטיות בחברותא
          </a>
        </p>
      </main>
      <SiteFooter room />
    </>
  )
}

type Panel = 'invite' | 'manage' | 'exit' | 'end' | null

function Meeting({ session, exit, compact, state, change }: Props & { session: Session }) {
  const { room, status, message, send, attended } = useRoom(session)
  const [panel, show] = useState<Panel>(null)
  const [missed, setMissed] = useState<string[]>([])
  const first = useRef(true)
  const online = status === 'online'
  const host = room && room.host === room.me
  const ended = room?.ended
  useEffect(() => {
    if (!room) return
    if (first.current && host && !ended && room.members.length === 1) show('invite')
    if (first.current && !host && !ended) {
      const seen = new Set([...session.attended, room.cursor.step, room.cursor.tosafot])
      setMissed([...room.steps, ...room.tosafot].filter((id) => !seen.has(id)))
    }
    first.current = false
  }, [room, host, ended, session])
  useEffect(() => {
    if (ended || !host) show(null)
    if (ended) window.scrollTo(0, 0)
  }, [ended, host])
  function leave() {
    if (status !== 'closed') send({ type: 'leave' })
    forget(session.room)
    exit()
  }
  if (status === 'closed')
    return (
      <Gateway title="החיבור לחדר הסתיים" exit={exit}>
        <p role="alert">{message}</p>
      </Gateway>
    )
  if (!room)
    return (
      <Gateway
        title={
          status === 'waiting'
            ? 'ממתינים לאישור המנחה'
            : status === 'retry'
              ? 'מנסים להתחבר מחדש'
              : 'מתחברים לחברותא'
        }
        exit={leave}
      >
        <div className="hvWaiting" role="status">
          {status === 'waiting'
            ? 'הבקשה נשלחה. השיעור ייפתח כאן לאחר האישור.'
            : 'נחבר אתכם למקום הנוכחי בשיעור.'}
        </div>
      </Gateway>
    )
  const leader = room.members.find((m) => m.id === room.host)
  const present = room.members.filter((m) => m.online).length
  const pending = room.pending[0]
  const request = host && pending && online && (
    <Request person={pending} send={send} total={room.pending.length} />
  )
  const close = () => show(null)
  const invite = location.origin + studyPath + '#havruta=' + session.room
  return (
    <div className={'app hvApp size' + state.size} data-mode="guided">
      <header>
        <div className="wrap hvHeader">
          <div className="hvIdentity">
            <img alt="" src="/learn/book.svg" />
            <div>
              חברותא
              <small>
                {ended ? 'סיכום המפגש' : host ? 'בהנחייתי' : 'בהנחיית ' + (leader?.name ?? '')}
              </small>
            </div>
          </div>
          {!ended && (
            <>
              <button aria-label="משתתפים וניהול החדר" onClick={() => show('manage')}>
                <UsersRound />
                {present}
                <span> בחדר</span>
                {room.locked && <LockKeyhole />}
              </button>
              {host && (
                <button className="hvInvitation" onClick={() => show('invite')} aria-label="הזמנת חברים">
                  <Share2 />
                  <span>הזמנה</span>
                </button>
              )}
              {host && (
                <button onClick={() => show('end')} aria-label="סיום השיעור">
                  סיום
                </button>
              )}
            </>
          )}
          <button
            className="hvExit"
            onClick={() => (ended ? leave() : show('exit'))}
            aria-label="יציאה מהחדר"
          >
            <LogOut />
          </button>
        </div>
      </header>
      <main className="wrap">
        {!online && (
          <div className="hvWarning" role="status">
            <WifiOff />
            החיבור נותק. מנסים להתחבר מחדש…
          </div>
        )}
        {online && !ended && !leader?.online && (
          <p className="hvWarning" role="status">
            המנחה התנתק. אם לא יחזור תוך 10 שניות, ההנחיה תעבור למחליף.
          </p>
        )}
        {message && (
          <p className="hvWarning" role="alert">
            {message}
          </p>
        )}
        {ended ? (
          <Recap room={room} change={change} state={state} leave={leave} attended={attended} />
        ) : (
          <>
            {!panel && request}
            {missed.length > 0 && (
              <details className="hvMissed">
                <summary>מה למדנו עד שהצטרפתם? ({missed.length})</summary>
                <ul>
                  {steps
                    .filter((s) => missed.includes(s.id))
                    .map((s) => (
                      <li key={s.id}>
                        <b>
                          מגילה {pageName(s.ref)} · {s.title}
                        </b>
                        <p>{s.explanation}</p>
                      </li>
                    ))}
                  {tosafot
                    .filter((t) => missed.includes(t.id))
                    .map((t) => (
                      <li key={t.id}>
                        <b>תוספות · {t.title}</b>
                        <p>{t.summary}</p>
                      </li>
                    ))}
                </ul>
              </details>
            )}
            <Study
              room={room}
              send={send}
              compact={compact}
              online={online}
              state={state}
              finish={() => show('end')}
            />
          </>
        )}
      </main>
      <StudyFooter passage={steps.find((s) => s.id === room.cursor.step)?.ref} />
      {panel === 'invite' && host && !ended && (
        <Modal title="הזמנת חברים" close={close}>
          <Invite url={invite} locked={room.locked} code={room.code} close={close}>
            {request}
          </Invite>
        </Modal>
      )}
      {panel === 'manage' && !ended && (
        <Modal title="משתתפים בחדר" close={close}>
          <People room={room} online={online} send={send} show={show} />
        </Modal>
      )}
      {(panel === 'exit' || (panel === 'end' && host)) && !ended && (
        <Modal title={panel === 'end' ? 'סיום השיעור' : 'יציאה מהחדר'} close={close}>
          <p>
            {panel === 'end'
              ? 'הלימוד יסתיים לכולם. הסיכום, שמירת ההתקדמות והורדת ה־PDF יהיו זמינים עד 15 דקות.'
              : host
                ? 'ההנחיה תעבור למחליף או למשתתף המחובר הוותיק ביותר. אם אין משתתפים נוספים החדר ייסגר.'
                : 'לחזרה לחדר תצטרכו לבקש אישור מחדש. מקום הלימוד האישי שלכם נשמר.'}
          </p>
          <div className="actions hvConfirm">
            <button className="secondary" onClick={close}>
              ביטול
            </button>
            {panel === 'end' ? (
              <button
                disabled={!online}
                className="primary"
                onClick={() => {
                  send({ type: 'end' })
                  close()
                }}
              >
                סיום והצגת סיכום
              </button>
            ) : (
              <button className="primary" onClick={leave}>
                יציאה
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}

function Request({ person, send, total }: { person: Person; send: Send; total?: number }) {
  return (
    <div className="hvRequest" role="status">
      <div>
        <bdi>{person.name}</bdi>
        <small>בקשת הצטרפות{total && total > 1 ? ' · עוד ' + (total - 1) : ''}</small>
      </div>
      <button
        className="primary"
        aria-label={'אישור ' + person.name}
        onClick={() => send({ type: 'approve', id: person.id })}
      >
        <Check />
        אישור
      </button>
      <button
        className="icon"
        aria-label={'דחיית ' + person.name}
        onClick={() => send({ type: 'reject', id: person.id })}
      >
        <X />
      </button>
    </div>
  )
}

function Invite({
  url,
  locked,
  code,
  close,
  children,
}: {
  url: string
  locked: boolean
  code?: string
  close: () => void
  children: React.ReactNode
}) {
  const [copied, mark] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const title = brand + ' · חברותא במסכת מגילה'
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      mark(true)
    } catch {
      field.current?.focus()
      field.current?.select()
    }
  }
  return (
    <div className="hvInvite">
      {locked ? (
        <div className="hvStart">
          <LockKeyhole />
          <div>
            <strong>החדר נעול</strong>
            <small>פתחו את החדר דרך ניהול המשתתפים כדי לקבל בקשות.</small>
          </div>
        </div>
      ) : (
        <div className="hvQr">
          <strong>סרקו כדי להצטרף לחברותא</strong>
          <QRCodeSVG
            value={url}
            size={270}
            level="M"
            marginSize={4}
            fgColor="#102942"
            aria-label="קוד QR לבקשת הצטרפות לחדר"
          />
          <small>לאחר הסריקה הזינו שם והמתינו לאישור המנחה.</small>
        </div>
      )}
      {children}
      {!locked && code && (
        <div className="hvCodeRow">
          <span>קוד הצטרפות</span>
          <bdi className="hvJoinCode" dir="ltr">
            {code}
          </bdi>
        </div>
      )}
      <label htmlFor="hv-link">{locked ? 'קישור לחברותא' : 'או שתפו קישור'}</label>
      <div className="hvLink">
        <Link2 />
        <input
          id="hv-link"
          ref={field}
          dir="ltr"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
      </div>
      <div className="actions">
        <button className="secondary" onClick={copy}>
          {copied ? <Check /> : <Clipboard />}
          {copied ? 'הועתק' : 'העתקה'}
        </button>
        <a
          className="secondary"
          href={
            'https://wa.me/?text=' + encodeURIComponent(title + '\nמוזמנים להצטרף ללימוד משותף\n' + url)
          }
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle />
          וואטסאפ
        </a>
      </div>
      <button className="primary" onClick={close}>
        ללימוד בחדר
        <ChevronLeft />
      </button>
    </div>
  )
}

function People({
  room,
  send,
  online,
  show,
}: {
  room: Room
  send: Send
  online: boolean
  show: (value: Panel) => void
}) {
  const canManage = room.host === room.me && !room.ended
  const [confirm, setConfirm] = useState<{ person: Person; action: 'transfer' | 'remove' }>()
  const target = room.members.find((m) => m.id === confirm?.person.id)
  return (
    <div className="hvPeople">
      {canManage && (
        <div className="hvManage">
          <button
            className="secondary"
            disabled={!online}
            onClick={() => send({ type: 'lock', value: !room.locked })}
          >
            {room.locked ? <LockKeyholeOpen /> : <LockKeyhole />}
            {room.locked ? 'פתיחת החדר' : 'נעילת החדר'}
          </button>
          <button className="secondary" onClick={() => show('invite')}>
            <Share2 />
            הזמנה
          </button>
        </div>
      )}
      {canManage && online && room.pending.map((p) => <Request key={p.id} person={p} send={send} />)}
      <h3>
        חברי החדר <small>{room.members.length} מתוך 12</small>
      </h3>
      {room.members.map((m) => (
        <div className="hvPerson" key={m.id}>
          <div className="hvLine">
            {m.id === room.host ? <Crown /> : m.id === room.deputy ? <ShieldCheck /> : <UserCheck />}
            <bdi>
              {m.name}
              {m.id === room.me ? ' (אני)' : ''}
            </bdi>
            <small>
              {m.id === room.host ? 'מנחה' : m.id === room.deputy ? 'מחליף' : ''}
              {!m.online ? ' · מנותק' : ''}
            </small>
          </div>
          {canManage && m.id !== room.me && (
            <div className="hvRole">
              {m.online && (
                <>
                  <button
                    disabled={!online}
                    onClick={() => send({ type: 'deputy', id: room.deputy === m.id ? null : m.id })}
                  >
                    <ShieldCheck />
                    {room.deputy === m.id ? 'ביטול מחליף' : 'מינוי מחליף'}
                  </button>
                  <button
                    disabled={!online}
                    onClick={() => setConfirm({ person: m, action: 'transfer' })}
                  >
                    <Crown />
                    העברת הנחיה
                  </button>
                </>
              )}
              <button
                aria-label={'הסרת ' + m.name}
                disabled={!online}
                onClick={() => setConfirm({ person: m, action: 'remove' })}
              >
                <UserMinus />
                הסרה
              </button>
            </div>
          )}
        </div>
      ))}
      {canManage && (
        <p className="hvFine">
          בניתוק של יותר מ־10 שניות, ההנחיה תעבור למחליף או למשתתף המחובר הוותיק ביותר.
        </p>
      )}
      <button className="textButton" onClick={() => show('exit')}>
        <DoorOpen />
        יציאה מהחדר
      </button>
      {canManage && confirm && target && (
        <Modal
          title={confirm.action === 'transfer' ? 'העברת הנחיה' : 'הסרת משתתף'}
          close={() => setConfirm(undefined)}
        >
          <p>
            {confirm.action === 'transfer' ? 'להעביר את ההנחיה ואת אישור המצטרפים ל' : 'להסיר מהחדר את '}
            <bdi>{target.name}</bdi>?
          </p>
          <div className="actions hvConfirm">
            <button className="secondary" onClick={() => setConfirm(undefined)}>
              ביטול
            </button>
            <button
              className="primary"
              disabled={!online || (!target.online && confirm.action === 'transfer')}
              onClick={() => {
                send({ type: confirm.action, id: target.id })
                setConfirm(undefined)
              }}
            >
              {confirm.action === 'transfer' ? 'העברה' : 'הסרה'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
