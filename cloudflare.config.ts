import { bindings, defineConfig, exports } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'gemara-ai',
    compatibilityDate: '2026-12-23',
    workersDev: true,
    entrypoint: 'worker/index.ts',
    assets: { runWorkerFirst: ['/api/*'] },
    exports: { HavrutaRoom: exports.durableObject({ storage: 'sqlite' }) },
    env: {
      ASSETS: bindings.assets(),
      ROOMS: bindings.durableObject({ worker: 'gemara-ai', exportName: 'HavrutaRoom' }),
      ROOM_CREATES: bindings.rateLimit({ namespace: '175238', simple: { limit: 8, period: 60 } }),
    },
  },
})
