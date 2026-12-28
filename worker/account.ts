import type { Item, Note, Preferences, Snapshot } from '../src/account/types.ts'
import { parentSteps, turnCounts } from './catalog.ts'
import { exportLearning } from './learning.ts'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)
const noteField = (field: string) => field === 'notes' || field === 'tosafotNotes'
const error = (status: number) => Response.json({ error: status }, { status })
const empty = () => new Response(null, { status: 204 })

function validNote(n: unknown): n is Note {
  return (
    object(n) &&
    Object.keys(n).length === 4 &&
    typeof n.body === 'string' &&
    !!n.body.trim() &&
    n.body.length <= 524288 &&
    typeof n.title === 'string' &&
    n.title.length <= 160 &&
    typeof n.pinned === 'boolean' &&
    Array.isArray(n.tags) &&
    n.tags.length <= 20 &&
    n.tags.every((t) => typeof t === 'string' && t.length <= 40)
  )
}

function validItem(item: unknown): item is Item {
  if (!object(item)) return false
  const { id, field, key, value, updatedAt } = item
  if (
    typeof id !== 'string' ||
    !uuid.test(id) ||
    typeof key !== 'string' ||
    typeof updatedAt !== 'number' ||
    !Number.isSafeInteger(updatedAt) ||
    updatedAt < 0 ||
    updatedAt > Date.now() + 300000
  )
    return false
  switch (field) {
    case 'current':
      return key === '' && typeof value === 'string' && Object.hasOwn(turnCounts, value)
    case 'size':
    case 'focusSize':
      return key === '' && typeof value === 'number' && [0, 1, 2, 3].includes(value)
    case 'explain':
    case 'vowels':
      return key === '' && typeof value === 'boolean'
    case 'mode':
      return (
        key === '' &&
        (value === null || value === 'guided' || value === 'standard' || value === 'independent')
      )
    case 'notes':
    case 'tosafotNotes':
      return (
        Object.hasOwn(field === 'notes' ? turnCounts : parentSteps, key) &&
        (value === null || validNote(value))
      )
    case 'done':
    case 'saved':
    case 'review':
    case 'unclear':
      return Object.hasOwn(turnCounts, key) && (value === true || value === null)
    case 'tosafotUnclear':
    case 'tosafotDone':
    case 'tosafotStarred':
      return Object.hasOwn(parentSteps, key) && (value === true || value === null)
    case 'manualDafim':
      return /^(?:[2-9]|[12][0-9]|3[0-2])$/.test(key) && (value === true || value === null)
    default:
      return false
  }
}

function validSettings(s: unknown): s is Preferences {
  return (
    object(s) &&
    typeof s.displayName === 'string' &&
    !!s.displayName.trim() &&
    s.displayName.length <= 80 &&
    (s.paceType === 'none' || s.paceType === 'daf' || s.paceType === 'amud') &&
    typeof s.paceTarget === 'number' &&
    Number.isInteger(s.paceTarget) &&
    s.paceTarget >= 1 &&
    s.paceTarget <= 31 &&
    typeof s.newsletter === 'boolean' &&
    typeof s.reminders === 'boolean' &&
    typeof s.time === 'string' &&
    /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(s.time) &&
    Array.isArray(s.days) &&
    (!s.reminders || s.days.length > 0) &&
    s.days.length <= 7 &&
    new Set(s.days).size === s.days.length &&
    s.days.every((n) => Number.isInteger(n) && n >= 0 && n <= 6)
  )
}

// Limit the decoded request even if Content-Length was omitted.
async function readBody(request: Request) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') return error(415)
  const reader = request.body?.getReader()
  if (!reader) return error(400)
  const decoder = new TextDecoder()
  let size = 0,
    text = ''
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) break
    size += chunk.value.length
    if (size > 1800000) {
      await reader.cancel()
      return error(413)
    }
    text += decoder.decode(chunk.value, { stream: true })
  }
  try {
    const data: unknown = JSON.parse(text + decoder.decode())
    return object(data) ? data : error(400)
  } catch {
    return error(400)
  }
}

function decode(row: Record<string, unknown>): Item {
  return {
    id: row.id,
    field: row.field,
    key: row.item_key,
    updatedAt: row.updated_at,
    value: JSON.parse(String(row.value)),
  } as Item
}

