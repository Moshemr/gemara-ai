import { Miniflare } from 'miniflare'
import {
  getWorkerBundleDir,
  getWorkerConfigPath,
  getWorkerAssetsDir,
} from '@cloudflare/build-output-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Exercise the same Worker, SQLite binding and assets as the actual deployment.
export function preview(port = 0) {
  const root = process.cwd()
  const config = JSON.parse(readFileSync(getWorkerConfigPath(root), 'utf8'))
  config.manifest.modulesRoot = getWorkerBundleDir(root)
  delete config.manifest.type
  for (const [name, mod] of Object.entries(config.manifest.modules)) {
    mod.contents = readFileSync(resolve(config.manifest.modulesRoot, name), 'utf8')
  }
  config.assets.hasUserWorker = true
  config.assets.directory = getWorkerAssetsDir(root)
  return new Miniflare({
    host: '127.0.0.1',
    port,
    cf: false,
    enableDevRegistry: false,
    logRequests: false,
    workers: [{ config, dev: { rootPath: root } }],
  })
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mf = preview(Number(process.env.PORT || 4185))
  console.log('Havruta preview', new URL('/learn/', await mf.ready).href)
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => mf.dispose())
}
