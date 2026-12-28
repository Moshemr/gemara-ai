import { consentVersion } from '../src/consentVersion.ts'
import { authenticate, type IdentityEnv } from './identity.ts'
import { parentSteps, turnCounts } from './catalog.ts'
import { dafim, sugyot, tractateKey } from './live.ts'

type LearningEnv = IdentityEnv & { LEARNING_ANALYTICS?: string }
type Action = { id: string; kind: string; key: string; at: number }
type Mark = { id: string; item_key: string; updated_at: number }

const israelDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem' })
const day = 86400000
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const reply = (status: number) => new Response(null, { status })

// Refuse arbitrary strings, identities, device data, extra fields, or review content.
function valid(action: unknown, now: number): action is Action {
  if (!action || typeof action !== 'object' || Object.keys(action).length !== 4) return false
  const { id, kind, key, at } = action as Action
  if (
    typeof id !== 'string' ||
    !uuid.test(id) ||
    typeof key !== 'string' ||
    !Number.isSafeInteger(at) ||
    at < now - day ||
    at > now + 300000
  )
    return false
  switch (kind) {
    case 'step_opened':
    case 'step_completed':
      return Object.hasOwn(turnCounts, key)
    case 'review_revealed':
      return Object.hasOwn(turnCounts, key) || Object.hasOwn(parentSteps, key)
    case 'chavruta_created':
    case 'chavruta_joined':
      return key === ''
    default:
      return false
  }
}

async function readActions(request: Request, now: number) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415)
  const reader = request.body?.getReader()
  if (!reader) return reply(400)
  const bytes = new Uint8Array(20000)
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.length > bytes.length) {
      await reader.cancel()
      return reply(413)
    }
    bytes.set(value, size)
    size += value.length
  }
  try {
    const events: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)))
    if (
      Array.isArray(events) &&
      events.length &&
      events.length <= 100 &&
      events.every((e) => valid(e, now))
    )
      return events as Action[]
  } catch {
    // Invalid bodies must not reach logs or the database.
  }
  return reply(400)
}

const groups = [
  ...Object.entries(sugyot).map(([key, ids]) => ({ kind: 'sugya_completed', key, ids })),
  ...Object.entries(dafim).map(([key, ids]) => ({ kind: 'daf_completed', key, ids })),
  { kind: 'tractate_completed', key: tractateKey, ids: Object.values(dafim).flat() },
]

// A completion must name a real, acknowledged change to the user's own current
// progress. Never infer activity from a sync, import, login, or manual daf mark.
// The last required step can be anywhere in a sugya, including on the first amud.
async function completions(db: D1Database, user: string, changes: Action[]) {
  if (!changes.length) return []
  const { results } = await db
    .prepare(
      "SELECT item_key, id, updated_at FROM progress WHERE user_id = ? AND field = 'done' AND value = 'true'",
    )
    .bind(user)
    .all<Mark>()
  const done = new Map(results.map((mark) => [mark.item_key, mark]))
  const accepted = changes.filter((change) => {
    const mark = done.get(change.key)
    return mark?.id === change.id && mark.updated_at === change.at
  })
  const completed = new Map(accepted.map((change) => [change.key, change]))
  for (const { kind, key, ids } of groups) {
    if (!ids.every((id) => done.has(id))) continue
    // A deterministic tie-break keeps a bulk mark or retried batch idempotent.
    const final = ids.reduce((a, b) => (done.get(a)!.updated_at > done.get(b)!.updated_at ? a : b))
    const last = completed.get(final)
    if (last) accepted.push({ id: last.id + ':' + kind, kind, key, at: last.at })
  }
  return accepted
}

// Called after the account API's origin and rate checks. No analytics endpoint
// can read personal account state into the response or accept a caller-chosen user.
export async function learning(request: Request, env: LearningEnv) {
  const url = new URL(request.url)
  if (env.LEARNING_ANALYTICS !== 'enabled') return reply(404)
  if (request.method !== 'POST') return reply(405)
  if (
    url.origin !== env.ACCOUNT_ORIGIN ||
    request.headers.get('Origin') !== url.origin ||
    request.headers.get('X-Learning-Consent') !== String(consentVersion) ||
    url.search
  )
    return reply(403)
  const session = await authenticate(request, env)
  const now = Date.now()
  if (url.pathname === '/api/guest-activity') {
    // The runtime can provide an empty stream even for a zero-byte POST.
    const reader = request.body?.getReader()
    if (reader && !(await reader.read()).done) {
      await reader.cancel()
      return reply(400)
    }
    // A stale guest tab after sign-in must not double count the learner.
    if (!(session instanceof Response && session.status === 401)) return reply(403)
    await env.DB.prepare(
      'INSERT INTO guest_days(day,sessions) VALUES (?,1) ON CONFLICT(day) DO UPDATE SET sessions = sessions+1',
    )
      .bind(israelDate.format(now))
      .run()
    return reply(204)
  }
  if (url.pathname !== '/api/learning-events') return reply(404)
  if (session instanceof Response) return session
  const actions = await readActions(request, now)
  if (actions instanceof Response) return actions
  const events = [
    ...actions.filter((e) => e.kind !== 'step_completed'),
    ...(await completions(
      env.DB,
      session.userId,
      actions.filter((e) => e.kind === 'step_completed'),
    )),
  ]
  if (events.length) {
    const rows = events.map(({ id, kind, key, at }) => {
      const time = Math.min(now, at)
      return { id, kind, key, at: time, day: israelDate.format(time) }
    })
    await env.DB.prepare(
      `
      INSERT INTO learning_events (user_id, id, kind, item_key, at, day)
      SELECT ?1, value->>'id', value->>'kind', value->>'key', value->>'at', value->>'day'
      FROM json_each(?2) WHERE 1
      ON CONFLICT(user_id,id) DO NOTHING
    `,
    )
      .bind(session.userId, JSON.stringify(rows))
      .run()
  }
  return reply(204)
}

export async function pruneLearning(db: D1Database, now = Date.now()) {
  await db
    .prepare('DELETE FROM learning_events WHERE at < ?')
    .bind(now - 90 * day)
    .run()
}

export async function exportLearning(db: D1Database, user: string) {
  const tables = ['learning_events', 'learning_days', 'learning_milestones', 'learning_achievements']
  // Keep existing personal exports available while the migration rolls out.
  if (
    !(await db
      .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='learning_events'")
      .first())
  )
    return {}
  const data = await db.batch(
    tables.map((table) => db.prepare('SELECT * FROM ' + table + ' WHERE user_id = ?').bind(user)),
  )
  return { learning: Object.fromEntries(tables.map((table, i) => [table, data[i].results])) }
}