// Every item write is one SQL statement, including a full legacy import.
// Treats missing keys differently from explicit deletions. A guest's backup
// cannot replace an established reading position or undo a deletion.
function upsert(db: D1Database, owner: string, items: Item[], guest: boolean) {
  const rows = items.map(({ id, field, key, updatedAt, value }) => ({
    id,
    field,
    key,
    updatedAt,
    value,
  }))
  return db
    .prepare(
      `
    INSERT INTO progress (user_id, id, field, item_key, updated_at, value)
    SELECT ?1, value->>'id', value->>'field', value->>'key', value->>'updatedAt', value->'value'
    FROM json_each(?2) WHERE 1
    ON CONFLICT(user_id, field, item_key) DO UPDATE SET
      id = excluded.id, updated_at = excluded.updated_at, value = excluded.value
    WHERE (?3 = 0 OR (progress.item_key <> '' AND progress.value <> 'null' AND excluded.value <> 'null'))
      AND (excluded.updated_at, excluded.id) > (progress.updated_at, progress.id)
  `,
    )
    .bind(owner, JSON.stringify(rows), guest ? 1 : 0)
}

function saveSettings(db: D1Database, user: string, s: Preferences) {
  return [
    db.prepare('UPDATE users SET display_name = ? WHERE id = ?').bind(s.displayName.trim(), user),
    db
      .prepare(
        `
      INSERT INTO user_settings(user_id, pace_type, pace_target, newsletter, reminders, days, time)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET pace_type = excluded.pace_type, pace_target = excluded.pace_target,
        newsletter = excluded.newsletter, reminders = excluded.reminders, days = excluded.days, time = excluded.time
    `,
      )
      .bind(
        user,
        s.paceType,
        s.paceTarget,
        Number(s.newsletter),
        Number(s.reminders),
        JSON.stringify(s.days),
        s.time,
      ),
  ]
}

// D1 batch is transactional. Pollers must see a revision and all its data
// together, even while another device is writing to the same account.
async function snapshot(
  db: D1Database,
  user: string,
  csrf: string,
  writes: D1PreparedStatement[] = [],
  exporting = false,
) {
  const extra = exporting
    ? [
        db
          .prepare(
            `SELECT v.* FROM note_versions v JOIN progress p USING (user_id, field, item_key)
      WHERE v.user_id = ? AND (v.updated_at, v.id) <> (p.updated_at, p.id) ORDER BY v.updated_at, v.id`,
          )
          .bind(user),
        db
          .prepare(
            'SELECT type, granted, version, at, source FROM consents WHERE user_id = ? ORDER BY at',
          )
          .bind(user),
        db.prepare('SELECT action, at FROM audit_log WHERE user_id = ? ORDER BY at').bind(user),
        db.prepare('SELECT created_at, expires_at FROM sessions WHERE user_id = ?').bind(user),
      ]
    : []
  const results = await db.batch<Record<string, unknown>>([
    ...writes,
    db
      .prepare(
        `SELECT u.*, s.* FROM users u LEFT JOIN user_settings s ON s.user_id = u.id WHERE u.id = ?`,
      )
      .bind(user),
    db.prepare('SELECT * FROM progress WHERE user_id = ?').bind(user),
    ...extra,
  ])
  const [profile, data, history, consents, log, sessions] = results.slice(writes.length)
  const p = profile.results[0]
  if (!p) return error(401)
  const settings: Preferences = {
    displayName: String(p.display_name),
    paceType: (p.pace_type ?? 'none') as Preferences['paceType'],
    paceTarget: Number(p.pace_target ?? 1),
    newsletter: !!p.newsletter,
    reminders: !!p.reminders,
    days: JSON.parse(String(p.days ?? '[0,1,2,3,4]')),
    time: String(p.time ?? '19:00'),
  }
  const common = {
    userId: user,
    revision: Number(p.revision),
    email: String(p.email),
    avatarUrl: typeof p.avatar_url === 'string' ? p.avatar_url : null,
    settings,
    items: data.results.map(decode),
  }
  if (!exporting)
    return Response.json({
      ...common,
      canAdmin: p.role === 'admin' || p.role === 'super_admin',
      csrf,
    } satisfies Snapshot)
  return Response.json(
    {
      ...common,
      googleSub: p.google_sub,
      createdAt: p.created_at,
      lastLoginAt: p.last_login_at,
      history: history.results.map(decode),
      consents: consents.results,
      auditLog: log.results,
      sessions: sessions.results,
      ...(await exportLearning(db, user)),
    },
    { headers: { 'Content-Disposition': 'attachment; filename="gemara-account.json"' } },
  )
}

