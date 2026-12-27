// Line illustrations and decorative elements only. Screens are untouched captures.
const paths = {
  left: 'M21 12H3m7-7-7 7 7 7',
  right: 'M3 12h18m-7-7 7 7-7 7',
  down: 'M12 3v18m-7-7 7 7 7-7',
  menu: 'M3 5.5h18M3 12h18M3 18.5h12',
  plus: 'M3 12h18M12 3v18',
  close: 'M5 5l14 14M5 19 19 5',
  book: 'M12 6C10 4 6 3 2 4v15c4-1 8 0 10 2 2-2 6-3 10-2V4c-4-1-8 0-10 2v15M5 8q2 0 4 1m-4 3q2 0 4 1m6-4q2-1 4-1m-4 5q2-1 4-1',
  light: 'M9 18h6m-5 3h4M9 15c0-2-3-2.5-3-7a6 6 0 1 1 12 0c0 4.5-3 5-3 7H9Zm3 0v-5m-2-2 2 2 2-2',
  pages: 'M6 4V2h12l3 3v14h-3M3 5h11l3 3v14H3ZM6 10h5m-5 4h8m-8 4h8',
  layers: 'm2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  pen: 'M2 22 16 8M6 18C6.5 9 11 1 22 2c0 4-1 7-4 9h-4l2 1c-2 4-5 5-10 6Z',
  phone: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2Zm3 17h4M10 4h4',
  print: 'M6 8V2h12v6m0 9h3q1 0 1-1V9q0-1-1-1H3Q2 8 2 9v7q0 1 1 1h3m0-4h12v9H6ZM18 11h1M9 16h6m-6 3h5',
  gift: 'M3 8h18v4H3Zm2 4v9h14v-9M12 8v13m0-13C1 9 5 0 9 3q2 1 3 5c11 1 7-8 3-5q-2 1-3 5Z',
  check: 'm6 12 4 4 8-8M3 7V5l9-3 9 3v6q0 7-9 11-9-4-9-11Z',
  user: 'M14 21H2v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 4 2M8 3a4 4 0 1 0 .01 0Zm9 5 5 5m0-5-5 5',
  group:
    'M15 21H2v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5ZM8.5 3a4 4 0 1 0 .01 0ZM16 3a4 4 0 0 1 0 8m1 3a5 5 0 0 1 5 5v2h-4',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3Zm7-3v17m6-14v17',
  repeat: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-5v6l4 2',
  chat: 'M7 18l-4 4V5q0-2 2-2h14q2 0 2 2v11q0 2-2 2H7Zm2-9a3 3 0 1 1 4 2q-1 0-1 1.5M12 15h.01',
  whatsapp:
    'M3.5 17A9.7 9.7 0 1 1 7 20.4L2 22Zm4-10q-1.6 1.7-.2 4.3 2.2 4.2 6.6 5.6 2.5.7 3.4-1.4l.2-1.1-3-1.4-1.4 1.6q-2.7-1.2-3.8-3.7l1.2-1.4L9.3 6.7Q8 6.5 7.5 7Z',
  scroll:
    'M6 20V5q0-3-2-3T2 5v2h4M4 2h13q2 0 2 3v12m-10 0h13v2q0 3-3 3H8q-2 0-2-2m2 2q2 0 2-2v-3M10 7h5m-5 4h5',
  bookmark: 'M5 4q0-2 2-2h10q2 0 2 2v18l-7-5-7 5Zm4 5 2 2 4-4',
  expand: 'M3 9V3h6M15 3h6v6M3 15v6h6m6 0h6v-6',
  candle: 'M12 2c-4 5-4 7 0 9 4-2 4-4 0-9Zm-3 11h6v8H9Zm-3 9h12',
  arrowUp: 'M5 12l7-7 7 7m-7-7v15',
}
export function icon(name) {
  if (!paths[name]) throw new Error('Missing icon ' + name)
  return (
    '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[name] +
    '"/></svg>'
  )
}
export const logo = `<svg viewBox="0 0 64 56" fill="none" aria-hidden="true" class="mark">
 <g stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
 <path d="M32 49Q22 41 5 44V16l4 1M32 49q10-8 27-5V16l-4 1M1 20v29q18-4 31 4 13-8 31-4V20"/>
 <path d="M32 48Q24 37 10 38V11q13 1 22 13 9-12 22-13v27q-14-1-22 10V24m-17-6q7 1 12 7m-12-1q7 1 12 7m-12-1q7 1 12 7m22-19q-7 1-12 7m12-1q-7 1-12 7m12-1q-7 1-12 7"/>
 <path d="M22 7l2 4M42 7l-2 4"/>
 </g><path d="M32 0Q33 8 39 10Q33 11 32 19Q30 11 25 10Q30 8 32 0" fill="currentColor"/></svg>`
export const flourish = `<svg class="flourish" viewBox="0 0 280 30" fill="none" aria-hidden="true">
<path d="M2 26Q92 -7 253 15Q114 2 2 26" fill="currentColor"/><path d="M19 27Q123 1 277 20" stroke="currentColor" stroke-width="1.4"/></svg>`
export const star =
  '<svg class="star" aria-hidden="true" viewBox="0 0 20 24"><path d="M10 0Q11 11 20 12Q11 13 10 24Q9 13 0 12Q9 11 10 0" fill="currentColor"/></svg>'
// A fine, engraved border inspired by printed bookplates.
export function engraving() {
  const ray = (r) =>
    `<g transform="rotate(${r})"><path d="M0-156C-94-222-12-262 0-287C12-262 94-222 0-156ZM0-221Q-27-244 0-266Q27-244 0-221ZM0-287l4 7-4 7-4-7ZM0-294l2-3-2-3-2 3Z"/></g>`
  return `<svg viewBox="-305 -305 610 610" class="dial" aria-hidden="true" stroke="currentColor" stroke-width=".68" fill="none"><defs><g id="petal">${ray(0)}</g></defs>
 ${[134, 143, 150, 243, 249, 269, 290, 296].map((r) => '<circle r="' + r + '"/>').join('')}
 ${Array.from({ length: 32 }, (_, i) => '<use href="#petal" transform="rotate(' + i * 11.25 + ')"/>').join('')}
 <circle r="256" stroke-dasharray="1 9" stroke-width="3"/></svg>`
}
export function stars() {
  let seed = 1723
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return `<svg class="stardust" viewBox="0 0 680 610" fill="currentColor" aria-hidden="true">${Array.from({ length: 100 }, () => `<circle cx="${Math.floor(random() * 680)}" cy="${Math.floor(random() * 610)}" r="${(0.5 + random() * 1).toFixed(1)}" opacity="${(0.25 + random() * 0.6).toFixed(1)}"/>`).join('')}
 ${[
   [120, 135],
   [508, 81],
   [562, 343],
   [90, 431],
   [480, 490],
   [190, 34],
   [56, 242],
   [618, 219],
   [150, 524],
 ]
   .map(
     ([x, y], i) =>
       `<path transform="translate(${x} ${y}) scale(${i % 3 === 0 ? 1.15 : 0.68})" d="M0-15Q1-2 10 0Q1 2 0 15Q-1 2-10 0Q-1-2 0-15Z"/>`,
   )
   .join('')}</svg>`
}
