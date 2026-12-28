import { DurableObject } from 'cloudflare:workers'
import { origin, studyPath } from '../src/urls.ts'
import type { ServerEvent } from '../src/room/protocol.ts'
import {
  apply,
  create,
  elect,
  isStep,
  lifetime,
  limit,
  record,
  snapshot,
  type Participant,
  type Session,
} from './room.ts'

import { personal, type PersonalEnv } from './personal.ts'
import { adminAccess } from './adminAccess.ts'
import { pruneLearning } from './learning.ts'
import { processMail } from './mail.ts'

interface Env extends PersonalEnv {
  ASSETS: Fetcher
  ROOMS: DurableObjectNamespace<HavrutaRoom>
  ROOM_CREATES: RateLimit
}

const authTimeout = 10_000
const heartbeatTimeout = 35_000
const approvalTimeout = 120_000
const missing = 'החדר אינו קיים או שפג תוקפו.'
const denied = 'הגישה לחדר אינה זמינה.'
const expired = 'תם זמן המפגש.'
const invalid = 'בקשה לא תקינה.'
const unavailable = 'הקוד אינו זמין. בדקו את הקוד עם המנחה ונסו שוב.'
type CodeTarget = { room: string; expires: number }

// Separate object names keep ephemeral code reservations out of room records.
const reservation = (env: Env, code: string) => env.ROOMS.getByName('code:' + code)
async function reserve(env: Env, room: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const digits = crypto.getRandomValues(new Uint32Array(1))[0]
    if (digits >= 4_200_000_000) continue
    const code = String(digits % 100_000_000).padStart(8, '0')
    if (await reservation(env, code).claimCode(room)) return { code, room }
  }
}
const hex = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
const digest = (token: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
const response = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
const error = (message: string, status = 400) => response({ message }, status)

function decode(text: string) {
  try {
    const value: unknown = JSON.parse(text)
    if (record(value)) return value
  } catch {
    // Do not reflect or log malformed input, which may include a credential.
  }
  return null
}

async function body(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return null
  const reader = request.body?.getReader()
  if (!reader) return null
  const bytes = new Uint8Array(1024)
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) return decode(new TextDecoder().decode(bytes.subarray(0, size)))
    if (size + value.length > bytes.length) {
      await reader.cancel()
      return null
    }
    bytes.set(value, size)
    size += value.length
  }
}

export default {
  async scheduled(event, env) {
    if (event.cron === '10 2 * * *') {
      if (env.DB) await pruneLearning(env.DB)
      return
    }
    await processMail(env, event.scheduledTime)
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const path = url.pathname
    if (/^\/(?:api\/)?admin(?:\/|$)/.test(path)) return adminAccess(request, env)
    if (
      path === '/learn/account.json' ||
      path.startsWith('/auth/') ||
      /^\/api\/(me|settings|progress|notes|merge|export|account|mail|learning-events|guest-activity)$/.test(
        path,
      )
    ) {
      return personal(request, env, ctx)
    }
    if (!path.startsWith('/api/')) {
      if (url.hostname === 'gemara-ai.moshikorr.workers.dev') {
        // A redirected update script is rejected, leaving installed development copies
        // on the old cached home. Release the obsolete root scope without touching notes.
        if (path === '/sw.js')
          return new Response(
            "self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));" +
              "self.addEventListener('activate', e => e.waitUntil(self.registration.unregister()));",
            { headers: { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' } },
          )
        const dest = path === '/' || path === '/learn' ? studyPath : path
        return Response.redirect(origin + dest + url.search, 301)
      }
      if (path === '/learn') return Response.redirect(url.origin + studyPath + url.search, 308)
      const asset = await env.ASSETS.fetch(request)
      if (
        path === '/learn/sw.js' ||
        path === '/s/sw.js' ||
        asset.headers.get('content-type')?.includes('text/html')
      ) {
        const response = new Response(asset.body, asset)
        response.headers.set('Cache-Control', 'no-cache, must-revalidate')
        return response
      }
      return asset
    }
    if (request.headers.get('Origin') !== url.origin) return error(denied, 403)
    const open = path === '/api/rooms'
    const byCode = path === '/api/rooms/by-code'
    const route = /^\/api\/rooms\/([0-9a-f]{32})\/(join|ws)$/.exec(path)
    if (!open && !route && !byCode) return error(missing, 404)
    if (url.search) return error(invalid)
    if (route?.[2] === 'ws') {
      if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
        return error(invalid, 426)
      return env.ROOMS.getByName(route[1]).fetch(request)
    }
    if (request.method !== 'POST') return error(invalid, 405)
    const input = await body(request)
    if (!input || typeof input.name !== 'string') return error(invalid)
    const name = input.name.normalize('NFKC').trim()
    if (!name || Array.from(name).length > 28 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name))
      return error('יש לבחור שם קצר באורך עד 28 תווים.')
    const step = open ? input.step : null
    if (open && !isStep(step)) return error(invalid)
    const ip = request.headers.get('CF-Connecting-IP') ?? 'local'
    if (open && !(await env.ROOM_CREATES.limit({ key: ip })).success)
      return error('נפתחו חדרים רבים. נסו שוב בעוד דקה.', 429)
    let room = route?.[1] ?? hex(16)
    if (byCode) {
      // Two distinct eight-request buckets allow up to eleven guests on one classroom Wi-Fi.
      if (
        !(await env.ROOM_CREATES.limit({ key: 'code:1:' + ip })).success &&
        !(await env.ROOM_CREATES.limit({ key: 'code:2:' + ip })).success
      )
        return error('ניסיונות רבים מדי. נסו שוב בעוד דקה.', 429)
      if (typeof input.code !== 'string' || !/^\d{8}$/.test(input.code)) return error(invalid)
      const target = await reservation(env, input.code).resolveCode()
      if (!target) return error(unavailable, 410)
      room = target
    }
    const invitation = open ? await reserve(env, room) : undefined
    if (open && !invitation) return error('לא ניתן לפתוח חדר כרגע. נסו שוב בעוד רגע.', 503)
    // Only the browser receives this bearer token. It never appears in URLs, logs or room snapshots.
    const token = hex(32)
    const failure = await env.ROOMS.getByName(room).register(
      name,
      await digest(token),
      typeof step === 'string' ? step : null,
      invitation,
    )
    if (failure && invitation) await reservation(env, invitation.code).releaseCode(room)
    if (failure && byCode && (failure.status === 403 || failure.status === 410))
      return error(unavailable, 410)
    return failure ? error(failure.message, failure.status) : response({ room, token })
  },
} satisfies ExportedHandler<Env>

type Peer = { id: string | null; seen: number; window: number; requests: number }
const attachment = (ws: WebSocket): Peer | null => ws.deserializeAttachment()
const send = (ws: WebSocket, event: ServerEvent) => {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(event))
}
function deny(ws: WebSocket, message: string) {
  if (ws.readyState !== WebSocket.OPEN) return
  ws.serializeAttachment(null)
  send(ws, { type: 'error', message, fatal: true })
  ws.close(4001, 'Closed')
}

