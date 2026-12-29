import {
  localDate,
  shift,
  metrics,
  type Metric,
  type Counts,
  type Student,
  type Profile,
  type Dashboard,
} from '../src/admin/model.ts'
import { restDay } from '../src/restDay.ts'
import { sugyot, dafim, tractateKey } from './live.ts'

const dayMs = 86400000
const bad = (status = 400) => Response.json({ error: status }, { status })
const valid = (s: string) =>
  /^20\d\d-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && shift(s, 0) === s
// Israel's transitions happen after midnight. Use the offset actually in effect at midnight.
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem',
  hour: '2-digit',
  hourCycle: 'h23',
})
export function midnight(day: string) {
  const t = Date.parse(day) - 2 * 3600000
  return Number(clock.format(t)) === 1 ? t - 3600000 : t
}
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / dayMs) + 1
// One catalogue parameter keeps D1's expression depth and aggregate count
// independent of how many sugyot are available. A step contributes once to
// its sugya and once to its daf, including when a sugya spans two dapim.
const groups = JSON.stringify({
  topic: Object.values(sugyot),
  page: Object.values(dafim),
})
const live = Object.values(sugyot).flat().length
const sorts = {
  name: 'name COLLATE NOCASE',
  email: 'email COLLATE NOCASE',
  registered: 'registered',
  last: 'last',
  current: 'current',
  done: 'done',
  topics: 'topics',
  pages: 'pages',
  flags: 'flags',
  status: 'status',
}
const stages = {
  none: 'started IS NULL AND done=0',
  learning: `(started IS NOT NULL OR done>0) AND pages=0`,
  daf: 'pages>0',
  tractate: `done=${live}`,
}
const states = { active: "status='active'", dormant: "status='dormant'", unknown: "status='unknown'" }
const columns =
  'id,name,email,avatar,role,registered,last,current,done,topics,pages,flags,status,started'
type Period = { from: string; to: string; asOf: number; since: number | null; admins: boolean }

// All predicates shared by dashboard and drill-down. SQL fragments only contain constants,
// catalogue identifiers, validated calendar dates or integers. Search/identity are bound.
function scope(p: Period, one = false) {
  const { from, to, asOf, since, admins } = p
  const oldest = shift(from, -between(from, to))
  const cutoff = asOf - 30 * dayMs
  const only = one ? ' AND user_id=?2' : ''
  const end = Math.min(asOf + 1, midnight(shift(to, 1)))
  const common = `WITH catalogue AS MATERIALIZED (
    SELECT kind.key kind, unit.key unit, json_array_length(unit.value) required, member.value item_key
    FROM json_each(?1) kind, json_each(kind.value) unit, json_each(unit.value) member
  ), progress_by_unit AS (
    SELECT user_id, kind, unit, required, count(*) n
    FROM progress JOIN catalogue USING(item_key)
    WHERE field='done' AND value='true'${only} GROUP BY user_id, kind, unit, required
  ), marks AS (
    SELECT user_id, sum(n) FILTER (WHERE kind='topic') done,
      sum(kind='topic' AND n=required) topics, sum(kind='page' AND n=required) pages
    FROM progress_by_unit GROUP BY user_id
  ), flags AS (
    SELECT user_id,count(*) n FROM progress WHERE field IN ('unclear','tosafotUnclear') AND value='true'${only} GROUP BY user_id
  ), days AS (
    SELECT user_id, max(last_at) last,
    max(day BETWEEN '${from}' AND '${to}' AND first_at<${end}) active,
    max(day>='${oldest}' AND day<'${from}') prior
    FROM learning_days WHERE first_at<=${asOf}${only} GROUP BY user_id
  ), milestones AS (
    SELECT user_id,min(CASE WHEN kind='step_opened' THEN first_at END) started
    FROM learning_milestones WHERE kind='step_opened' AND first_at<=${asOf}${only} GROUP BY user_id
  ), achieved AS (
    SELECT user_id,max(kind='sugya_completed') sugya,max(kind='daf_completed') daf,
    max(kind='tractate_completed' AND item_key='${tractateKey}') tractate
    FROM learning_achievements WHERE day BETWEEN '${from}' AND '${to}' AND at<${end}${only} GROUP BY user_id
  ), roster AS (
    SELECT u.id, u.display_name name,u.email,u.avatar_url avatar,u.role,u.created_at registered,
    d.last,d.active,d.prior,ms.started,json_extract(pos.value,'$') current,
    coalesce(m.done,0) done,coalesce(m.topics,0) topics,coalesce(m.pages,0) pages,
    coalesce(f.n,0) flags,a.sugya,a.daf,a.tractate,
    CASE WHEN d.last>${cutoff} THEN 'active'
      WHEN ${since !== null && since <= cutoff ? 1 : 0} AND u.created_at<=${cutoff} AND d.last IS NOT NULL THEN 'dormant'
      ELSE 'unknown' END status
    FROM users u LEFT JOIN marks m ON m.user_id=u.id LEFT JOIN flags f ON f.user_id=u.id
    LEFT JOIN days d ON d.user_id=u.id LEFT JOIN milestones ms ON ms.user_id=u.id
    LEFT JOIN achieved a ON a.user_id=u.id
    LEFT JOIN progress pos ON pos.user_id=u.id AND pos.field='current' AND pos.item_key=''
    WHERE u.created_at<=${asOf} ${admins ? '' : "AND u.role='student'"} ${one ? 'AND u.id=?2' : ''}
  ) `
  const registered = `registered>=${midnight(from)} AND registered<${end}`
  const cohort = `${registered} AND started<${end}`
  const terms: Record<Metric, string> = {
    registered,
    active: 'active=1',
    recent: `id IN (SELECT user_id FROM learning_events WHERE at BETWEEN ${asOf - 900000} AND ${asOf})`,
    started: 'started IS NOT NULL',
    sugya: 'sugya=1',
    daf: 'daf=1',
    tractate: 'tractate=1',
    nowSugya: 'topics>0',
    nowDaf: 'pages>0',
    nowTractate: `done=${live}`,
    returned: `active=1 AND prior=0 AND ${since !== null && since <= midnight(oldest) ? 1 : 0}`,
    dormant: "status='dormant'",
    unclear: 'flags>0',
    cohortStarted: cohort,
    cohortSugya: cohort + ' AND sugya=1',
    cohortDaf: cohort + ' AND sugya=1 AND daf=1',
    cohortTractate: cohort + ' AND sugya=1 AND daf=1 AND tractate=1',
  }
  return { common, terms }
}
function totals(db: D1Database, p: Period) {
  const { common, terms } = scope(p)
  return db
    .prepare(
      common +
        'SELECT ' +
        Object.entries(terms)
          .map(([k, v]) => `count(CASE WHEN ${v} THEN 1 END) AS "${k}"`)
          .join(',') +
        ',coalesce(sum(flags),0) flags FROM roster',
    )
    .bind(groups)
}

