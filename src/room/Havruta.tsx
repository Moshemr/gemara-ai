import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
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
import { brand, slogan } from '../brand.ts'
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
import { HostExit } from './HostExit.tsx'

type Props = {
  id: string
  scope: string
  visible: boolean
  displayName?: string
  onActivity: (
    value: { id: string; count: number; status: string; pending: number; ended: boolean } | null,
  ) => void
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
  const [name, type] = useState(() => props.displayName?.slice(0, 28) ?? '')
  const [error, notice] = useState('')
  const [busy, wait] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const invited = !!id || byCode
  const ready = !!name.trim() && !busy && (!byCode || /^\d{8}$/.test(code))
  useLayoutEffect(() => {
    if (props.visible)
      document
        .querySelector('meta[name="description"]')
        ?.setAttribute('content', 'לומדים גמרא יחד, בזמן אמת, כל אחד מהמכשיר שלו.')
  }, [props.visible])
  useLayoutEffect(() => {
    if (!props.visible && !session) {
      controller.current?.abort()
      wait(false)
      showPicker(false)
    }
  }, [props.visible, session])
  useEffect(() => {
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
    const { signal } = (controller.current = new AbortController())
    try {
      join(await enter(id, start.id, name.trim(), signal, byCode ? code : undefined))
    } catch (e) {
      if (signal.aborted) return
      notice(e instanceof TypeError ? 'אין חיבור לחדר. בדקו את הרשת ונסו שוב.' : (e as Error).message)
      wait(false)
    }
  }
  if (session) return <Meeting {...props} session={session} />
  if (!props.visible) return null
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
    <Gateway title={invited ? 'הצטרפות לחברותא' : 'חברותא חדשה'} exit={props.exit} lobby>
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
        <div className="hvStartField">
          <span>שלב הפתיחה</span>
          <button
            id="hv-step"
            className="hvStart"
            disabled={busy}
            aria-haspopup="dialog"
            onClick={() => showPicker(true)}
          >
            <BookOpen />
            <span>
              <small>מגילה · {pageName(start.ref)}</small>
              <strong>{start.lesson.title}</strong>
              <small>
                שלב {start.index + 1} · {start.title}
              </small>
            </span>
            <ChevronLeft />
          </button>
        </div>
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
      <p className="hvFine hvMobileTitle">
        <UsersRound />
        עד 12 לומדים
      </p>
      <p className="hvFine">
        <ShieldCheck />
        {invited ? 'השם יוצג לחברי החדר. המחברת והתשובות יישארו פרטיות.' : 'הכניסה לחדר באישור המנחה'}
      </p>
    </Gateway>
  )
}
function LobbyGuide() {
  return (
    <aside className="hvGuide" aria-label="איך לומדים בחברותא">
      <svg
        viewBox="0 0 320 174"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden="true"
      >
        {[-56, -28, 0, 28, 56].map((angle) => (
          <path
            key={angle}
            d="M160 16V38"
            stroke="#bb8023"
            strokeWidth="2"
            transform={`rotate(${angle} 160 74)`}
          />
        ))}
        {[false, true].map((flip) => (
          <g key={String(flip)} transform={flip ? 'translate(320) scale(-1 1)' : undefined}>
            <path d="M7 143H58M28 148H97M73 154H158M117 160H160" stroke="#bf8c3e" />
            <path d="M8 78L116 51L159 125L64 151L39 147Z" fill="#142f49" strokeWidth="2" />
            <path d="M12 72L127 60L157 121L58 147L43 143Z" fill="#efcb85" />
            <path d="M18 83L47 140L57 143L150 119" />
            <path
              d="M56 138Q33 104 16 64Q64 59 85 81Q98 59 130 53L155 114Q126 117 107 136Q90 125 56 138Z"
              fill="var(--paper)"
              strokeWidth="1.6"
            />
            <path d="M85 81L107 136M79 84L99 127" stroke="#bc852f" />
            {Array.from({ length: 11 }, (_, i) => (
              <g key={i} transform={`translate(${i * 2.1} ${i * 5.1})`}>
                <path d="M28 73Q53 70 74 81M95 81Q107 69 125 65" strokeWidth=".9" />
                <path d="M41 74Q52 74 73 83M96 83Q106 75 119 70" strokeWidth=".5" />
              </g>
            ))}
          </g>
        ))}
      </svg>
      <p>
        <UsersRound />
        עד 12 לומדים
      </p>
      <p>
        <Link2 />
        הזמנה בקישור או בקוד
      </p>
      <p>
        <LockKeyhole />
        המחברת נשארת פרטית
      </p>
    </aside>
  )
}

