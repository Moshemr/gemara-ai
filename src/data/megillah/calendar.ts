export type Opinion = { name: string; group: string; days: [number, number, number]; rule: string }
export const places = ['כפרים', 'עיירות', 'מוקפים']
export const friday: Opinion[] = [
  {
    group: 'ברייתא א׳',
    name: 'תנא קמא',
    days: [13, 13, 14],
    rule: 'העיירות קודמות למוקפים, גם אם עליהן להקדים לחמישי.',
  },
  {
    group: 'ברייתא א׳',
    name: 'רבי',
    days: [13, 14, 14],
    rule: 'העיירות נשארות בי״ד. המוקפים מצטרפים אליהן.',
  },
  {
    group: 'ברייתא ב׳',
    name: 'תנא קמא',
    days: [13, 14, 13],
    rule: 'העיירות בי״ד ולמוקפים דרוש יום נפרד, לכן הם מקדימים לחמישי.',
  },
  {
    group: 'ברייתא ב׳',
    name: 'רבי יוסי',
    days: [13, 14, 14],
    rule: 'המוקפים אינם קודמים לעיירות. אפשר לקרוא יחד בשישי.',
  },
]
export const sabbath: Opinion[] = [
  {
    group: 'י״ד בשבת',
    name: 'תנא קמא',
    days: [12, 13, 15],
    rule: 'בני העיירות מקדימים ביום אחד. המוקפים קוראים בט״ו כרגיל.',
  },
  {
    group: 'י״ד בשבת',
    name: 'רבי',
    days: [12, 12, 15],
    rule: 'כיוון שהעיירות כבר נדחו, הן עוברות לחמישי עם הכפרים.',
  },
]
export const dates: Record<number, string> = { 11: 'י״א', 12: 'י״ב', 13: 'י״ג', 14: 'י״ד', 15: 'ט״ו' }
export const schedule = (sat: boolean, n: number) =>
  ['חמישי', 'שישי', 'שבת', 'ראשון'][n - (sat ? 12 : 13)]
export const defaultOpinion = (sat: boolean, index: number) =>
  sat ? (index === 0 ? 0 : 1) : [1, 0, 0, 0, 1, 1, 2, 2, 2, 3, 3][index]
