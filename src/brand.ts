import { outline } from './data/megillah/catalog.ts'
import { dafNumber } from './data/megillah/folio.ts'

export const brandParts = ['גמרא', 'בקצב שלך'] as const
export const brand = brandParts.join(' ')
export const shortName = brandParts[0]
export const brandEnglish = 'Gemara at Your Pace'
export const slogan = 'גמרא בהירה, צעד אחר צעד, מכל מקום'
export const domain = 'ai-gemara.org'
export const dedication = 'לעילוי נשמת יפה בת דבורה ז״ל ורחמים בן ממה ז״ל'

const first = dafNumber(Number.parseInt(outline[0][1][0]))
const last = dafNumber(Number.parseInt(outline.at(-1)![1].at(-1)!))
export const studyRange = first === last ? first : first + '–' + last
export const studyDescription = `${brand} — ${slogan}. לימוד מסכת מגילה, דפים ${studyRange}, עם ביאור בעברית, רש״י, תוספות, המחשות, סיכומים ודפי לימוד להדפסה לשבת.`

export function studyMetadata(page: string) {
  return {
    title: `מסכת מגילה דף ${page} — ${brand}`,
    description: `סוגיות דף ${page} במסכת מגילה עם ביאור צעד אחר צעד, מושגי יסוד וחזרה.`,
  }
}

export const support = 'support@' + domain
export const shareIntro = `לומד גמרא צעד אחר צעד ב״${brand}״ — ${slogan}`