async function dashboard(db: D1Database, p: Period) {
  const { from, to, admins, asOf } = p
  const n = between(from, to)
  const past = { ...p, from: shift(from, -n), to: shift(from, -1) }
  const days = Array.from({ length: n }, (_, i) => {
    const d = shift(from, i)
    return [d, midnight(d), midnight(shift(d, 1))]
  })
  const role = admins ? '' : "AND u.role='student'"
  const [current, previous, trend, guests] = await db.batch<Record<string, unknown>>([
    totals(db, p),
    totals(db, past),
    db
      .prepare(
        `WITH dates AS (SELECT value->>0 day,value->>1 t0,value->>2 t1 FROM json_each(?1))
    SELECT d.day,
      (SELECT count(*) FROM users u WHERE u.created_at>=d.t0 AND u.created_at<d.t1 AND u.created_at<=${asOf} ${role}) registered,
      (SELECT count(*) FROM learning_days l JOIN users u ON u.id=l.user_id WHERE l.day=d.day AND l.first_at<=${asOf} ${role}) active,
      coalesce(g.sessions,0) guests FROM dates d LEFT JOIN guest_days g USING(day) ORDER BY d.day`,
      )
      .bind(JSON.stringify(days)),
    db
      .prepare(
        'SELECT coalesce(sum(sessions),0) total,coalesce(sum(CASE WHEN day BETWEEN ? AND ? THEN sessions END),0) previous FROM guest_days',
      )
      .bind(past.from, past.to),
  ])
  return Response.json({
    ...p,
    total: current.results[0] as Counts,
    previous: previous.results[0] as Counts,
    trend: trend.results as Dashboard['trend'],
    guestTotal: Number(guests.results[0].total),
    previousGuests: Number(guests.results[0].previous),
  } satisfies Dashboard)
}

