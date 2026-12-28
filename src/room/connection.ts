import { useCallback, useEffect, useRef, useState } from 'react'
import { learning } from '../learning.ts'
import type { Credentials, Room, Send, ServerEvent } from './protocol.ts'

// Only an invitation ID goes into the link. Credentials belong to this browser tab.
export function invitation() {
  return /^#havruta=([a-f0-9]{32})$/.exec(location.hash)?.[1] ?? null
}
const key = (id: string) => 'havruta.' + id
type Session = Credentials & { attended: string[]; expires: number }

export function restore(id: string): Session | null {
  if (!id) return null
  try {
    const saved = JSON.parse(sessionStorage.getItem(key(id)) ?? 'null')
    if (
      saved?.room === id &&
      saved.expires > Date.now() &&
      Array.isArray(saved.attended) &&
      /^[a-f0-9]{64}$/.test(saved.token)
    )
      return saved
    sessionStorage.removeItem(key(id))
  } catch {
    /* Joining is still possible if session storage is blocked. */
  }
  return null
}
export function forget(id: string) {
  try {
    sessionStorage.removeItem(key(id))
  } catch {
    /* memory only */
  }
}
function remember(data: Session) {
  try {
    sessionStorage.setItem(key(data.room), JSON.stringify(data))
  } catch {
    /* memory only */
  }
}
export async function enter(
  room: string,
  step: string,
  name: string,
  signal: AbortSignal,
  code?: string,
) {
  const path = room
    ? '/api/rooms/' + room + '/join'
    : code !== undefined
      ? '/api/rooms/by-code'
      : '/api/rooms'
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(room ? { name } : code !== undefined ? { name, code } : { name, step }),
    signal,
    referrerPolicy: 'no-referrer',
  })
  const data = await response.json().catch(() => null)
  signal.throwIfAborted()
  if (!response.ok || !/^[a-f0-9]{32}$/.test(data?.room) || !/^[a-f0-9]{64}$/.test(data?.token))
    throw new Error(data?.message || 'החדר אינו זמין כרגע. נסו שוב בעוד רגע.')
  const session: Session = {
    room: data.room,
    token: data.token,
    attended: [],
    expires: Date.now() + 6 * 3600000,
  }
  remember(session)
  history.replaceState(history.state, '', '#havruta=' + data.room)
  return session
}

type Status = 'connecting' | 'waiting' | 'online' | 'retry' | 'closed'
export function useRoom(session: Session, inRoom: boolean) {
  const [room, setRoom] = useState<Room>()
  const [status, setStatus] = useState<Status>('connecting')
  const [message, notify] = useState('')
  const visited = useRef(new Set(session.attended))
  // Continue receiving room state while browsing. Only record the step
  // actually displayed here, including the one reached on return.
  useEffect(() => {
    if (!inRoom || !room || status !== 'online') return
    if (!room.ended) {
      if (!visited.current.size)
        learning.action(room.host === room.me ? 'chavruta_created' : 'chavruta_joined')
      visited.current.add(room.cursor.step)
      if (room.cursor.tosafot) visited.current.add(room.cursor.tosafot)
    }
    remember({ ...session, attended: [...visited.current], expires: room.expires })
  }, [room, session, inRoom, status])
  const current = useRef<WebSocket | null>(null)
  const send: Send = useCallback((cmd) => {
    const socket = current.current
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(cmd))
  }, [])
  useEffect(() => {
    let finished = false
    let retries = 0
    let reconnect: number
    let dismiss: number
    let lastReply = Date.now()
    function terminate(text: string) {
      finished = true
      forget(session.room)
      setStatus('closed')
      notify(text)
      window.clearTimeout(dismiss)
      current.current?.close()
    }
    function connect() {
      if (finished || Date.now() >= session.expires) {
        if (!finished) terminate('תוקף החדר פג.')
        return
      }
      window.clearTimeout(reconnect)
      const endpoint = new URL('/api/rooms/' + session.room + '/ws', location.origin)
      endpoint.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      const ws = new WebSocket(endpoint)
      current.current = ws
      lastReply = Date.now()
      ws.onopen = () => {
        if (!finished) ws.send(JSON.stringify({ type: 'auth', token: session.token }))
      }
      ws.onmessage = (e) => {
        if (finished || current.current !== ws) return
        lastReply = Date.now()
        const event: ServerEvent = JSON.parse(e.data)
        if (event.type === 'error') {
          if (event.fatal) return terminate(event.message)
          notify(event.message)
          window.clearTimeout(dismiss)
          dismiss = window.setTimeout(() => notify(''), 4500)
        } else if (event.type === 'pending') {
          setStatus('waiting')
          retries = 0
        } else if (event.type === 'state') {
          retries = 0
          setRoom(event.room)
          setStatus('online')
        }
      }
      ws.onclose = () => {
        if (finished || current.current !== ws) return
        setStatus('retry')
        reconnect = window.setTimeout(connect, Math.min(600 * 2 ** retries++, 5000))
      }
    }
    function wake() {
      if (finished) return
      const ws = current.current
      if (!ws || ws.readyState === WebSocket.CLOSED) connect()
      else if (Date.now() - lastReply > 26000) ws.close()
      else send({ type: 'ping' })
    }
    function visible() {
      if (!document.hidden) wake()
    }
    connect()
    const ping = window.setInterval(() => {
      if (!finished && Date.now() - lastReply > 26000) current.current?.close()
      else send({ type: 'ping' })
    }, 10000)
    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', visible)
    return () => {
      finished = true
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', visible)
      window.clearInterval(ping)
      window.clearTimeout(reconnect)
      window.clearTimeout(dismiss)
      current.current?.close()
    }
  }, [session, send])
  return { room, status, message, send, attended: [...visited.current] }
}
