import { brand } from './brand.ts'

export const support = 'support@ai-gemara.org'
export const manager = 'משה'
export const legalUpdated = '2026-12-28'
export const legalDate = new Intl.DateTimeFormat('he-IL', {
  dateStyle: 'long',
  timeZone: 'Asia/Jerusalem',
}).format(new Date(legalUpdated))
export const legalPages = {
  privacy: 'מדיניות פרטיות',
  cookies: 'עוגיות ואחסון מקומי',
  accessibility: 'הצהרת נגישות',
  terms: 'תנאי שימוש',
  sources: 'מקורות וזכויות יוצרים',
}
export const sharingPermission =
  'לזיכוי הרבים, מותר להעתיק ולהפיץ את התוכן המקורי לשימוש לא מסחרי, עם קרדיט ל' +
  brand +
  ' וקישור לאתר. טקסטי המקורות כפופים לרישיונותיהם.'
