// Offline preparation only. Store word offsets, never another copy of a source.
// Changing a speaker or passage requires regenerating and checking the breaks.
import { writeFileSync } from 'node:fs'
import { steps, plain } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { guideFor } from '../src/data/megillah/dialogue.ts'

// Short references stay intact. Only these longer parenthetical passages
// have reviewed internal boundaries, at the start of the listed clauses.
const parentheses = {
  '21b.9': ['כנגד עשרה', 'שאמר דוד'],
  '25a.5': ['״אותו ואת', 'אתה חוס'],
  '22b.3': ['שמעו הנשים', 'אתם רוצים', 'ונתן הקב"ה', 'ולעוה"ב הן'],
}

function marks(text, terms, heading, source, ref) {
  const words = plain(text).split(' ')
  const clauses = (parentheses[ref] ?? []).map((p) => p.split(' '))
  const normal = words.map((w) => w.replace(/[^א-ת]/g, ''))
  const blocked = new Set()
  for (const term of terms) {
    const phrase = term.split(' ')
    for (let i = 0; i < words.length; i++)
      if (phrase.every((w, j) => normal[i + j] === w))
        for (let j = 1; j < phrase.length; j++) blocked.add(i + j)
  }
  const head = heading?.split(' ').length ?? 0
  let depth = 0
  for (const [i, word] of words.entries()) {
    const quoteBreak = depth === 1 && clauses.some((p) => p.every((w, k) => words[i + k] === w))
    if (
      i &&
      ((!quoteBreak && depth) || i < head || /^[–—,.:!?)-]/.test(word) || /^[-–]$/.test(words[i - 1]))
    )
      blocked.add(i)
    depth += (word.match(/[([]/g)?.length ?? 0) - (word.match(/[)\]]/g)?.length ?? 0)
  }
  // Score legal breaks, preferring complete clauses, a balanced final line and
  // an intact expression. A dash belongs to the preceding source phrase.
  const cost = new Map([[0, 0]])
  const prev = new Map()
  for (let j = 1; j <= words.length; j++) {
    if (blocked.has(j)) continue
    // In Tosafot 22b:5 the opening quotation alone takes twenty words.
    for (let i = j - 1; i >= 0 && j - i <= 32; i--) {
      if (
        !cost.has(i) ||
        (j - i > Math.max(20, i === 0 ? head + 2 : 0) &&
          !(words[i].startsWith('[') && words[j - 1].includes(']')))
      )
        continue
      const part = words.slice(i, j)
      const line = part.join(' ')
      const width = line.length
      if (
        source &&
        (width > 28 ||
          !part.some(
            (_, k) => part.slice(0, k).join(' ').length <= 15 && part.slice(k).join(' ').length <= 15,
          ))
      )
        continue
      const sentence = /[.!?]$/.test(words[j - 1])
      const clause =
        /[,—:]$/.test(words[j - 1]) ||
        /^(?:אמר|ואמר|אבל|משום|שנאמר|שאם|והא|ואם|אלא|דכתיב|כדכתיב|שהרי|כגון|ואע"ג|וי"ל|וכי|וא"ת|דלא)$/.test(
          words[j],
        )
      const penalty = j === words.length || sentence ? 0 : clause ? 4 : 11
      const score = cost.get(i) + penalty + ((width - (source ? 20 : 61)) / (source ? 8 : 19)) ** 2
      if (score < (cost.get(j) ?? Infinity)) {
        cost.set(j, score)
        prev.set(j, i)
      }
    }
  }
  if (!cost.has(words.length)) throw Error('Review boundaries for ' + plain(text))
  const cuts = []
  for (let i = prev.get(words.length); i > 0; i = prev.get(i)) cuts.unshift(i)
  return cuts
}

const source = {},
  rashi = {},
  additions = {}
for (const e of steps) {
  if (parseInt(e.ref) < 6) continue
  const { turns } = guideFor(e)
  source[e.id] = turns.map(({ text }, i) => {
    const passage = [text, i === turns.length - 1 && e.after].filter(Boolean).join(' ')
    return marks(passage, Object.keys(e.words), '', true, e.id)
  })
  if (e.comments.length)
    rashi[e.id] = e.comments.map((s) =>
      marks(s, [], s.split(' - ')[1] ? s.split(' - ')[0] : '', false, e.id),
    )
}
for (const t of tosafot) if (parseInt(t.id) >= 6) additions[t.id] = marks(t.text, [], t.heading, false)
writeFileSync(
  'src/data/megillah/readingMarks.json',
  JSON.stringify({ source, rashi, additions }, null, 2).replace(/\[[\d,\s]+\]/g, (s) =>
    JSON.stringify(JSON.parse(s)),
  ) + '\n',
)
