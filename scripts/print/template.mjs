import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as icons from 'lucide-react'
import { brand, dedication } from '../../src/brand.ts'
import { plain, pageName } from '../../src/data/megillah/lessons.ts'
import { guideFor, turnKinds } from '../../src/data/megillah/dialogue.ts'
import { topicFor } from '../../src/data/megillah/concepts.ts'
import { illustrations } from '../../src/data/megillah/art.ts'
import { concepts, introductions } from './context.mjs'
import { diagram } from './diagrams.mjs'

function asset(file) {
  return readFileSync(new URL(file, import.meta.url), 'utf8')
}
const village = asset('village.svg')
const scenes = Object.fromEntries(
  [...new Set(Object.values(illustrations))].map((scene) => {
    const svg = asset('../../public/art/' + scene + '.svg')
    return [
      scene,
      '<img class="landscape scene" alt="" src="data:image/svg+xml;base64,' +
        Buffer.from(svg).toString('base64') +
        '">',
    ]
  }),
)
const logo = asset('../../public/book.svg').replace('#e7bc71', '#976a2c')
function font(name, family, script = 'hebrew') {
  const path =
    'node_modules/@fontsource-variable/' +
    family +
    '/files/' +
    family +
    '-' +
    script +
    '-wght-normal.woff2'
  const src = readFileSync(path).toString('base64')
  return (
    '@font-face{font-family:' +
    name +
    ';src:url(data:font/woff2;base64,' +
    src +
    ');font-weight:100 900;}'
  )
}
export const styles =
  font('h', 'heebo', 'latin') +
  font('h', 'heebo') +
  font('f', 'frank-ruhl-libre') +
  asset('print.css') +
  asset('diagrams.css') +
  asset('tosafot.css')
const esc = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const icon = (name) => renderToStaticMarkup(createElement(icons[name], { strokeWidth: 1.75 }))
const motifs = {
  esther: ['Crown', 'ScrollText'],
  study: ['BookOpenText', 'MessagesSquare'],
  scroll: ['MoonStar', 'Sun'],
  order: ['CalendarDays', 'ListOrdered'],
  friday: ['CalendarDays', 'Castle'],
  sabbath: ['CalendarDays', 'Sunset'],
  road: ['Scroll', 'Footprints'],
}
function art(visual) {
  if (visual === 'feast') return '<div class="motif">' + icon('Utensils') + icon('ScrollText') + '</div>'
  if (illustrations[visual]) return scenes[illustrations[visual]]
  if (visual === 'walls' || visual === 'village') return village
  return '<div class="motif">' + motifs[visual].map(icon).join('') + '</div>'
}
function monday() {
  return `<section class="when">
<h2>${icon('CalendarDays')}למה יום חמישי מוקדם מדי?</h2>
<div class="days">
<div class="day"><b>חמישי</b><strong>י׳ באדר</strong><small>${icon('X')}מוקדם מדי</small></div>
<div class="day"><b>שישי</b><strong>י״א באדר</strong><small>תחילת הטווח</small></div>
<div class="day"><b>שבת</b><strong>י״ב באדר</strong></div>
<div class="day"><b>ראשון</b><strong>י״ג באדר</strong></div>
<div class="day"><b>שני</b><strong>י״ד באדר</strong><small>${icon('Check')}יום הקריאה</small></div>
</div>
<p class="sum"><b>יום הכניסה</b> הוא יום שני או חמישי, שבו נהגו בני הכפרים להתכנס בעיירות.</p>
</section>`
}
const marks = {
  statement: ['BookOpenText'],
  question: ['CircleHelp', '#923c32'],
  answer: ['CornerDownLeft', '#145e54'],
  proof: ['Search', '#83581a'],
  result: ['CircleCheck', '#145e54'],
  idea: ['Sparkle'],
  reason: ['Lightbulb', '#83581a'],
  dispute: ['Scale', '#693d7d'],
  inquiry: ['MessageCircleQuestion'],
  objection: ['CircleHelp', '#923c32'],
  quote: ['Quote', '#83581a'],
  clarify: ['FileText', '#145e54'],
  proposal: ['Lightbulb'],
  refute: ['CircleX', '#923c32'],
}
function passage(entry, turn, i, count) {
  const mishnah = turn.speaker === 'המשנה' && turn.kind === 'statement'
  const [symbol, tone = '#244f7c'] = mishnah ? ['BookOpen', '#83581a'] : marks[turn.kind]
  const labelText = mishnah ? 'משנה' : turnKinds[turn.kind]
  const before = i === 0 && entry.before ? '<small>' + esc(entry.before) + '</small> ' : ''
  const after = i === count - 1 && entry.after ? ' <small>' + esc(entry.after) + '</small>' : ''
  const label = [turn.about, turn.source]
    .filter(Boolean)
    .map((name) => '<small class="about">' + esc(name) + '</small>')
    .join('')
  return `<div class="turn" style="--tone:${tone}">
 <div class="label"><b>${icon(symbol)}${labelText}</b>${mishnah ? '' : '<small>' + esc(turn.speaker) + '</small>'}${label}</div>
 <div><div class="text">${before}${esc(turn.text)}${after}</div>
 <p class="exp">${esc(count === 1 ? entry.explanation : turn.summary)}</p></div></div>`
}
function vocabulary(entry) {
  // Recover the actual vocalized phrase, including any prefixes, from its source.
  const words = entry.text.split(' ')
  const normalized = words.map((w) => plain(w).replace(/[^א-ת]/g, ''))
  const terms = Object.entries(entry.words)
    .filter(([key]) => entry.id !== '4b.1' || ['למימרא', 'והתנן', 'ואם איתא'].includes(key))
    .slice(0, 3)
  return terms
    .map(([term, meaning]) => {
      const len = term.split(' ').length
      const pos = normalized.findIndex((_, i) => normalized.slice(i, i + len).join(' ') === term)
      if (pos < 0) throw Error(entry.id + ' missing term ' + term)
      const phrase = words
        .slice(pos, pos + len)
        .join(' ')
        .replace(/^[^א-ת]+|[.?!,׃:״]+$/gu, '')
      return '<div><strong>' + esc(phrase) + '</strong> — ' + esc(meaning) + '</div>'
    })
    .join('')
}
function notes(e) {
  const topic = e.rashiGuide ? null : topicFor(e, concepts[e.id])
  let title = e.rashiGuide ? 'רש״י בקצרה' : topic.name
  let body = e.rashiGuide || topic.definition
  if (e.id === '4b.1') {
    title = 'רש״י על המילה ״כדי״'
    const gloss = e.comments[0].split(' - ')[1].replace(/:$/, '')
    body = '״' + gloss + '״. המילה ״כדי״ רומזת שההקדמה נועדה להשאיר את בני הכפרים פנויים בפורים.'
  }
  return `<section class="notes">
 <div class="mini"><h3>${icon('BookOpen')}${esc(title)}</h3><p>${esc(body)}</p></div>
 <div class="mini"><h3>${icon('Languages')}מילים מהקטע</h3><div class="wordlist">${vocabulary(e)}</div></div>
 </section>`
}
function header(name, label) {
  return `<header><div class="logo">${logo}${esc(brand)}</div><div class="divider"></div>מסכת מגילה &nbsp;·&nbsp; דף ${name}<div class="right">${label}</div></header>`
}

