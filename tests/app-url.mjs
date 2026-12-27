// The browser checks use the study site, even when APP_URL is just the preview origin.
export const appURL = new URL('/learn/', process.env.APP_URL ?? 'http://localhost:4173').href
