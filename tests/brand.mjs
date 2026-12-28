// Run after both production builds. The standalone files contain embedded JS,
// and the worker also serves HTML (for example, access-denied responses).
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getWorkerBundleDir } from '@cloudflare/build-output-utils'
import { brand, dedication, domain, slogan } from '../src/brand.ts'

const read = (path) => readFileSync(path, 'utf8')
const retired =
  /גמרא\s*ברורה|הגמרא\s*הדיגיטלית|אור\s*הסוגי[אה]|Gemara[\s-]*B[e]?rur[aá]h?|The[\s-]*Digital[\s-]*Gemara|Or[\s-]*Ha[\s-]*Sug[iy]+a|גמרא בהירה, צעד אחר צעד(?!, מכל מקום)/iu

const paths = [join(getWorkerBundleDir(process.cwd()), 'index.mjs')]
for (const root of ['dist', 'marketing/dist', 'marketing/dist-offline']) {
  for (const file of readdirSync(root, { recursive: true })) {
    if (/\.(html|js|css|svg|json|webmanifest|xml|txt)$/.test(file)) paths.push(join(root, file))
  }
}
for (const path of paths) {
  const source = read(path).replace(/\\u([\da-f]{4})/gi, (_, code) =>
    String.fromCharCode(parseInt(code, 16)),
  )
  const found = source.match(retired)
  assert.ok(!found, path + ': outdated wording ' + found?.[0])
  if (!path.endsWith('.html')) continue
  assert.ok(!source.includes('{{brand}}') && !source.includes('<!--BRAND-->'), path)
  const titles = [...source.matchAll(/<title>([^<]*)<\/title>/g)]
  assert.equal(titles.length, 1, path)
  assert.equal(titles[0][1].split(brand).length, 2, path)
  if (path === 'dist/megillah.html' || path === 'marketing/dist-offline/gemara.html') {
    for (const text of [brand, slogan, dedication, domain])
      assert.ok(source.includes(text), path + ': ' + text)
  }
}
console.log('Verified branding in ' + paths.length + ' production and standalone files')
