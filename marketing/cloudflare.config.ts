import { bindings, defineConfig } from 'cf/config'

// This static site has its own Worker. Its custom domains are managed in Cloudflare.
export default defineConfig({
  worker: {
    name: 'ai-gemara',
    compatibilityDate: '2026-12-23',
    entrypoint: 'worker.js',
    assets: { runWorkerFirst: true },
    env: { ASSETS: bindings.assets() },
  },
})
