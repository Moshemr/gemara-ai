// Cloudflare routes /learn/, /s/, /pdf/ and /api/ to the study Worker on the same domain.
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.hostname === 'www.ai-gemara.org' || url.protocol !== 'https:') {
      if (url.hostname === 'www.ai-gemara.org') url.hostname = 'ai-gemara.org'
      url.protocol = 'https:'
      return Response.redirect(url, 301)
    }
    const asset = await env.ASSETS.fetch(request)
    const response = new Response(asset.body, asset)
    response.headers.set('X-Content-Type-Options', 'nosniff')
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
    response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    response.headers.set(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' https://negishot.co.il; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net https://media.getmood.io; connect-src 'self' https://negishot.co.il; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'",
    )
    response.headers.set(
      'Cache-Control',
      url.pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=0, must-revalidate',
    )
    return response
  },
}
