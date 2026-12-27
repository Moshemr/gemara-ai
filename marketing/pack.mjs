import { fileURLToPath } from 'node:url'
import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import {
  cleanBuildOutputDir,
  getWorkerBundleDir,
  writeAssets,
  writeRootConfig,
  writeWorkerConfig,
} from '@cloudflare/build-output-utils'
import config from './cloudflare.config.ts'

const root = fileURLToPath(new URL('.', import.meta.url))
const mainModule = 'worker.mjs'
const dir = getWorkerBundleDir(root)
await cleanBuildOutputDir(root)
await mkdir(dir, { recursive: true })
await copyFile(join(root, config.worker.entrypoint), join(dir, mainModule))
await writeRootConfig({ root, buildContext: { isPreview: false } })
await writeWorkerConfig({
  root,
  config: config.worker,
  manifest: { type: 'complete', mainModule, modules: { [mainModule]: { type: 'esm' } } },
})
await writeAssets({ root, sourceDirectory: join(root, 'dist') })
