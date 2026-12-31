// Each pass publishes the same complete marketing build. The first pass, when
// needed, keeps the last known public sitemap until new routes are reachable.
import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { runCheck, readLive } from './seo.mjs'

const path = 'marketing/dist/sitemap.xml'

export async function release(candidate, check, publish, current) {
  const previous = await check('before')
  if (candidate !== previous) {
    if ((await current()) !== previous) throw Error('Public sitemap changed during preflight')
    await publish(previous)
    if ((await check('staged')) !== previous) throw Error('Unexpected public sitemap after staging')
  }
  if ((await current()) !== previous) throw Error('Public sitemap changed before final publication')
  await publish(candidate)
  await check('verify')
}

// Keep the candidate on disk for the next scan, even if a staging deploy fails.
export async function withSitemap(file, xml, deploy) {
  const candidate = await readFile(file, 'utf8')
  if (candidate === xml) return deploy()
  try {
    await writeFile(file, xml)
    await deploy()
  } finally {
    await writeFile(file, candidate)
  }
}

if (import.meta.main) {
  await release(
    await readFile(path, 'utf8'),
    runCheck,
    (xml) =>
      withSitemap(path, xml, () => {
        execFileSync(process.execPath, ['marketing/pack.mjs'], { stdio: 'inherit' })
        execFileSync('cf', ['deploy', '--prebuilt'], { cwd: 'marketing', stdio: 'inherit' })
      }),
    async () => (await readLive('/sitemap.xml')).text,
  )
}