function Gateway({
  title,
  exit,
  lobby = false,
  children,
}: {
  title: string
  exit: () => void
  lobby?: boolean
  children: React.ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    document.title = (lobby ? 'חברותא' : title) + ' — ' + brand
  }, [lobby, title])
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])
  return (
    <>
      <main className="hvGateway" tabIndex={-1}>
        <h1 ref={heading} tabIndex={-1}>
          <UsersRound aria-hidden="true" />
          {lobby ? (
            <>
              <span className="hvDesktopTitle">חברותא</span>
              <span className="hvMobileTitle">{title}</span>
            </>
          ) : (
            title
          )}
        </h1>
        <div className="hvColumns">
          <section className="hvForm">
            {lobby && <h2>{title}</h2>}
            {children}
            <button className="textButton hvBack" onClick={exit}>
              <ArrowRight />
              חזרה ללימוד האישי
            </button>
          </section>
          {lobby && <LobbyGuide />}
        </div>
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

type Panel = 'invite' | 'manage' | 'exit' | 'handover' | 'end' | null

function RoomHeader({ detail, children }: { detail?: string; children?: React.ReactNode }) {
  return (
    <header className="hvBrandHeader">
      <div className="wrap hvHeader">
        <div className="hvIdentity">
          <img alt="" src="/learn/book.svg" />
          <div>
            <span className="hvName">{brand}</span>
            <small className="hvTagline">{slogan}</small>
            {detail && <small className="hvLeader">חברותא · {detail}</small>}
          </div>
        </div>
        {children}
      </div>
    </header>
  )
}

function Meeting({
  session,
  scope,
  exit,
  compact,
  state,
  change,
  visible,
  onActivity,
}: Props & { session: Session }) {
  const [panel, show] = useState<Panel>(null)
  const showingStudy = visible && panel !== 'handover'
  const { room, status, message, send, attended } = useRoom(session, showingStudy)
  const [missed, setMissed] = useState<string[]>([])
  const first = useRef(true)
  const online = status === 'online'
  const host = room && room.host === room.me
  const ended = room?.ended
  const closed = status === 'closed'
  const present = room?.members.filter((m) => m.online).length ?? 0
  const pendingCount = room?.pending.length ?? 0
  const label = closed
    ? 'החיבור הסתיים'
    : ended
      ? 'סיכום המפגש'
      : online
        ? 'חברותא פעילה'
        : status === 'waiting'
          ? 'ממתינים לאישור'
          : 'מתחברים לחברותא'
  useLayoutEffect(() => {
    onActivity({
      id: session.room,
      count: present,
      status: label,
      pending: pendingCount,
      ended: closed || !!ended,
    })
  }, [session.room, present, label, pendingCount, closed, ended, onActivity])
  useLayoutEffect(() => () => onActivity(null), [onActivity])

  const content = useRef<HTMLElement>(null)
  const joined = !!room && !closed
  useLayoutEffect(() => {
    if (!joined || !showingStudy) return
    document.title = (ended ? 'סיכום המפגש' : 'חברותא') + ' — ' + brand
    content.current?.focus({ preventScroll: true })
    if (ended) window.scrollTo(0, 0)
  }, [joined, showingStudy, ended])
  useEffect(() => {
    if (!room) return
    if (visible && first.current && host && !ended && room.members.length === 1) show('invite')
    if (first.current && !host && !ended) {
      const seen = new Set([...session.attended, room.cursor.step, room.cursor.tosafot])
      setMissed([...room.steps, ...room.tosafot].filter((id) => !seen.has(id)))
    }
    first.current = false
  }, [room, host, ended, session, visible])
  useLayoutEffect(() => {
    if (ended || !visible || closed) show(null)
    else if (panel === 'exit' && host) show('handover')
  }, [ended, host, panel, visible, closed])
  useLayoutEffect(() => {
    // Dismiss the previous host's management tools after the transfer.
    if (!host) show(null)
  }, [host])
  function leave() {
    if (status !== 'closed') send({ type: 'leave' })
    forget(session.room)
    exit()
  }
  if (!visible && (!room || closed)) return null
  if (!joined)
    return (
      <>
        {compact && <RoomHeader />}
        {closed ? (
          <Gateway title="החיבור לחדר הסתיים" exit={exit}>
            <p role="alert">{message}</p>
          </Gateway>
        ) : (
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
        )}
      </>
    )
  const leader = room.members.find((m) => m.id === room.host)
  const pending = room.pending[0]
  const request = host && pending && online && (
    <Request person={pending} send={send} total={room.pending.length} />
  )
  const close = () => show(null)
  const invite = location.origin + studyPath + '#havruta=' + session.room
  return (
    <>
      {visible && panel === 'handover' && !ended && (
        <>
          {compact && <RoomHeader />}
          <HostExit
            room={room}
            send={send}
            online={online}
            message={message}
            leave={leave}
            close={close}
            end={() => show('end')}
          />
        </>
      )}
      <div className={'app hvApp size' + state.size} data-mode="guided" hidden={!showingStudy}>
        <RoomHeader
          detail={ended ? 'סיכום המפגש' : host ? 'בהנחייתי' : 'בהנחיית ' + (leader?.name ?? '')}
        >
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
            onClick={() => (ended ? leave() : show(host ? 'handover' : 'exit'))}
            aria-label="יציאה מהחדר"
          >
            <LogOut />
          </button>
        </RoomHeader>
        <main className="wrap" ref={content} tabIndex={-1}>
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
                scope={scope}
                change={change}
                notice={message}
                visible={showingStudy}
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
        {visible && panel === 'invite' && host && !ended && (
          <Modal title="הזמנת חברים" close={close}>
            <Invite url={invite} locked={room.locked} code={room.code} close={close}>
              {request}
            </Invite>
          </Modal>
        )}
        {visible && panel === 'manage' && !ended && (
          <Modal title="משתתפים בחדר" close={close}>
            <People room={room} online={online} send={send} show={show} />
          </Modal>
        )}
        {visible && ((panel === 'exit' && !host) || (panel === 'end' && host)) && !ended && (
          <Modal title={panel === 'end' ? 'סיום השיעור' : 'יציאה מהחדר'} close={close}>
            <p>
              {panel === 'end'
                ? 'הלימוד יסתיים לכולם. הסיכום, שמירת ההתקדמות והורדת ה־PDF יהיו זמינים עד 15 דקות.'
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
    </>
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
  const invitation = `מזמין אותך ללמוד איתי חברותא ב״${brand}״. נכנסים לקישור ומצטרפים לחדר: ${url}`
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
          href={'https://wa.me/?text=' + encodeURIComponent(invitation)}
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

export { steps } from '../data/megillah/lessons.ts'
