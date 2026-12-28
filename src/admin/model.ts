export const metrics = {
  registered: 'נרשמו',
  active: 'תלמידים פעילים',
  recent: 'פעילים ב־15 הדקות האחרונות',
  started: 'התחילו ללמוד',
  sugya: 'סיימו סוגיה',
  daf: 'סיימו דף',
  tractate: 'סיימו מסכת',
  nowSugya: 'סיימו סוגיה עד היום',
  nowDaf: 'סיימו דף עד היום',
  nowTractate: 'סיימו את כל הדפים הזמינים',
  returned: 'חזרו ללמוד',
  dormant: 'רדומים',
  unclear: '״לא הבנתי״ פתוחים',
  cohortStarted: 'פתחו שלב ראשון',
  cohortSugya: 'השלימו סוגיה ראשונה',
  cohortDaf: 'השלימו דף ראשון',
  cohortTractate: 'השלימו מסכת',
}
export type Metric = keyof typeof metrics
export type Counts = Record<Metric, number> & { flags: number }
export type Dashboard = {
  since: number | null
  from: string
  to: string
  asOf: number
  total: Counts
  previous: Counts
  trend: { day: string; registered: number; active: number; guests: number }[]
  guestTotal: number
  previousGuests: number
}
export type Student = {
  id: string
  name: string
  email: string
  avatar: string | null
  role: string
  registered: number
  last: number | null
  current: string | null
  done: number
  topics: number
  pages: number
  flags: number
  status: 'active' | 'dormant' | 'unknown'
  started: number | null
}
export type StudentList = { items: Student[]; count: number; flags: number; page: number; asOf: number }
export type Profile = {
  student: Student
  progress: { field: string; item_key: string }[]
  days: number
  streak: number
  events: { at: number; kind: string; item_key: string }[]
}
const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
export const localDate = (time: number) => formatter.format(time)
export const shift = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
