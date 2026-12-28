import { base64url, createRemoteJWKSet, jwtVerify } from 'jose'

export interface IdentityEnv {
  DB: D1Database
  GOOGLE_CLIENT_ID: string
  GOOGLE_CLIENT_SECRET: string
  ACCOUNT_ORIGIN: string
  AUTH_LIMIT: RateLimit
  ADMIN_BOOTSTRAP_EMAIL?: string
}

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
const sessionName = '__Host-gemara-session'
const flowName = '__Host-gemara-oauth'
const sessionSeconds = 30 * 86400
const flowSeconds = 600
const random = () => base64url.encode(crypto.getRandomValues(new Uint8Array(32)))
const encoder = new TextEncoder()
const digest = async (value: string) =>
  base64url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))))
const cookie = (name: string, value: string, seconds: number) =>
  `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${seconds}`
const validToken = /^[a-zA-Z0-9_-]{43}$/
function readCookie(request: Request, name: string) {
  const token = request.headers
    .get('Cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((pair) => pair.startsWith(name + '='))
    ?.slice(name.length + 1)
  return token && validToken.test(token) ? token : ''
}
export const clearSession = cookie(sessionName, '', 0)
export const sessionCookie = (request: Request) =>
  cookie(sessionName, readCookie(request, sessionName), sessionSeconds)
export const sessionHash = (request: Request) => digest(readCookie(request, sessionName))

// Only the three real admin pages may be OAuth return destinations.
export const adminPage = (path: string) =>
  /^\/admin(?:\/students(?:\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})?)?\/?$/.test(path)

// The study Worker can roll out before the additive D1 migration. Detect the
// final trigger only during bootstrap or self-deletion, never on study polls.
export async function adminInstalled(db: D1Database) {
  return !!(await db
    .prepare("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='admin_role_changed'")
    .first())
}

const deny = (status: number) => Response.json({ message: 'הגישה לחשבון אינה זמינה.' }, { status })
const redirectUri = (env: IdentityEnv) => env.ACCOUNT_ORIGIN + '/auth/google/callback'

function sameHost(request: Request, env: IdentityEnv) {
  const url = new URL(request.url)
  return url.protocol === 'https:' && url.origin === env.ACCOUNT_ORIGIN
}

// Never redirect to an arbitrary destination, even with a valid OAuth response.
function returnPath(value: string | null, origin: string) {
  if (value && value.length <= 2048 && value.startsWith('/') && URL.canParse(value, origin)) {
    const url = new URL(value, origin)
    if (url.origin === origin && adminPage(url.pathname)) return url.pathname + url.search
    if (url.origin === origin && (url.pathname === '/learn/' || url.pathname.startsWith('/s/')))
      return url.pathname + url.search + url.hash
  }
  return '/learn/'
}

function redirect(location: string, ...cookies: string[]) {
  const headers = new Headers({
    Location: location,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  })
  for (const value of cookies) headers.append('Set-Cookie', value)
  return new Response(null, { status: 303, headers })
}

async function start(request: Request, env: IdentityEnv) {
  if (request.headers.get('Sec-Fetch-Site') === 'cross-site') return deny(403)
  const state = random()
  const nonce = random()
  const verifier = random()
  const secret = random()
  const path = returnPath(new URL(request.url).searchParams.get('returnTo'), env.ACCOUNT_ORIGIN)
  const now = Date.now()
  await env.DB.batch([
    env.DB.prepare('DELETE FROM oauth_flows WHERE expires_at <= ?').bind(now),
    env.DB.prepare(
      'INSERT INTO oauth_flows (proof_hash,nonce,verifier,return_to,expires_at) VALUES (?,?,?,?,?)',
    ).bind(await digest(state + secret), nonce, verifier, path, now + flowSeconds * 1000),
  ])
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(env),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: await digest(verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  return redirect(
    'https://accounts.google.com/o/oauth2/v2/auth?' + params,
    cookie(flowName, secret, flowSeconds),
  )
}

type Flow = { nonce: string; verifier: string; return_to: string }

async function verifyGoogle(code: string, flow: Flow, env: IdentityEnv) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri(env),
      code_verifier: flow.verifier,
      code,
    }),
  })
  if (!response.ok) return
  const result = await response.json<{ id_token?: unknown }>()
  if (typeof result.id_token !== 'string') return
  const { payload } = await jwtVerify(result.id_token, googleKeys, {
    algorithms: ['RS256'],
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: env.GOOGLE_CLIENT_ID,
    requiredClaims: ['sub', 'exp', 'iat'],
    maxTokenAge: flowSeconds,
  })
  if (
    payload.nonce !== flow.nonce ||
    payload.aud !== env.GOOGLE_CLIENT_ID ||
    (payload.azp !== undefined && payload.azp !== env.GOOGLE_CLIENT_ID) ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    payload.sub.length > 255 ||
    payload.email_verified !== true ||
    typeof payload.email !== 'string' ||
    payload.email.length > 320 ||
    !payload.email.includes('@')
  )
    return
  const name =
    typeof payload.name === 'string' ? Array.from(payload.name.trim()).slice(0, 40).join('') : ''
  const avatar =
    typeof payload.picture === 'string' &&
    payload.picture.length <= 2048 &&
    /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i.test(payload.picture)
      ? payload.picture
      : null
  return { sub: payload.sub, email: payload.email, name: name || 'לומד', avatar }
}

