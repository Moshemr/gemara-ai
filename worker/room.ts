import { atStep, type Cursor, type Person, type Room } from '../src/room/protocol.ts'
import { parentSteps, turnCounts } from './catalog.ts'

export const limit = 12
export const lifetime = 6 * 60 * 60_000
export const summaryTime = 15 * 60_000
export const grace = 10_000
export const isStep = (value: unknown): value is string =>
  typeof value === 'string' && Object.hasOwn(turnCounts, value)
export const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

export type Participant = Person & {
  proof: ArrayBuffer
  ready: boolean
  flags: string[]
  pendingUntil: number
}

export type Session = Pick<
  Room,
  'host' | 'deputy' | 'locked' | 'cursor' | 'steps' | 'tosafot' | 'ended' | 'expires'
> & {
  members: Participant[]
  pending: Participant[]
  transferAt: number | null
  finalCounts?: Record<string, number>
  invitation?: { room: string; code: string }
}

export function create(host: Participant, step: string, now: number): Session {
  return {
    host: host.id,
    members: [host],
    pending: [],
    deputy: null,
    locked: false,
    transferAt: null,
    cursor: atStep(step),
    steps: [step],
    tosafot: [],
    ended: false,
    expires: now + lifetime,
  }
}

function flagCounts(s: Session) {
  const counts: Record<string, number> = {}
  for (const p of s.members) for (const id of p.flags) counts[id] = (counts[id] ?? 0) + 1
  return counts
}

// Explicit projections keep credentials and other students' choices off the wire.
export function snapshot(s: Session, me: Participant, online: Set<string>): Room {
  const isHost = me.id === s.host
  const counts = s.finalCounts ?? (isHost ? flagCounts(s) : {})
  return {
    me: me.id,
    host: s.host,
    ...(isHost && !s.locked && !s.ended && s.invitation ? { code: s.invitation.code } : {}),
    deputy: s.deputy,
    locked: s.locked,
    cursor: s.cursor,
    members: s.members.map(({ id, name }) => ({ id, name, online: online.has(id) })),
    pending: isHost ? s.pending.map(({ id, name }) => ({ id, name })) : [],
    ready: s.members.filter((p) => p.id !== s.host && p.ready && online.has(p.id)).length,
    myReady: !isHost && me.ready,
    mine: me.flags,
    counts,
    steps: s.steps,
    tosafot: s.tosafot,
    ended: s.ended,
    expires: s.expires,
  }
}

function promote(s: Session, next: Participant) {
  s.host = next.id
  next.ready = false
  s.deputy = null
  s.transferAt = null
}

// Approval order is the tie-breaker. If no participant is connected, the
// expired deadline remains until an approved member (or the host) returns.
export function elect(s: Session, online: Set<string>, now: number) {
  if (online.has(s.host) || s.ended) {
    s.transferAt = null
    return
  }
  s.transferAt ??= now + grace
  if (now < s.transferAt) return
  const candidates = s.members.filter((p) => online.has(p.id))
  const next = candidates.find((p) => p.id === s.deputy) ?? candidates[0]
  if (next) promote(s, next)
}

function readCursor(raw: unknown): Cursor | null {
  if (!record(raw)) return null
  const { step, turn, tab, tosafot, quiz } = raw
  if (
    !isStep(step) ||
    typeof turn !== 'number' ||
    !Number.isInteger(turn) ||
    turn < 0 ||
    turn >= turnCounts[step]
  )
    return null
  if (
    tab !== 'explanation' &&
    tab !== 'rashi' &&
    tab !== 'dictionary' &&
    tab !== 'tosafot' &&
    tab !== 'visual'
  )
    return null
  if (quiz !== 'closed' && quiz !== 'question' && quiz !== 'answer') return null
  if (tosafot !== null && (typeof tosafot !== 'string' || parentSteps[tosafot] !== step)) return null
  return { step, turn, tab, tosafot: tab === 'tosafot' ? tosafot : null, quiz }
}

export function apply(
  s: Session,
  actor: Participant,
  cmd: Record<string, unknown>,
  online: Set<string>,
  now: number,
): string | undefined {
  const { type, id, value } = cmd
  const isHost = actor.id === s.host
  const invalid = 'הפעולה אינה תקינה.'
  if (type === 'leave') {
    s.pending = s.pending.filter((p) => p !== actor)
    s.members = s.members.filter((p) => p !== actor)
    if (s.deputy === actor.id) s.deputy = null
    if (isHost) {
      s.host = ''
      s.transferAt = now
      elect(s, online, now)
    }
    return
  }
  if (!s.members.includes(actor)) return 'יש להמתין לאישור המנחה.'
  if (s.ended) return 'המפגש הסתיים.'
  if (type === 'ready' && !isHost && typeof value === 'boolean') {
    actor.ready = value
    return
  }
  if (type === 'flag') {
    if (
      typeof value !== 'boolean' ||
      typeof id !== 'string' ||
      !(s.steps.includes(id) || s.tosafot.includes(id))
    )
      return invalid
    if (value !== actor.flags.includes(id))
      actor.flags = value ? [...actor.flags, id] : actor.flags.filter((key) => key !== id)
    return
  }
  if (!isHost) return 'הפעולה זמינה למנחה בלבד.'
  switch (type) {
    case 'approve':
    case 'reject': {
      const candidate = s.pending.find((p) => p.id === id)
      if (!candidate || candidate.pendingUntil <= now) return 'הבקשה כבר אינה זמינה.'
      if (type === 'approve') {
        if (s.members.length >= limit) return 'החדר מלא.'
        s.members.push(candidate)
      }
      s.pending = s.pending.filter((p) => p !== candidate)
      return
    }
    case 'deputy':
    case 'transfer':
    case 'remove': {
      if (type === 'deputy' && id === null) {
        s.deputy = null
        return
      }
      const target = s.members.find((p) => p.id === id)
      if (!target || target === actor) return invalid
      if (type === 'remove') {
        s.members = s.members.filter((p) => p !== target)
        if (s.deputy === id) s.deputy = null
      } else if (!online.has(target.id)) return 'המשתתף אינו מחובר כרגע.'
      else if (type === 'transfer') promote(s, target)
      else s.deputy = target.id
      return
    }
    case 'lock':
      if (typeof value !== 'boolean') return invalid
      s.locked = value
      return
    case 'move': {
      const c = readCursor(cmd.cursor)
      if (!c) return invalid
      if (s.cursor.step !== c.step || (c.quiz === 'question' && s.cursor.quiz !== 'question'))
        for (const p of s.members) p.ready = false
      s.cursor = c
      if (!s.steps.includes(c.step)) {
        const seen = new Set([...s.steps, c.step])
        s.steps = Object.keys(turnCounts).filter((key) => seen.has(key))
      }
      if (c.tosafot && !s.tosafot.includes(c.tosafot)) {
        const seen = new Set([...s.tosafot, c.tosafot])
        s.tosafot = Object.keys(parentSteps).filter((key) => seen.has(key))
      }
      return
    }
    case 'end':
      s.finalCounts = flagCounts(s)
      s.ended = true
      s.pending = []
      s.locked = true
      s.expires = Math.min(s.expires, now + summaryTime)
      return
    default:
      return invalid
  }
}