function footer(credits) {
  return `<footer>
  <div class="dedication">${esc(dedication)}</div>
  <div class="credits"><span>${credits}</span><b></b></div>
  </footer>`
}

export function sheet(entry) {
  const { turns } = guideFor(entry)
  const { id, index, lesson } = entry
  const dots = lesson.steps
    .map((_, i) => '<i class="' + (index === i ? 'current' : '') + '"></i>')
    .join('')
  const name = pageName(entry.ref)
  const label = `שלב ${index + 1} מתוך ${lesson.steps.length}<span class="dots">${dots}</span>`
  const credits = `מגילה ${name} · נוסח הגמרא מתוך <a href="https://www.sefaria.org/Megillah.${entry.ref}?lang=he">ספריא</a>, מהדורת ויליאם דוידסון · ניקוד דיקטה · <a href="https://creativecommons.org/licenses/by-nc/4.0/" dir="ltr">CC BY-NC 4.0</a><br>רש״י במהדורת וילנא · חלוקה, ביאורים והמחשות מאת ${esc(brand)} · ללימוד בלבד`
  return `<article class="sheet" data-id="${id}">
 ${header(name, label)}
 <main>
 <section class="title">${art(lesson.visual)}
 <div class="kicker">${esc(entry.title)}</div>
 <h1>${esc(lesson.title)}</h1>
 <p>${esc(introductions[id])}</p></section>
 <section class="read">${turns.map((t, i) => passage(entry, t, i, turns.length)).join('')}</section>
 ${id === '4b.1' ? monday() : diagram(entry)}
 ${notes(entry)}
 <div class="quiz"><b>שאלת חזרה</b><span>${esc(entry.question)}</span></div>
 </main>
 ${footer(credits)}
 </article>`
}

export function tosafotSheet(item, entry, mode) {
  const full = mode === 'full'
  const name = pageName(entry.ref)
  const label = icon('Feather') + (full ? 'תוספות · מקור וביאור' : 'תוספות · ביאור')
  const heading = item.heading ? `<p class="opening"><b>דיבור המתחיל</b> ${esc(item.heading)}</p>` : ''
  const source = full
    ? `<section class="original"><h2>${icon('ScrollText')}לשון התוספות</h2><p>${esc(item.text)}</p></section>`
    : ''
  const rows = [
    ['summary', 'BookOpen', 'עיקר הדברים'],
    ['question', 'CircleHelp', 'הקושיה'],
    ['answer', 'CornerDownLeft', 'התירוץ'],
    ['insight', 'Lightbulb', 'החידוש'],
    ['rashi', 'BookOpenText', 'הקשר לרש״י'],
  ]
    .filter(([key]) => item[key])
    .map(
      ([key, symbol, caption]) =>
        `<section class="explain ${key}"><h2>${icon(symbol)}${caption}</h2><p>${esc(item[key])}</p></section>`,
    )
    .join('')
  const credits = `תוספות על מגילה ${name} · <a href="${esc(item.url).replaceAll('"', '&quot;')}">ספריא</a> · מהדורת וילנא · נחלת הכלל<br>ביאור מאת ${esc(brand)} · ללימוד בלבד`
  return `<article class="sheet tosafot" data-id="${item.id}">
    ${header(name, label)}
    <main>
      <section class="title">${art(entry.lesson.visual)}
        <div class="kicker">${esc(entry.lesson.title)}</div>
        <h1>${esc(item.title)}</h1>${heading}
      </section>
      ${source}
      <div class="explanations">${rows}</div>
      ${item.rashi ? '' : '<p class="no-rashi">אין התייחסות ישירה לרש״י</p>'}
    </main>
    ${footer(credits)}
  </article>`
}
