const day = 86400000
// Use the same index for Shabbat and the browser's Hebrew calendar.
const hebrew = new Intl.DateTimeFormat('en-US-u-ca-hebrew', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
})
export function restDay(index: number) {
  const date = new Date(index * day)
  if (date.getUTCDay() === 6) return true
  const parts = hebrew.formatToParts(date)
  const month = parts.find((p) => p.type === 'month')?.value
  const n = Number(parts.find((p) => p.type === 'day')?.value)
  // Hebcal's CHAG dates include Israel and the extra days observed abroad.
  if (month === 'Tishri' || month === 'Tishrei') return [1, 2, 10, 15, 16, 22, 23].includes(n)
  if (month === 'Nisan') return [15, 16, 21, 22].includes(n)
  return month === 'Sivan' && (n === 6 || n === 7)
}
