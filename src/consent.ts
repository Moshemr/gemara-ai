// Bump only for a material change to what visitors are being asked to allow.
// Editorial changes to legalUpdated must not expire an existing decision.
export const consentVersion = 1
export const consentKey = 'gemara.cookieConsent'
export const noticeKey = 'gemara.cookieNotice'
export type Choices = { analytics: boolean; marketing: boolean }
export type Decision = Choices & { version: number; decidedAt: string }

export function parseDecision(raw: string | null): Decision | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw)
    if (
      value?.version === consentVersion &&
      typeof value.decidedAt === 'string' &&
      new Date(value.decidedAt).toISOString() === value.decidedAt &&
      typeof value.analytics === 'boolean' &&
      typeof value.marketing === 'boolean'
    )
      return value
  } catch {
    // Malformed, unsupported or inaccessible preferences never grant permission.
  }
  return null
}

// Optional integrations must register before starting. Their stop function takes
// down listeners/clients and their cleanup removes only that service's own data.
// Cleanup also runs on a cold start with a revoked or obsolete decision.
export function optionalService(category: keyof Choices, start: () => () => void, clear?: () => void) {
  let stop: (() => void) | undefined
  return (decision: Choices | null) => {
    if (decision?.[category] === true) {
      stop ??= start()
    } else {
      stop?.()
      stop = undefined
      clear?.()
    }
  }
}
