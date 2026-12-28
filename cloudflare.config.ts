import { bindings, defineConfig, exports, triggers } from 'cf/config'

const staging = process.env.GEMARA_STAGE === 'staging'
const name = staging ? 'gemara-ai-staging' : 'gemara-ai'
// Email Sending must be enabled for the domain before binding it.
const mail = process.env.GEMARA_MAIL === 'enabled'
export default defineConfig({
  worker: {
    name,
    compatibilityDate: '2026-12-23',
    workersDev: true,
    entrypoint: 'worker/index.ts',
    // Keep the study routes in front of the marketing custom domain. Cloudflare
    // manages the zone routes separately from this prebuilt Worker bundle.
    assets: {
      runWorkerFirst: [
        '/api/*',
        '/admin',
        '/admin/*',
        '/auth/*',
        '/learn/account.json',
        '/s/*',
        '/pdf/*',
        '/learn',
        '/learn/',
        '/learn/open/',
        '/learn/sw.js',
      ],
    },
    exports: { HavrutaRoom: exports.durableObject({ storage: 'sqlite' }) },
    triggers: [
      triggers.scheduled({ schedule: '10 2 * * *' }),
      ...(mail ? [triggers.scheduled({ schedule: '* * * * *' })] : []),
    ],
    env: {
      ACCOUNT_ORIGIN: bindings.text(
        staging ? 'https://gemara-ai-staging.moshikorr.workers.dev' : 'https://ai-gemara.org',
      ),
      DB: bindings.d1({
        name,
        id: staging ? '9adfec61-2fa6-4543-9c76-8d5b62239069' : '04e72b68-fb42-44fc-a0ba-c1f55ed58ad8',
      }),
      AUTH_LIMIT: bindings.rateLimit({ namespace: '175239', simple: { limit: 20, period: 60 } }),
      API_LIMIT: bindings.rateLimit({ namespace: '175240', simple: { limit: 360, period: 60 } }),
      ...(mail
        ? { EMAIL: bindings.sendEmail({ allowedSenderAddresses: ['support@ai-gemara.org'] }) }
        : {}),
      ASSETS: bindings.assets(),
      ROOMS: bindings.durableObject({ worker: name, exportName: 'HavrutaRoom' }),
      ROOM_CREATES: bindings.rateLimit({ namespace: '175238', simple: { limit: 8, period: 60 } }),
    },
  },
})