export class HavrutaRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // Hibernating rooms respond to heartbeats without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'))
  }

  // Code objects store only an opaque destination and an expiry. Reading and
  // writing through synchronous storage makes a simultaneous claim atomic.
  resolveCode() {
    const target = this.ctx.storage.kv.get<CodeTarget>('target')
    return target && target.expires > Date.now() ? target.room : null
  }

  claimCode(room: string) {
    if (this.resolveCode()) return false
    const expires = Date.now() + lifetime
    this.ctx.storage.kv.put('target', { room, expires })
    this.ctx.waitUntil(this.ctx.storage.setAlarm(expires))
    return true
  }

  releaseCode(room: string) {
    if (this.ctx.storage.kv.get<CodeTarget>('target')?.room !== room) return
    this.ctx.storage.kv.delete('target')
    this.ctx.waitUntil(this.ctx.storage.deleteAlarm())
  }

  private discardCode(session: Session) {
    const ticket = session.invitation
    if (!ticket) return
    delete session.invitation
    this.ctx.waitUntil(reservation(this.env, ticket.code).releaseCode(ticket.room))
  }

  // Synchronous KV on SQLite keeps each read/modify/write within one event.
  private read() {
    const session = this.ctx.storage.kv.get<Session>('room')
    if (session && session.expires <= Date.now()) {
      this.dispose(expired, session)
      return
    }
    return session
  }

  private dispose(reason: string, session: Session) {
    this.discardCode(session)
    this.ctx.storage.kv.delete('room')
    this.ctx.waitUntil(this.ctx.storage.deleteAlarm())
    for (const socket of this.ctx.getWebSockets()) deny(socket, reason)
  }

  private sockets() {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN)
  }

  private deadline(ws: WebSocket, peer: Peer) {
    if (!peer.id) return peer.seen + authTimeout
    const ping = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0
    return Math.max(peer.seen, ping) + heartbeatTimeout
  }

  private schedule(s: Session, now: number) {
    let at = s.expires
    if (s.transferAt && s.transferAt > now) at = Math.min(at, s.transferAt)
    for (const p of s.pending) at = Math.min(at, p.pendingUntil)
    for (const ws of this.sockets()) {
      const peer = attachment(ws)
      if (peer) at = Math.min(at, this.deadline(ws, peer))
    }
    this.ctx.waitUntil(this.ctx.storage.setAlarm(at))
  }

  private online() {
    const online = new Set<string>()
    for (const ws of this.sockets()) {
      const id = attachment(ws)?.id
      if (id) online.add(id)
    }
    return online
  }

  private commit(s: Session, reason = denied) {
    if (!s.members.length) return this.dispose(expired, s)
    if (s.ended) this.discardCode(s)
    const now = Date.now()
    const online = this.online()
    s.pending = s.pending.filter((p) => p.pendingUntil > now)
    elect(s, online, now)
    this.ctx.storage.kv.put('room', s)
    this.schedule(s, now)
    for (const socket of this.sockets()) {
      const id = attachment(socket)?.id
      if (!id) continue
      const member = s.members.find((p) => p.id === id)
      if (member) send(socket, { type: 'state', room: snapshot(s, member, online) })
      else if (!s.pending.some((p) => p.id === id)) deny(socket, reason)
    }
  }

  async register(
    name: string,
    proof: ArrayBuffer,
    step: string | null,
    invitation?: Session['invitation'],
  ) {
    const s = this.read()
    const now = Date.now()
    const person: Participant = {
      id: hex(12),
      name,
      proof,
      flags: [],
      ready: false,
      pendingUntil: now + approvalTimeout,
    }
    if (step !== null) {
      if (s || !isStep(step)) return { status: 409, message: invalid }
      this.commit({ ...create(person, step, now), invitation })
      return null
    }
    if (!s || s.ended) return { status: 410, message: missing }
    if (s.locked) return { status: 403, message: 'החדר נעול להצטרפות.' }
    if (s.pending.length >= limit || s.members.length >= limit)
      return { status: 409, message: 'החדר מלא כרגע.' }
    if ([...s.members, ...s.pending].some((p) => p.name.toLowerCase() === name.toLowerCase()))
      return { status: 409, message: 'השם כבר בשימוש. בחרו שם אחר.' }
    s.pending.push(person)
    this.commit(s)
    return null
  }

  async fetch() {
    const s = this.read()
    if (this.sockets().filter((ws) => !attachment(ws)?.id).length >= limit)
      return error('נסו להתחבר שוב בעוד רגע.', 429)
    const pair = new WebSocketPair()
    const ws = pair[1]
    this.ctx.acceptWebSocket(ws)
    const now = Date.now()
    ws.serializeAttachment({ id: null, seen: now, window: now, requests: 0 } satisfies Peer)
    if (s) this.schedule(s, now)
    else deny(ws, missing)
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  private async authenticate(ws: WebSocket, peer: Peer, token: unknown) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return deny(ws, denied)
    const proof = await digest(token)
    // Re-read after hashing: an approval, removal or reconnect may have just happened.
    if (ws.readyState !== WebSocket.OPEN || attachment(ws)?.id) return
    const now = Date.now()
    const s = this.read()
    if (!s || now >= peer.seen + authTimeout) return deny(ws, denied)
    const actor = [...s.members, ...s.pending].find((p) => crypto.subtle.timingSafeEqual(p.proof, proof))
    if (!actor || (!s.members.includes(actor) && actor.pendingUntil <= now)) return deny(ws, denied)
    elect(s, this.online(), now)
    for (const old of this.sockets()) {
      if (old !== ws && attachment(old)?.id === actor.id) deny(old, 'החיבור הועבר לחלון אחר.')
    }
    ws.serializeAttachment({ ...peer, id: actor.id, seen: now })
    if (s.pending.includes(actor)) send(ws, { type: 'pending' })
    this.commit(s)
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const peer = attachment(ws)
    if (ws.readyState !== WebSocket.OPEN || !peer) return
    const cmd = typeof message === 'string' && message.length <= 2048 ? decode(message) : null
    if (!cmd) return deny(ws, invalid)
    if (!peer.id) {
      if (cmd.type !== 'auth') return deny(ws, denied)
      return this.authenticate(ws, peer, cmd.token)
    }
    const now = Date.now()
    if (now - peer.window >= 1000) {
      peer.window = now
      peer.requests = 0
    }
    if (++peer.requests > 30) return deny(ws, 'פעולות רבות מדי. התחברו שוב.')
    peer.seen = now
    ws.serializeAttachment(peer)
    if (cmd.type === 'ping') return send(ws, { type: 'pong' })
    const s = this.read()
    if (!s) return deny(ws, expired)
    const actor = [...s.members, ...s.pending].find((p) => p.id === peer.id)
    if (!actor) return deny(ws, denied)
    const problem = apply(s, actor, cmd, this.online(), now)
    if (problem) return send(ws, { type: 'error', message: problem, fatal: false })
    this.commit(s, cmd.type === 'reject' ? 'בקשת ההצטרפות נדחתה.' : 'החיבור לחדר הסתיים.')
  }

  webSocketClose(ws: WebSocket, code: number) {
    if (code !== 1006 && ws.readyState === WebSocket.OPEN) ws.close(1000)
    const s = this.read()
    if (s) this.commit(s)
  }

  webSocketError(ws: WebSocket) {
    this.webSocketClose(ws, 1011)
  }

  alarm() {
    const target = this.ctx.storage.kv.get<CodeTarget>('target')
    if (target) {
      if (target.expires <= Date.now()) this.releaseCode(target.room)
      else this.ctx.waitUntil(this.ctx.storage.setAlarm(target.expires))
      return
    }
    const s = this.read()
    if (!s) return
    for (const ws of this.sockets()) {
      const peer = attachment(ws)
      // A missed heartbeat should trigger a retry, not revoke the participant's credentials.
      if (peer && this.deadline(ws, peer) <= Date.now()) ws.close(4000, 'Idle')
    }
    this.commit(s)
  }
}
