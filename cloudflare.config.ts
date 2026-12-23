import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'gemara-ai',
    compatibilityDate: '2026-12-23',
    workersDev: true,
  },
})