async function callback(request: Request, env: IdentityEnv) {
  const params = new URL(request.url).searchParams
  const state = params.get('state')
  const secret = readCookie(request, flowName)
  const failure = env.ACCOUNT_ORIGIN + '/learn/#account=error'
  if (!state || !validToken.test(state) || !secret) return redirect(failure)
  const db = env.DB
  // Only the initiating browser can consume this flow. Concurrent callbacks
  // cannot both exchange a code, even if the first token exchange fails.
  const flow = await db
    .prepare(
      'DELETE FROM oauth_flows WHERE proof_hash = ? AND expires_at > ? RETURNING nonce,verifier,return_to',
    )
    .bind(await digest(state + secret), Date.now())
    .first<Flow>()
  if (!flow) return redirect(failure)
  const clearFlow = cookie(flowName, '', 0)
  const managing = adminPage(new URL(flow.return_to, env.ACCOUNT_ORIGIN).pathname)
  if (params.get('error') === 'access_denied')
    return redirect(env.ACCOUNT_ORIGIN + (managing ? '/learn/' : flow.return_to), clearFlow)
  const code = params.get('code')
  if (!code || params.has('error')) return redirect(failure, clearFlow)
  const profile = await verifyGoogle(code, flow, env).catch(() => null)
  if (!profile) return redirect(failure, clearFlow)

  const token = random()
  const previous = readCookie(request, sessionName)
  const id = crypto.randomUUID()
  const now = Date.now()
  // Only a fresh, verified Google claim can bootstrap, including for an
  // existing student. After that single grant an email match has no effect.
  const bootstrap =
    env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase() === profile.email.toLowerCase() &&
    (await adminInstalled(db))
  // Resolve identity exclusively by Google's subject. Preserve edited names.
  // Only the first registration matches the newly generated user ID.
  const [account] = await db.batch<{ id: string }>([
    db
      .prepare(
        `INSERT INTO users (id,google_sub,email,display_name,avatar_url,created_at,last_login_at)
      VALUES (?,?,?,?,?,?,?) ON CONFLICT(google_sub) DO UPDATE SET
      email = excluded.email, avatar_url = excluded.avatar_url, last_login_at = excluded.last_login_at
      RETURNING id`,
      )
      .bind(id, profile.sub, profile.email, profile.name, profile.avatar, now, now),
    ...(bootstrap
      ? [
          db
            .prepare(
              `UPDATE users SET role='super_admin' WHERE google_sub=?
              AND NOT EXISTS (SELECT 1 FROM users WHERE role='super_admin')
              AND NOT EXISTS (SELECT 1 FROM admin_audit WHERE action='bootstrap')`,
            )
            .bind(profile.sub),
        ]
      : []),
    db
      .prepare('DELETE FROM sessions WHERE expires_at <= ? OR id_hash = ?')
      .bind(now, await digest(previous)),
    db
      .prepare(
        `INSERT INTO sessions (id_hash,user_id,expires_at,created_at,user_agent_hash)
      SELECT ?,id,?,?,? FROM users WHERE google_sub = ?`,
      )
      .bind(
        await digest(token),
        now + sessionSeconds * 1000,
        now,
        await digest(request.headers.get('User-Agent') ?? ''),
        profile.sub,
      ),
    db
      .prepare(
        `INSERT INTO consents (user_id,type,granted,version,at,source)
      SELECT id,'terms',1,'1',?,'google' FROM users WHERE id = ?`,
      )
      .bind(now, id),
    db
      .prepare(
        `INSERT INTO audit_log (user_id,action,at)
      SELECT id,'login',? FROM users WHERE google_sub = ?`,
      )
      .bind(now, profile.sub),
  ])
  const kind = account.results[0].id === id ? 'new' : 'returning'
  return redirect(
    env.ACCOUNT_ORIGIN + (managing ? flow.return_to : '/learn/#account=' + kind),
    clearFlow,
    cookie(sessionName, token, sessionSeconds),
  )
}

