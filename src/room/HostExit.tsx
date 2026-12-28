import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, LogOut, TriangleAlert, UsersRound } from 'lucide-react'
import { brand } from '../brand.ts'
import type { Room, Send } from './protocol.ts'

type Props = {
  room: Room
  send: Send
  online: boolean
  message: string
  close: () => void
  end: () => void
  leave: () => void
}

export function HostExit({ room, send, online, message, close, end, leave }: Props) {
  const title = useRef<HTMLHeadingElement>(null)
  const [choice, choose] = useState('')
  const [requested, request] = useState('')
  const [error, warn] = useState('')
  const eligible = room.members.filter((person) => person.online && person.id !== room.me)
  const selected = eligible.find((person) => person.id === choice)

  useLayoutEffect(() => {
    document.title = 'יציאה מהחדר — ' + brand
    title.current?.focus()
    window.scrollTo(0, 0)
  }, [])
  useEffect(() => {
    if (!requested) return
    const timeout = window.setTimeout(() => {
      request('')
      warn('לא התקבל אישור להעברת ההנחיה. נשארתם בחדר.')
    }, 8000)
    return () => window.clearTimeout(timeout)
  }, [requested])

  // Only a server snapshot acknowledging the chosen, connected successor
  // makes it safe to relinquish our own membership and credentials.
  useLayoutEffect(() => {
    if (room.host !== room.me) {
      if (online && requested === room.host && selected?.id === requested) leave()
      else close()
      return
    }
    if (choice && !selected) choose('')
    if (requested && (!online || message || !selected)) {
      request('')
      warn('לא ניתן לאשר את ההעברה. נשארתם בחדר.')
    }
  }, [room.host, room.me, online, message, selected, choice, requested, leave, close])
  return (
    <main className="hvHandover" tabIndex={-1}>
      <h1 ref={title} tabIndex={-1}>
        <LogOut aria-hidden="true" />
        יציאה מהחדר
      </h1>
      <div className="hvWarning">
        <TriangleAlert aria-hidden="true" />
        <p>
          <strong>אתה מנחה את החדר</strong>
          {eligible.length
            ? 'לפני היציאה יש להעביר את ההנחיה.'
            : 'אין כרגע משתתפים מחוברים שאפשר להעביר להם את ההנחיה. אפשר לחזור לחדר או לסיים את השיעור לכולם.'}
        </p>
      </div>
      {eligible.length > 0 && (
        <fieldset disabled={!online || !!requested}>
          <legend>בחירת מנחה חדש</legend>
          {eligible.map((person) => (
            <label key={person.id}>
              <span className="hvInitial" aria-hidden="true">
                {Array.from(person.name)[0]}
              </span>
              <span>
                <bdi>{person.name}</bdi>
                <small>מחובר</small>
              </span>
              <input
                type="radio"
                name="successor"
                checked={choice === person.id}
                onChange={() => {
                  choose(person.id)
                  warn('')
                }}
              />
            </label>
          ))}
        </fieldset>
      )}
      <div role="status">
        {!online
          ? 'החיבור נותק. מנסים להתחבר מחדש…'
          : error ||
            message ||
            (selected && (
              <>
                ההנחיה תעבור ל<bdi>{selected.name}</bdi> והשיעור יימשך.
              </>
            ))}
      </div>
      {eligible.length ? (
        <button
          className="primary"
          disabled={!online || !selected || !!requested || !!message}
          onClick={() => {
            if (!selected) return
            warn('')
            request(selected.id)
            send({ type: 'transfer', id: selected.id })
          }}
        >
          {requested ? 'ממתינים לאישור ההעברה…' : 'העברת הנחיה ויציאה'}
        </button>
      ) : (
        <button className="primary" disabled={!online} onClick={end}>
          סיום השיעור לכולם
        </button>
      )}
      <button className="textButton" disabled={!!requested} onClick={close}>
        ביטול
      </button>
      <div className="hvReturn">
        <span>
          <UsersRound aria-hidden="true" />
          חברותא פעילה
        </span>
        <button disabled={!!requested} onClick={close}>
          חזרה לחדר
          <ArrowLeft aria-hidden="true" />
        </button>
      </div>
    </main>
  )
}
