import { account } from './account.ts'
import {
  adminInstalled,
  auth,
  authenticate,
  authStatus,
  clearSession,
  sessionCookie,
  type IdentityEnv,
} from './identity.ts'
import { mailAction, mailEnabled, processMail, removeSubscriber, type MailEnv } from './mail.ts'
import { learning } from './learning.ts'

export interface PersonalEnv extends IdentityEnv, MailEnv {
  API_LIMIT: RateLimit
  LEARNING_ANALYTICS?: string
}
const probe = '/learn/account.json'
const unavailable = () => Response.json({ message: 'הגישה לחשבון אינה זמינה כרגע.' }, { status: 503 })

async function handle(request: Request, env: PersonalEnv, ctx: ExecutionContext) {
  const url = new URL(request.url)
  const path = url.pathname
  const bootstrap = path === probe && request.method === 'GET'
  const learningEnabled = env.LEARNING_ANALYTICS === 'enabled'
  const enabled = !!(
    env.GOOGLE_CLIENT_ID &&
    env.GOOGLE_CLIENT_SECRET &&
    env.DB &&
    url.origin === env.ACCOUNT_ORIGIN
  )
  if (path === '/auth/status') return authStatus(request, env, enabled)
  if (!enabled) return bootstrap ? Response.json({ enabled: false }) : unavailable()
  if (path.startsWith('/auth/')) return auth(request, env)
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local'
  if (!(await env.API_LIMIT.limit({ key: ip })).success) return new Response(null, { status: 429 })
  if (path === '/api/mail') return mailAction(request, env)
  if (path === '/api/learning-events' || path === '/api/guest-activity') return learning(request, env)
  const session = await authenticate(request, env)
  if (session instanceof Response)
    return bootstrap && session.status === 401
      ? Response.json({ enabled: true, learningEnabled })
      : session
  const { userId, csrf } = session
  const available = mailEnabled(env)
  const settings = path === '/api/settings' && request.method === 'PUT'
  const deleting = path === '/api/account' && request.method === 'DELETE'
  if (deleting) {
    // Avoid unsubscribing a protected account. The SQL trigger also guards the
    // actual DELETE against a simultaneous demotion or a second self-delete.
    if (
      (await adminInstalled(env.DB)) &&
      (await env.DB.prepare(
        `SELECT 1 FROM users WHERE id=?1 AND role='super_admin'
          AND NOT EXISTS(SELECT 1 FROM users WHERE role='super_admin' AND id<>?1)`,
      )
        .bind(userId)
        .first())
    )
      return Response.json({ error: 409 }, { status: 409 })
    await removeSubscriber(env, userId)
  }
  const req = bootstrap ? new Request(env.ACCOUNT_ORIGIN + '/api/me') : request
  const data = await account(req, env.DB, userId, csrf, available)
  if (!data.ok) return data
  if (settings && available) ctx.waitUntil(processMail(env, Date.now(), userId))
  const result = bootstrap
    ? Response.json({
        enabled: true,
        profile: await data.json(),
        mailAvailable: available,
        learningEnabled,
      })
    : data
  result.headers.append('Set-Cookie', deleting ? clearSession : sessionCookie(request))
  return result
}

export async function personal(request: Request, env: PersonalEnv, ctx: ExecutionContext) {
  const response = await handle(request, env, ctx).catch(unavailable)
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  )
  return response
}
