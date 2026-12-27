import { defineConfig } from 'vite'
import { origin, studyPath } from './src/urls.ts'

// Expose the same generated install metadata in dev without activating an
// offline cache that would interfere with live reloading.
export default defineConfig({
  base: studyPath,
  build: { manifest: true, outDir: 'dist/learn' },
  plugins: [
    {
      name: 'study-metadata',
      transformIndexHtml() {
        return [{ tag: 'link', attrs: { rel: 'canonical', href: origin + studyPath } }]
      },
    },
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
            href: studyPath + path,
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
        const files = await appIdentity()
        server.middlewares.use((req, res, next) => {
          const path = req.url.split('?')[0]
          const file = files.get(path)
          if (!file) return next()
          const mime = path.endsWith('.ico') ? 'image/x-icon' : 'image/png'
          res.setHeader('Content-Type', typeof file === 'string' ? 'application/manifest+json' : mime)
          res.end(file)
        })
      },
    },
  ],
})