async function writeItems(db: D1Database, user: string, csrf: string, items: Item[], guest: boolean) {
  try {
    return await snapshot(db, user, csrf, [upsert(db, user, items, guest)])
  } catch (cause) {
    // A UUID may not be re-used for a different source by the same user.
    // SQLite rolls back the entire batch, including version triggers.
    if (
      cause instanceof Error &&
      cause.message.includes('UNIQUE constraint failed: progress.user_id, progress.id')
    )
      return error(409)
    throw cause
  }
}

async function notes(request: Request, url: URL, db: D1Database, user: string, csrf: string) {
  const id = url.searchParams.get('id')
  const current = await db
    .prepare(
      `
    SELECT * FROM notes WHERE user_id = ?1 AND (?2 IS NULL OR id = ?2) AND deleted_at IS NULL
  `,
    )
    .bind(user, id)
    .all()
  if (id !== null && !current.results.length) return error(404)
  const list = current.results.map(decode)
  if (request.method === 'GET') return Response.json({ items: list })
  let item: Item
  if (request.method === 'DELETE') {
    if (!id) return error(400)
    item = { ...list[0], value: null, updatedAt: Math.max(Date.now(), list[0].updatedAt + 1) }
  } else if (request.method === 'PUT' || request.method === 'POST') {
    const body = await readBody(request)
    if (body instanceof Response) return body
    if (!validItem(body) || !noteField(body.field) || !body.value) return error(400)
    const found = list.find((n) => n.id === body.id && n.key === body.key && n.field === body.field)
    if (request.method === 'PUT' && !found) return error(404)
    if (
      request.method === 'POST' &&
      list.some((n) => n.key === body.key && n.field === body.field && !found)
    )
      return error(409)
    item = body
  } else return error(405)
  return writeItems(db, user, csrf, [item], false)
}

// The caller supplies userId exclusively from the verified server session.
// Never take an owner from client input, including for reads and exports.
export async function account(
  request: Request,
  db: D1Database,
  userId: string,
  csrf: string,
  allowMail = true,
): Promise<Response> {
  const url = new URL(request.url)
  const route = request.method + ' ' + url.pathname
  if (route === 'GET /api/me') {
    const revision = request.headers.get('X-Study-Revision') ?? url.searchParams.get('revision')
    if (revision !== null && request.headers.get('X-CSRF-Token') === csrf) {
      const current = await db
        .prepare('SELECT revision FROM users WHERE id = ?')
        .bind(userId)
        .first('revision')
      if (String(current) === revision && current !== null) return empty()
    }
    return snapshot(db, userId, csrf)
  }
  if (route === 'GET /api/export') return snapshot(db, userId, csrf, [], true)
  if (route === 'DELETE /api/account') {
    try {
      await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run()
    } catch (cause) {
      if (cause instanceof Error && cause.message.includes('last super admin')) return error(409)
      throw cause
    }
    return empty()
  }
  if (url.pathname === '/api/notes') return notes(request, url, db, userId, csrf)
  if (!['PUT /api/settings', 'POST /api/progress', 'POST /api/merge'].includes(route)) return error(405)
  const data = await readBody(request)
  if (data instanceof Response) return data
  if (url.pathname === '/api/settings') {
    if (!validSettings(data)) return error(400)
    if (!allowMail && (data.newsletter || data.reminders)) return error(503)
    return snapshot(db, userId, csrf, saveSettings(db, userId, data))
  }
  const { items } = data
  if (
    !Array.isArray(items) ||
    items.length > 1024 ||
    !items.every(validItem) ||
    new Set(items.map((item) => item.id)).size !== items.length ||
    new Set(items.map((item) => item.field + ':' + item.key)).size !== items.length
  )
    return error(400)
  return writeItems(db, userId, csrf, items, url.pathname === '/api/merge')
}
