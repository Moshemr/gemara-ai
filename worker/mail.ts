import { brand, dedication, domain, slogan, support } from '../src/brand.ts'

export interface MailEnv {
  DB: D1Database
  ACCOUNT_ORIGIN: string
  EMAIL?: SendEmail
  SENDER_API_KEY?: string
  SENDER_GROUP_ID?: string
}

export function mailEnabled(env: MailEnv) {
  return !!(env.EMAIL && env.SENDER_API_KEY && env.SENDER_GROUP_ID)
}

const from = { name: brand, email: support }
const signature = `${brand} • ${slogan} • ${domain}\n${dedication}`
const api = 'https://api.sender.net/v2/subscribers'
const headers = (key: string) => ({
  Authorization: 'Bearer ' + key,
  'Content-Type': 'application/json',
  Accept: 'application/json',
})
const digest = async (token: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))),
    (n) => n.toString(16).padStart(2, '0'),
  ).join('')

async function unsubscribe(env: MailEnv, id: string) {
  if (!env.SENDER_API_KEY) throw new Error('Mail service unavailable')
  const result = await fetch(api + '/' + encodeURIComponent(id), {
    headers: headers(env.SENDER_API_KEY),
    method: 'DELETE',
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
  })
  if (!result.ok && result.status !== 404) throw new Error('Removal pending')
}

export async function removeSubscriber(env: MailEnv, user: string) {
  const id = await env.DB.prepare('SELECT subscriber FROM mailing WHERE user_id=?')
    .bind(user)
    .first<string>('subscriber')
  if (!id) return
  await unsubscribe(env, id)
  await env.DB.prepare('UPDATE mailing SET subscriber=NULL WHERE user_id=? AND subscriber=?')
    .bind(user, id)
    .run()
}

async function subscribe(env: MailEnv, user: string, email: string, confirmed: number) {
  const result = await fetch(api, {
    headers: headers(env.SENDER_API_KEY!),
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ email, groups: [env.SENDER_GROUP_ID] }),
  })
  if (!result.ok) throw new Error('Subscription pending')
  const id = (await result.json<{ data?: { id?: string | number } }>()).data?.id
  if (!id) throw new Error('Missing subscription identifier')
  const saved = await env.DB.prepare(
    'UPDATE mailing SET subscriber=? WHERE user_id=? AND confirmed_at=?',
  )
    .bind(String(id), user, confirmed)
    .run()
  // Revocation/deletion might have occurred during the provider request.
  if (!saved.meta.changes) await unsubscribe(env, String(id))
}

