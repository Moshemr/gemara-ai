import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as icons from 'lucide-react'
import { brand, dedication, domain, slogan } from '../../src/brand.ts'
import { plain, pageName, steps } from '../../src/data/megillah/lessons.ts'
import { dafNumber } from '../../src/data/megillah/folio.ts'
import { dafPoints, lessonSummaries } from '../../src/data/megillah/summaries.ts'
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
  asset('tosafot.css') +
  asset('summaries.css') +
  asset('room.css')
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
  ask: ['MessageCircleQuestion'],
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
// A rapid exchange has many short replies. Keep speaker labels inline and
// print one shared explanation in the diagram instead of repeating ten rows.
function reading(entry, turns) {
  if (parseInt(entry.ref) < 6 || turns.length <= 5)
    return turns.map((t, i) => passage(entry, t, i, turns.length)).join('')
  return (
    '<div class="text discussion">' +
    turns
      .map((t) => '<span>' + esc(t.speaker) + ' · ' + esc(turnKinds[t.kind]) + '</span> ' + esc(t.text))
      .join(' ') +
    '</div>'
  )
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
  const topic = e.rashiGuide ? null : topicFor(e, concepts[e.id] ?? guideFor(e).turns[0].speaker)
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
  return `<header><div class="logo">${logo}<div>${esc(brand)}<small>${esc(slogan)}</small></div></div><div class="divider"></div>מסכת מגילה${name ? ' &nbsp;·&nbsp; דף ' + name : ''}<div class="right">${label}</div></header>`
}

function footer(credits) {
  return `<footer>
  <div class="dedication">${esc(dedication)}<bdi dir="ltr">${domain}</bdi></div>
  <div class="credits"><span>${credits}</span><b></b></div>
  </footer>`
}

function recap(lesson) {
  const { question, conclusion, open } = lessonSummaries[lesson.steps[0].id]
  return `<section class="recap">
    <h2>${icon('BookCheck')}סיכום הסוגיה</h2>
    <p><b>${esc(question)}</b></p>
    <p>${esc(conclusion)} ${esc(open)}</p>
  </section>`
}

export function sheet(entry, summary = false) {
  const { turns } = guideFor(entry)
  const { id, index, lesson } = entry
  const dots = lesson.steps
    .map((_, i) => '<i class="' + (index === i ? 'current' : '') + '"></i>')
    .join('')
  const name = pageName(entry.ref)
  const label = `שלב ${index + 1} מתוך ${lesson.steps.length}<span class="dots">${dots}</span>`
  const credits = `מגילה ${name} · נוסח הגמרא מתוך <a href="https://www.sefaria.org/Megillah.${entry.ref}?lang=he">ספריא</a>, מהדורת ויליאם דוידסון · ניקוד דיקטה · <a href="https://creativecommons.org/licenses/by-nc/4.0/" dir="ltr">CC BY-NC 4.0</a><br>רש״י במהדורת וילנא · חלוקה, ביאורים והמחשות מאת ${esc(brand)} · ללימוד בלבד`
  return `<article class="sheet${summary ? ' concluding' : ''}" data-id="${id}">
 ${header(name, label)}
 <main>
 <section class="title">${art(lesson.visual)}
 <div class="kicker">${esc(entry.title)}</div>
 <h1>${esc(lesson.title)}</h1>
 <p>${esc(introductions[id] ?? guideFor(entry).question)}</p></section>
 <section class="read">${reading(entry, turns)}</section>
 ${id === '4b.1' ? monday() : diagram(entry)}
 ${notes(entry)}
 ${summary ? recap(lesson) : ''}
 <div class="quiz"><b>שאלת חזרה</b><span>${esc(entry.question)}</span></div>
 </main>
 ${footer(credits)}
 </article>`
}

function cover(title) {
  const [, tractate, daf] = title.split(' · ')
  return `<article class="sheet cover" data-id="cover">
    <main>
      <div class="emblem">${logo}</div>
      <div class="imprint">${esc(brand)}</div>
      <p class="motto">${esc(slogan)}</p>
      <div class="panorama">${village}</div>
      <div class="series">תלמוד בבלי · סדר מועד</div>
      <h1>${esc(tractate)}</h1>
      <p class="volume">${daf ? esc(daf) : 'חוברת לימוד וחזרה'}</p>
    </main>
    ${footer('נוסח הגמרא מתוך ספריא · מהדורת ויליאם דוידסון · ניקוד דיקטה<br>ביאורים והמחשות מאת ' + esc(brand) + ' · ללימוד בלבד')}
  </article>`
}

function review(entry) {
  const daf = entry.ref.match(/^\d+/)[0]
  const name = dafNumber(Number(daf))
  const topics = steps.filter((e) => !e.index && e.ref.match(/^\d+/)[0] === daf)
  const points = dafPoints[daf].map((p) => '<li>' + esc(p) + '</li>').join('')
  const questions = topics
    .map(
      (e) =>
        `<li><span>${esc(lessonSummaries[e.id].review)}</span><small>${pageName(e.ref)}</small></li>`,
    )
    .join('')
  return `<article class="sheet review" data-id="review-${daf}">
    ${header(name, icon('BookCheck') + 'סיכום וחזרה')}
    <main>
      <h1>סיכום דף ${name}</h1>
      <section class="takeaways">
        <h2>${icon('Lightbulb')}חמש נקודות לזכור</h2>
        <ol>${points}</ol>
      </section>
      <section class="practice">
        <h2>${icon('CircleHelp')}שאלות חזרה לפי הסוגיות</h2>
        <ol>${questions}</ol>
      </section>
    </main>
    ${footer('מגילה דף ' + name + ' · סיכום ושאלות חזרה מאת ' + esc(brand) + '<br>ללימוד בלבד')}
  </article>`
}

export function studySheet(layout) {
  if (layout.kind === 'cover') return cover(layout.title)
  if (layout.kind === 'review') return review(layout.entry)
  return sheet(layout.entry, layout.kind === 'lesson')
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

// The first page supplies the frame. Independent strips keep Hebrew text searchable
// when the browser stacks just the lessons that were covered in this session.
export function roomSheet(strip) {
  if (!strip)
    return `<article class="sheet room-paper" data-id="room">
    ${header('', icon('Users') + 'לימוד משותף')}
    <main><h1>סיכום המפגש</h1></main>
    ${footer('מסכת מגילה · סיכומי סוגיות מאת ' + esc(brand) + '<br>ללימוד בלבד')}
  </article>`
  const { lesson, complete, height } = strip
  const first = lesson.steps[0]
  const from = pageName(first.ref)
  const to = pageName(lesson.steps.at(-1).ref)
  const { question, conclusion, open } = lessonSummaries[first.id]
  const rows = [['השאלה', question]]
  if (complete) rows.push(['המסקנה', conclusion], ['מצב הדיון', open])
  return `<article class="sheet room-strip" data-id="room-${first.id}-${complete}">
    <main style="height:${height - 3}pt">
      <h2>${esc(lesson.title)}<small>מגילה ${from === to ? from : from + '–' + to} · ${complete ? 'סוגיה מלאה' : 'לימוד חלקי'}</small></h2>
      ${rows.map(([label, text]) => `<p><b>${label}</b>${esc(text)}</p>`).join('')}
    </main>
    <footer></footer>
  </article>`
}
