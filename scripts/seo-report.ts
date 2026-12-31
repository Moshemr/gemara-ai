// Node 24. Reads weekly aggregates only. No network calls or user-level records.
import { readFileSync } from 'node:fs'
import { shift } from '../src/admin/model.ts'

const searches = [
  ['google', 'Google'],
  ['purim', 'Google · פורים'],
  ['guides', 'Google · מדריכים'],
  ['bing', 'Bing'],
]
const learning = {
  guest_sessions: 'מפגשי אורחים',
  cohort_starts: 'נרשמים שפתחו שלב בשבוע ההרשמה',
  step_completions: 'אירועי השלמת שלב בחשבונות',
  ai_visits: 'ביקורים מזוהים מעוזרי AI',
}
const columns = [
  'week',
  ...searches.flatMap(([name]) => [name + '_clicks', name + '_impressions']),
  'indexed',
  'coverage',
  ...Object.keys(learning),
]
type Week = Record<string, number | undefined>
type Value = number | undefined

// The template uses plain dates, integers and a fixed coverage flag only.
function readWeeks(csv: string) {
  const [header, ...rows] = csv.trim().split(/\r?\n/)
  if (header !== columns.join(',')) throw new Error('כותרת הקובץ שונה מתבנית weekly.csv')
  const weeks = new Map<string, Week>()
  let weekday
  for (const row of rows) {
    const cells = row.split(',').map((s) => s.trim())
    const day = cells[0]
    if (
      cells.length !== columns.length ||
      !/^20\d\d-\d\d-\d\d$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      shift(day, 0) !== day
    )
      throw new Error('נדרשים תאריך תחילת שבוע תקין וכל עמודות התבנית')
    weekday ??= new Date(day).getUTCDay()
    if (weeks.has(day) || new Date(day).getUTCDay() !== weekday)
      throw new Error('שבוע כפול או יום התחלה שונה ב־' + day)
    const coverage = cells[columns.indexOf('coverage')]
    if (!['', 'full', 'partial', 'off'].includes(coverage)) throw new Error('כיסוי לא מוכר ב־' + day)
    const values: Week = {}
    for (const [i, key] of columns.entries()) {
      if (!i || key === 'coverage' || !cells[i]) continue
      if (!/^\d+$/.test(cells[i]) || !Number.isSafeInteger(Number(cells[i])))
        throw new Error('נדרש מספר שלם שאינו שלילי ב־' + key + ' בתאריך ' + day)
      if (coverage === 'full' || !Object.hasOwn(learning, key)) values[key] = Number(cells[i])
    }
    weeks.set(day, values)
  }
  if (!weeks.size) throw new Error('אין נתונים. יש להוסיף שורה לכל שבוע שהסתיים')
  return weeks
}

function period(weeks: Map<string, Week>, last: string) {
  const rows = [-21, -14, -7, 0].map((days) => weeks.get(shift(last, days)))
  function sum(key: string): Value {
    let total = 0
    for (const row of rows) {
      const n = row?.[key]
      if (n === undefined) return
      total += n
    }
    return total
  }
  const results: Week = {}
  for (const [key, label] of searches) {
    const clicks = sum(key + '_clicks')
    const impressions = sum(key + '_impressions')
    results[label + ' · חשיפות'] = impressions
    results[label + ' · קליקים'] = clicks
    results[label + ' · CTR'] =
      impressions && clicks !== undefined ? (clicks / impressions) * 100 : undefined
  }
  results['כתובות מאונדקסות בסוף התקופה'] = weeks.get(last)?.indexed
  for (const [key, label] of Object.entries(learning)) results[label] = sum(key)
  return results
}

const signed = (n: number, suffix = '') => (n > 0 ? '+' : '') + (suffix ? n.toFixed(2) : n) + suffix

export function report(csv: string) {
  const weeks = readWeeks(csv)
  const last = [...weeks.keys()].sort().at(-1)!
  const current = period(weeks, last)
  const previous = period(weeks, shift(last, -28))
  const lines = [
    '# גמרא בקצב שלך · השוואת 28 ימים',
    '',
    'תקופה קודמת ' + shift(last, -49) + ' עד ' + shift(last, -22),
    'תקופה נוכחית ' + shift(last, -21) + ' עד ' + shift(last, 6),
    '',
    '| מדד | קודמת | נוכחית | שינוי |',
    '|---|---:|---:|---:|',
  ]
  for (const [label, now] of Object.entries(current)) {
    const prev = previous[label]
    const rate = label.endsWith('CTR')
    const display = (v: Value) => (v === undefined ? '—' : rate ? v.toFixed(2) + '%' : String(v))
    let delta = '—'
    if (now !== undefined && prev !== undefined) {
      delta = rate
        ? signed(now - prev, ' נקודות אחוז')
        : signed(now - prev) + (prev ? ' (' + signed((100 * (now - prev)) / prev, '%') + ')' : '')
    }
    lines.push('| ' + [label, display(prev), display(now), delta].join(' | ') + ' |')
  }
  lines.push('', 'מקף מציין נתון חסר, כיסוי חלקי או מכנה אפס. פורים והמדריכים כלולים בנתוני Google.')
  return lines.join('\n')
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 3) throw new Error('node scripts/seo-report.ts weekly.csv')
    console.log(report(readFileSync(process.argv[2], 'utf8')))
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
