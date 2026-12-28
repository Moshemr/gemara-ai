import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'

// Local test provider only. The Worker still uses Google's real HTTPS endpoints,
// exchanges a one-use code with PKCE and validates the signature against JWKS.
export async function mockGoogle() {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const key = { ...(await exportJWK(publicKey)), kid: randomUUID(), alg: 'RS256', use: 'sig' }
  const codes = new Map()
  function callback(authorizationUrl, claims = {}) {
    const authorization = new URL(authorizationUrl)
    assert.equal(
      authorization.origin + authorization.pathname,
      'https://accounts.google.com/o/oauth2/v2/auth',
    )
    const params = authorization.searchParams
    assert.equal(params.get('response_type'), 'code')
    assert.equal(params.get('code_challenge_method'), 'S256')
    assert.deepEqual(params.get('scope').split(' ').sort(), ['email', 'openid', 'profile'])
    const destination = new URL(params.get('redirect_uri'))
    destination.searchParams.set('state', params.get('state'))
    if (claims.error) {
      destination.searchParams.set('error', claims.error)
    } else {
      const code = randomUUID()
      codes.set(code, { params, claims })
      destination.searchParams.set('code', code)
    }
    return destination.href
  }
  async function outboundService(request) {
    if (request.url === 'https://www.googleapis.com/oauth2/v3/certs')
      return Response.json({ keys: [key] })
    assert.equal(request.url, 'https://oauth2.googleapis.com/token')
    assert.equal(request.method, 'POST')
    const body = new URLSearchParams(await request.text())
    const code = body.get('code')
    const grant = codes.get(code)
    if (!grant) return Response.json({ error: 'invalid_grant' }, { status: 400 })
    codes.delete(code)
    const {
      params,
      claims: { wrongSignature, ...claims },
    } = grant
    assert.equal(body.get('grant_type'), 'authorization_code')
    assert.ok(body.get('client_secret'))
    assert.equal(body.get('client_id'), params.get('client_id'))
    assert.equal(body.get('redirect_uri'), params.get('redirect_uri'))
    assert.equal(
      createHash('sha256').update(body.get('code_verifier')).digest('base64url'),
      params.get('code_challenge'),
    )
    const iat = Math.floor(Date.now() / 1000)
    const id_token = await new SignJWT({
      iss: 'https://accounts.google.com',
      aud: params.get('client_id'),
      sub: 'student-1',
      email: 'one@example.org',
      email_verified: true,
      name: 'לומד',
      nonce: params.get('nonce'),
      iat,
      exp: iat + 3600,
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: key.kid })
      .sign(wrongSignature ? (await generateKeyPair('RS256')).privateKey : privateKey)
    return Response.json({ id_token })
  }
  return { callback, outboundService }
}

export async function migrate(db, through = Infinity) {
  for (const migration of (await readdir('migrations')).filter((name) => name.endsWith('.sql')).sort()) {
    if (Number.parseInt(migration, 10) > through) continue
    const sql = await readFile('migrations/' + migration, 'utf8')
    for (const statement of sql.split(/;\s*\n(?=(?:--[^\n]*\n|\s)*(?:CREATE|ALTER|$))/gi)) {
      if (statement.trim()) await db.prepare(statement).run()
    }
  }
}