// The public home page needs no account data and must not extend a study session.
export async function authStatus(request: Request, env: IdentityEnv, enabled: boolean) {
  if (request.method !== 'GET') return deny(405)
  const origin = request.headers.get('Origin')
  const site = request.headers.get('Sec-Fetch-Site')
  if (
    (origin !== null && origin !== env.ACCOUNT_ORIGIN) ||
    site === 'cross-site' ||
    site === 'same-site'
  )
    return deny(403)
  const token = enabled && readCookie(request, sessionName)
  if (!token) return Response.json({ enabled, authenticated: false })
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local'
  if (!(await env.AUTH_LIMIT.limit({ key: '/auth/status:' + ip })).success) return deny(429)
  const session = await env.DB.prepare('SELECT 1 FROM sessions WHERE id_hash = ? AND expires_at > ?')
    .bind(await digest(token), Date.now())
    .first()
  return Response.json({ enabled, authenticated: !!session })
}

export async function authenticate(
  request: Request,
  env: IdentityEnv,
  scope: 'study' | 'admin' = 'study',
) {
  const origin = request.headers.get('Origin')
  if (!sameHost(request, env) || (origin !== null && origin !== env.ACCOUNT_ORIGIN)) return deny(403)
  const token = readCookie(request, sessionName)
  if (!token) return deny(401)
  // Domain separation prevents a database dump of id_hash from revealing CSRF tokens.
  // A study profile can never be used as the source of an admin API proof.
  const csrf = await digest((scope === 'admin' ? 'admin-csrf:' : 'csrf:') + token)
  if (request.method !== 'GET' && origin !== env.ACCOUNT_ORIGIN) return deny(403)
  // A tab opened before a session switch must not export the new account.
  if (request.method !== 'GET' || request.headers.has('X-CSRF-Token')) {
    const proof = request.headers.get('X-CSRF-Token') ?? ''
    if (
      !validToken.test(proof) ||
      !crypto.subtle.timingSafeEqual(encoder.encode(proof), encoder.encode(csrf))
    )
      return deny(403)
  }
  const now = Date.now()
  const hash = await digest(token)
  const session = await env.DB.prepare(
    'SELECT user_id, expires_at FROM sessions WHERE id_hash = ? AND expires_at > ?',
  )
    .bind(hash, now)
    .first<{ user_id: string; expires_at: number }>()
  if (!session) return deny(401)
  // Polls check revocation immediately. Renew at most hourly to avoid
  // consuming a D1 write and updating the expiry index on every poll.
  const expiry = now + sessionSeconds * 1000
  if (expiry - session.expires_at >= 3600000) {
    const active = await env.DB.prepare(
      'UPDATE sessions SET expires_at = max(expires_at, ?) WHERE id_hash = ? AND expires_at > ? RETURNING user_id',
    )
      .bind(expiry, hash, now)
      .first()
    if (!active) return deny(401)
  }
  return { userId: session.user_id, csrf }
}

export async function auth(request: Request, env: IdentityEnv) {
  if (!sameHost(request, env)) return deny(403)
  const path = new URL(request.url).pathname
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local'
  if (!(await env.AUTH_LIMIT.limit({ key: path + ':' + ip })).success) return deny(429)
  if (path === '/auth/google/start') return request.method === 'GET' ? start(request, env) : deny(405)
  if (path === '/auth/google/callback')
    return request.method === 'GET' ? callback(request, env) : deny(405)
  if (path !== '/auth/logout') return deny(404)
  if (request.method !== 'POST') return deny(405)
  const session = await authenticate(request, env)
  if (session instanceof Response) return session
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(
      await digest(readCookie(request, sessionName)),
    ),
    env.DB.prepare("INSERT INTO audit_log (user_id,action,at) VALUES (?,'logout',?)").bind(
      session.userId,
      Date.now(),
    ),
  ])
  return new Response(null, { status: 204, headers: { 'Set-Cookie': clearSession } })
}
