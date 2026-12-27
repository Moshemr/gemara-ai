import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

// Expose the same generated install metadata in dev without activating an
// offline cache that would interfere with live reloading.
export default defineConfig({
  plugins: [
    {
      name: 'install-metadata',
      apply: 'serve',
      async configureServer(server) {
        const { appIdentity } = await import('./scripts/pwa.mjs')
        const files = await appIdentity(readFileSync('public/book.svg', 'utf8'))
        server.middlewares.use((req, res, next) => {
          const file = files.get(req.url)
          if (!file) return next()
          res.setHeader(
            'Content-Type',
            typeof file === 'string' ? 'application/manifest+json' : 'image/png',
          )
          res.end(file)
        })
      },
    },
  ],
})
