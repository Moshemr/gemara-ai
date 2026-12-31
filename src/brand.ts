export const brandParts = ['גמרא', 'בקצב שלך'] as const
export const brand = brandParts.join(' ')
export const shortName = brandParts[0]
export const brandEnglish = 'Gemara at Your Pace'
export const slogan = 'גמרא בהירה, צעד אחר צעד, מכל מקום'
export const domain = 'ai-gemara.org'
export const dedication = 'לעילוי נשמת יפה בת דבורה ז״ל ורחמים בן ממה ז״ל'

export const studyDescription = `${brand} — ${slogan}. לימוד מסכת מגילה, דפים ד׳–כ״ה, עם ביאור בעברית, רש״י, תוספות, המחשות, סיכומים ודפי לימוד להדפסה לשבת.`

export function studyMetadata(page: string) {
  return {
    title: `מסכת מגילה דף ${page} — ${brand}`,
    description: `סוגיות דף ${page} במסכת מגילה עם ביאור צעד אחר צעד, מושגי יסוד וחזרה.`,
  }
}

export const support = 'support@' + domain
export const shareIntro = `לומד גמרא צעד אחר צעד ב״${brand}״ — ${slogan}`
