import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

// Expose the same generated install metadata in dev without activating an
// offline cache that would interfere with live reloading.
export default defineConfig({
  build: { manifest: true },
  plugins: [
    {
      name: 'preload-hebrew-type',
      apply: 'build',
      transformIndexHtml(_html, { bundle }) {
        // Derive fingerprinted URLs from this build, before first layout.
        const fonts = Object.keys(bundle).filter((path) =>
          /-(hebrew-wght-normal|numerals)-.*\.woff2$/.test(path),
        )
        if (fonts.length !== 4) throw new Error('Expected two Hebrew and two numeral fonts')
        return fonts.map((path) => ({
          tag: 'link',
          attrs: {
            rel: 'preload',
            as: 'font',
            type: 'font/woff2',
            crossorigin: 'anonymous',
            href: '/' + path,
            ...(path.includes('-numerals-') ? { media: '(max-width: 790px)' } : {}),
          },
          injectTo: 'head-prepend',
        }))
      },
    },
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