// The capability from the email fragment is supplied in a POST body. No
// account cookie, address, or bearer token in access logs or referrers.
export async function mailAction(request: Request, env: MailEnv) {
  const invalid = () => new Response(null, { status: 400 })
  if (
    request.method !== 'POST' ||
    request.headers.get('Origin') !== env.ACCOUNT_ORIGIN ||
    request.headers.get('Content-Type') !== 'application/json' ||
    Number(request.headers.get('Content-Length') ?? Infinity) > 256
  )
    return invalid()
  const body = await request.json<{ token?: string; action?: string }>().catch(() => null)
  if (!body?.token || !/^[a-f\d-]{36}$/.test(body.token)) return invalid()
  const hash = await digest(body.token)
  if (body.action === 'stop') {
    const result = await env.DB.prepare(
      `UPDATE user_settings SET reminders=0
      WHERE user_id=(SELECT user_id FROM mailing WHERE reminder_stop=?) AND reminders=1`,
    )
      .bind(hash)
      .run()
    if (!result.meta.changes) return invalid()
  } else if (body.action === 'confirm' && mailEnabled(env)) {
    const now = Date.now()
    const [result] = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO consents (user_id,type,granted,version,at,source)
        SELECT user_id,'newsletter',1,'1',?,'email' FROM mailing WHERE confirmation=? AND expires>?`,
      ).bind(now, hash, now),
      env.DB.prepare(
        'UPDATE mailing SET confirmed_at=?,confirmation=NULL WHERE confirmation=? AND expires>?',
      ).bind(now, hash, now),
    ])
    if (!result.meta.changes) return invalid()
  } else return invalid()
  return new Response(null, { status: 204 })
}

const israel = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
function localTime(now: number) {
  const values = Object.fromEntries(israel.formatToParts(now).map((p) => [p.type, p.value]))
  const date = [values.year, values.month, values.day].join('-')
  return { date, time: values.hour + ':' + values.minute, day: new Date(date).getUTCDay() }
}
export async function processMail(env: MailEnv, now: number, onlyUser?: string) {
  if (!mailEnabled(env)) return
  const db = env.DB
  const { date, time, day } = localTime(now)
  // Limit work per invocation. Re-check consent when claiming each delivery.
  const targets = await db
    .prepare(
      `SELECT m.user_id, u.email, m.subscriber, m.confirmed_at, s.newsletter, s.reminders, s.time
    FROM mailing m JOIN users u ON u.id=m.user_id JOIN user_settings s USING(user_id)
    WHERE (?1 IS NULL OR m.user_id=?1) AND (
      (m.subscriber IS NOT NULL AND m.confirmed_at IS NULL) OR
      (s.newsletter=1 AND m.subscriber IS NULL AND (m.confirmed_at IS NOT NULL OR m.confirmation IS NULL)) OR
      (s.reminders=1 AND s.time=?2 AND m.reminded_on IS NOT ?3 AND EXISTS(SELECT 1 FROM json_each(s.days) WHERE value=?4))
    ) ORDER BY s.time=?2 DESC LIMIT 40`,
    )
    .bind(onlyUser ?? null, time, date, day)
    .all<{
      user_id: string
      email: string
      subscriber: string | null
      confirmed_at: number | null
      newsletter: number
      reminders: number
      time: string
    }>()
  for (const row of targets.results) {
    const user = row.user_id
    const send = (subject: string, text: string) =>
      env.EMAIL!.send({
        from,
        to: row.email,
        subject: brand + ' · ' + subject,
        text: text + '\n\n' + signature,
      })
    const link = env.ACCOUNT_ORIGIN + '/learn/#mail='
    try {
      if (row.subscriber && !row.confirmed_at) await removeSubscriber(env, user)
      if (row.newsletter && !row.subscriber) {
        if (row.confirmed_at) await subscribe(env, user, row.email, row.confirmed_at)
        else {
          const token = crypto.randomUUID()
          const hash = await digest(token)
          const claimed = await db
            .prepare(
              `UPDATE mailing SET confirmation=?,expires=? WHERE user_id=? AND confirmation IS NULL
            AND confirmed_at IS NULL AND EXISTS(SELECT 1 FROM user_settings WHERE user_id=? AND newsletter=1)`,
            )
            .bind(hash, now + 86400000, user, user)
            .run()
          if (claimed.meta.changes)
            try {
              await send(
                'אישור הרשמה לעדכונים',
                'לאישור קבלת עדכונים ודבר תורה שבועי בתוך 24 שעות\n' +
                  link +
                  'confirm.' +
                  token +
                  '\nאם לא ביקשת להירשם אפשר להתעלם מהודעה זו.',
              )
            } catch {
              await db
                .prepare('UPDATE mailing SET confirmation=NULL WHERE confirmation=?')
                .bind(hash)
                .run()
            }
        }
      }
      if (row.reminders && row.time === time) {
        const token = crypto.randomUUID()
        const claimed = await db
          .prepare(
            `UPDATE mailing SET reminder_stop=?,reminded_on=? WHERE user_id=? AND reminded_on IS NOT ?
          AND EXISTS (SELECT 1 FROM user_settings WHERE user_id=? AND reminders=1 AND time=? AND EXISTS(SELECT 1 FROM json_each(days) WHERE value=?))`,
          )
          .bind(await digest(token), date, user, date, user, time, day)
          .run()
        if (claimed.meta.changes)
          await send(
            'תזכורת ללימוד',
            'אפשר להמשיך מהמקום שבו עצרת\n' +
              env.ACCOUNT_ORIGIN +
              '/learn/\nלהפסקת התזכורות\n' +
              link +
              'stop.' +
              token,
          )
      }
    } catch {
      // Never log email addresses or provider responses. Pending Sender
      // changes remain in D1 for a later scheduled invocation.
    }
  }
}