async function students(request: Request, db: D1Database, p: Period) {
  if (Number(request.headers.get('content-length')) > 4096) return bad(413)
  const body = await request.json<Record<string, unknown>>().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad()
  const {
    q = '',
    metric = '',
    stage = '',
    status = '',
    start = '',
    end = '',
    sort = 'last',
    dir = 'desc',
    page = 1,
  } = body
  if (
    typeof q !== 'string' ||
    q.length > 320 ||
    typeof page !== 'number' ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000 ||
    typeof metric !== 'string' ||
    (metric && !Object.hasOwn(metrics, metric)) ||
    typeof sort !== 'string' ||
    !Object.hasOwn(sorts, sort) ||
    typeof stage !== 'string' ||
    (stage && !Object.hasOwn(stages, stage)) ||
    typeof status !== 'string' ||
    (status && !Object.hasOwn(states, status)) ||
    typeof start !== 'string' ||
    (start && !valid(start)) ||
    typeof end !== 'string' ||
    (end && !valid(end)) ||
    (start && end && end < start)
  )
    return bad()
  const { common, terms } = scope(p)
  const filter = [
    metric && terms[metric as Metric],
    stage && stages[stage as keyof typeof stages],
    status && states[status as keyof typeof states],
    start && 'registered>=' + midnight(start),
    end && 'registered<' + midnight(shift(end, 1)),
    '(instr(lower(name),lower(?2))>0 OR instr(lower(email),lower(?2))>0)',
  ]
    .filter(Boolean)
    .join(' AND ')
  const base =
    common +
    ' SELECT ' +
    columns +
    `,count(*) OVER() n,sum(flags) OVER() nf FROM roster WHERE ${filter} ORDER BY ${sorts[sort as keyof typeof sorts]} ${dir === 'asc' ? 'ASC' : 'DESC'},id LIMIT 25 OFFSET ${(page - 1) * 25}`
  const { results } = await db
    .prepare(base)
    .bind(groups, q.trim())
    .all<Student & { n: number; nf: number }>()
  return Response.json({
    items: results.map(({ n, nf, ...s }) => s),
    count: results[0]?.n ?? 0,
    flags: results[0]?.nf ?? 0,
    page,
    asOf: p.asOf,
  })
}

async function profile(db: D1Database, p: Period, id: string) {
  const { common } = scope({ ...p, admins: true }, true)
  const [who, progress, dates, events] = await db.batch<Record<string, unknown>>([
    db.prepare(common + 'SELECT ' + columns + ' FROM roster').bind(groups, id),
    db
      .prepare(
        "SELECT field,item_key FROM progress WHERE user_id=? AND field IN ('done','unclear','tosafotUnclear') AND value='true'",
      )
      .bind(id),
    db.prepare('SELECT day FROM learning_days WHERE user_id=? ORDER BY day DESC').bind(id),
    db
      .prepare(
        'SELECT kind,item_key,at FROM learning_events WHERE user_id=? AND at>=? ORDER BY at DESC,id DESC LIMIT 40',
      )
      .bind(id, p.asOf - 90 * dayMs),
  ])
  if (!who.results.length) return bad(404)
  const days = new Set(dates.results.map((d) => Date.parse(String(d.day)) / dayMs))
  let streak = 0
  if (days.size)
    for (let i = days.values().next().value!; streak < days.size; i--) {
      if (days.has(i)) streak++
      else if (!restDay(i)) break
    }
  return Response.json({
    student: who.results[0] as Student,
    progress: progress.results as Profile['progress'],
    days: days.size,
    streak,
    events: events.results as Profile['events'],
  } satisfies Profile)
}

export async function adminData(request: Request, db: D1Database) {
  const url = new URL(request.url)
  const arg = (k: string) => url.searchParams.get(k) || ''
  const now = Date.now()
  const asOf = arg('asOf') ? Number(arg('asOf')) : now
  if (!Number.isSafeInteger(asOf) || asOf > now || asOf < now - 3600000) return bad(409)
  const today = localDate(asOf)
  const meta = await db
    .prepare(
      'SELECT (SELECT started_at FROM measurement_start WHERE id=1) since,min(created_at) first FROM users',
    )
    .first<{ since: number | null; first: number | null }>()
  const from =
    arg('from') === 'all'
      ? localDate(Math.min(meta?.first ?? asOf, meta?.since ?? asOf))
      : arg('from') || shift(today, -6)
  const to = arg('to') || today
  if (!valid(from) || !valid(to) || from > to || to > today || between(from, to) > 3660) return bad()
  const p = { from, to, asOf, admins: arg('admins') === '1', since: meta?.since ?? null }
  if (request.method === 'GET' && url.pathname === '/api/admin/dashboard') return dashboard(db, p)
  if (request.method === 'POST' && url.pathname === '/api/admin/students')
    return students(request, db, p)
  const match = /^\/api\/admin\/students\/([\da-f-]{36})$/i.exec(url.pathname)
  if (request.method === 'GET' && match) return profile(db, p, match[1])
  return bad(404)
}
