import { brand, slogan } from '../src/brand.ts'
import { adminData } from './adminData.ts'
import { adminPage, authenticate, sessionCookie, sessionHash } from './identity.ts'
import type { PersonalEnv } from './personal.ts'

interface AdminEnv extends PersonalEnv {
  ASSETS: Fetcher
}

const idleMs = 30 * 60 * 1000
const titles: Record<number, string> = {
  401: 'כניסה עם Google',
  403: 'אין הרשאה',
  404: 'העמוד לא נמצא',
  405: 'הפעולה אינה זמינה',
  429: 'ניסיונות רבים מדי. נסו שוב בעוד דקה.',
  503: 'השירות אינו זמין כרגע. נסו שוב מאוחר יותר.',
}

function failure(api: boolean, status: number, returnTo?: string) {
  if (api) return Response.json({ error: status }, { status })
  const title = titles[status]
  const signIn = returnTo
    ? `<p>${status === 403 ? 'לחשבון המחובר אין גישה לעמוד הזה.' : 'כדי להמשיך, יש לבחור חשבון Google.'}</p>
      <a href="/auth/google/start?returnTo=${encodeURIComponent(returnTo)}">${status === 403 ? 'בחירת חשבון Google אחר' : 'המשך עם Google'}</a>`
    : ''
  return new Response(
    `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — ${brand}</title>
    <style>body{font:1.1rem system-ui;text-align:center;background:#fcf9f2;color:#162e53}
    main{padding:15vh 1rem}h1{margin-bottom:.65rem}p{margin:0 0 1.5rem}
    a{display:block;width:fit-content;margin:.5rem auto;color:white;background:#18385f;
    border-radius:.75rem;padding:.8rem 1.2rem;text-decoration:none;font-weight:600}
    a+a{color:#18385f;background:transparent;text-decoration:underline}</style></head>
    <body><main><strong>${brand}</strong><br><small>${slogan}</small><h1>${title}</h1>${signIn}<a href="/learn/#personal">חזרה לאזור האישי</a></main></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )
}

async function page(env: AdminEnv, csrf: string) {
  // Cloudflare Assets serves index.html at its canonical directory URL.
  const html = await env.ASSETS.fetch(env.ACCOUNT_ORIGIN + '/admin/')
  if (!html.ok || !html.headers.get('Content-Type')?.includes('text/html')) return failure(false, 503)
  const result = new HTMLRewriter()
    .on('head', {
      element(el) {
        el.prepend(`<meta name="csrf" content="${csrf}">`, { html: true })
      },
    })
    .transform(html)
  result.headers.delete('ETag')
  result.headers.delete('Last-Modified')
  return result
}

async function authorize(request: Request, env: AdminEnv, url: URL, api: boolean) {
  if (url.origin !== env.ACCOUNT_ORIGIN || url.protocol !== 'https:') return failure(api, 403)
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.DB) return failure(api, 503)
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local'
  if (!(await env.API_LIMIT.limit({ key: 'admin:' + ip })).success) return failure(api, 429)

  async function reject(status: 401 | 403, actor?: string) {
    if (!(await env.AUTH_LIMIT.limit({ key: 'admin-denied:' + ip })).success) return failure(api, 429)
    await env.DB.prepare("INSERT INTO admin_audit(at,action,actor_id) VALUES (?,'access_denied',?)")
      .bind(Date.now(), actor ?? null)
      .run()
    if (status === 401 && !api) {
      // A redirect chain from another site would be rejected by OAuth start.
      // Begin a fresh same-origin navigation without weakening its CSRF check.
      if (request.headers.get('Sec-Fetch-Site') === 'cross-site')
        return failure(false, status, url.pathname + url.search)
      const dest = new URL('/auth/google/start', env.ACCOUNT_ORIGIN)
      dest.searchParams.set('returnTo', url.pathname + url.search)
      return new Response(null, { status: 303, headers: { Location: dest.href } })
    }
    // Offer the Google chooser only to a signed-in user who lacks the role.
    // Never carry student identifiers or filters across an account switch.
    return failure(api, status, actor && !api ? '/admin' : undefined)
  }

  // The HTML contains a session-bound proof. A same-origin script in a
  // different app cannot fetch it as a resource, an iframe or a preview.
  const dest = request.headers.get('Sec-Fetch-Dest')
  if (!api && dest !== null && dest !== 'document') return reject(403)
  if (!api && !adminPage(url.pathname)) return failure(api, 404)
  if (request.method !== 'GET' && !(request.method === 'POST' && url.pathname === '/api/admin/students'))
    return failure(api, 405)
  const session = await authenticate(request, env, 'admin')
  if (session instanceof Response) return reject(session.status === 401 ? 401 : 403)
  // authenticate() validates any supplied proof, even on GET. Unlike the
  // study profile, every admin data read also requires one to be present.
  if (api && !request.headers.has('X-CSRF-Token')) return reject(403, session.userId)
  const hash = await sessionHash(request)
  const now = Date.now()
  const access = await env.DB.prepare(
    `SELECT u.role, COALESCE(s.admin_last_at, s.created_at) AS last_at
      FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.id_hash=? AND s.expires_at>?`,
  )
    .bind(hash, now)
    .first<{ role: string; last_at: number }>()
  if (!access) return reject(401)
  if (access.role !== 'admin' && access.role !== 'super_admin') return reject(403, session.userId)
  if (access.last_at <= now - idleMs) return reject(401, session.userId)

  // A background dashboard refresh must not keep an unattended browser alive.
  const poll = api && request.headers.get('X-Admin-Poll') === '1'
  if (!poll)
    await env.DB.prepare(
      'UPDATE sessions SET admin_last_at=max(coalesce(admin_last_at,0),?) WHERE id_hash=?',
    )
      .bind(now, hash)
      .run()
  const response = api ? await adminData(request, env.DB) : await page(env, session.csrf)
  if (response.ok && !poll) response.headers.append('Set-Cookie', sessionCookie(request))
  return response
}

export async function adminAccess(request: Request, env: AdminEnv) {
  const url = new URL(request.url)
  // Only immutable bundles and fonts may bypass the protected page handler.
  if (
    request.method === 'GET' &&
    /^\/admin\/assets\/[\w.-]+\.(?:js|css|woff2|png|svg|webp|ico)$/.test(url.pathname)
  ) {
    const asset = await env.ASSETS.fetch(request)
    if (asset.headers.get('Content-Type')?.includes('text/html'))
      return new Response(null, { status: 404 })
    return asset
  }
  const api = url.pathname.startsWith('/api/')
  const response = await authorize(request, env, url, api).catch(() => failure(api, 503))
  const headers = response.headers
  headers.set('Cache-Control', 'private, no-store')
  headers.set('X-Robots-Tag', 'noindex, nofollow')
  headers.set('Referrer-Policy', 'no-referrer')
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" +
      (api
        ? ''
        : "; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.googleusercontent.com; font-src 'self' data:; connect-src 'self'"),
  )
  return response
}
