import { brandHtml } from './brand-html.mjs'
import { build } from 'esbuild'
import { build as viteBuild } from 'vite'
import { resolve } from 'node:path'
import {
  cleanBuildOutputDir,
  getWorkerBundleDir,
  writeAssets,
  writeRootConfig,
  writeWorkerConfig,
} from '@cloudflare/build-output-utils'
import config from '../cloudflare.config.ts'
import { buildPwa } from './pwa.mjs'

// Package the Worker and the existing Vite, sharing and print output in one release.
const root = process.cwd()
const mainModule = 'index.mjs'
await buildPwa()
// Keep the admin entry and its assets out of the study and standalone offline shells.
await viteBuild({
  configFile: false,
  plugins: [brandHtml],
  root: resolve('src/admin'),
  publicDir: false,
  base: '/admin/',
  build: { outDir: resolve('dist/admin'), emptyOutDir: true },
})
await cleanBuildOutputDir(root)
await build({
  entryPoints: [config.worker.entrypoint],
  outfile: resolve(getWorkerBundleDir(root), mainModule),
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  format: 'esm',
  external: ['cloudflare:*'],
})
await writeRootConfig({ root, buildContext: { isPreview: false } })
await writeWorkerConfig({
  root,
  config: config.worker,
  manifest: { type: 'complete', mainModule, modules: { [mainModule]: { type: 'esm' } } },
})
await writeAssets({
  root,
  sourceDirectory: resolve('dist'),
  filter: (path) =>
    !path.startsWith('learn/.vite/') && !['megillah.html', 'learn/.assetsignore'].includes(path),
})
