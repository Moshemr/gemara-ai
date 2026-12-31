import { brand, dedication, shareIntro, studyMetadata } from '../brand.ts'
import { pageName, steps, type Entry } from '../data/megillah/lessons.ts'
import { lessonSummaries } from '../data/megillah/summaries.ts'
import { origin } from '../urls.ts'

export { origin }
export const scopes = {
  step: 'השלב הזה',
  lesson: 'הסוגיה',
  page: 'העמוד',
  daf: 'הדף כולו',
}
export type Scope = keyof typeof scopes

function keyFor(scope: Scope, e: Entry) {
  const page = e.ref.split('.')[0]
  if (scope === 'page') return page
  if (scope === 'daf') return page.slice(0, -1)
  return (scope === 'lesson' ? e.lesson.steps[0].id : e.id).replace('.', '-')
}

function groupFor(scope: Scope, entry: Entry) {
  const key = keyFor(scope, entry)
  return { key, entries: steps.filter((s) => keyFor(scope, s) === key) }
}

export const previewPath = (entry: Entry) => '/pdf/megillah/preview/' + keyFor('step', entry) + '.jpg'

export function printFor(scope: Scope, entry: Entry) {
  const { key, entries } = groupFor(scope, entry)
  return {
    path: '/pdf/megillah/' + scope + '/' + key + '.pdf',
    entries,
    previews: entries.map(previewPath),
  }
}

// Use the original vocalized text. Stop at a clause or a word boundary.
function excerpt(e: Entry) {
  const text = e.text.replace(/^וְאָמַר רַבִּי יְהוֹשֻׁעַ בֶּן לֵוִי: /u, '')
  if (text.length <= 136) return text
  const prefix = text.slice(0, 134)
  const end = Math.max(...['. ', '? ', '! ', '; '].map((p) => prefix.lastIndexOf(p)))
  if (end > 31) return text.slice(0, end + 1)
  return prefix.slice(0, prefix.lastIndexOf(' ')).replace(/[,.:— ]+$/, '') + '…'
}

function description(e: Entry) {
  const sentences = e.explanation.split(/(?<=[.!?]) /)
  return sentences[0].length < 53 && sentences[1] && sentences[0].length + sentences[1].length < 146
    ? sentences.slice(0, 2).join(' ')
    : sentences[0]
}

export function targetFor(scope: Scope, current: Entry) {
  const { key, entries: group } = groupFor(scope, current)
  const path = '/s/megillah/' + scope + '/' + key + '/'
  const entry = group[0]
  const page = pageName(entry.ref)
  const end = pageName(group.at(-1)!.ref)
  const range = page === end ? page : page + '–' + end
  const folio = scope === 'daf' ? page.split(' ')[0] : range
  const pageTitle = 'מסכת מגילה · דף ' + folio
  const topics = [...new Set(group.map((s) => s.lesson))]
  const overview = scope === 'page' || scope === 'daf'
  const title = overview
    ? scope === 'daf'
      ? 'לימוד דף ' + page.split(' ')[0] + ' בשלמותו'
      : 'לימוד דף ' + page
    : entry.lesson.title
  const subtitle =
    scope === 'step'
      ? 'שלב ' + (entry.index + 1) + ' מתוך ' + entry.lesson.steps.length + ' · ' + entry.title
      : scope === 'lesson'
        ? 'הסוגיה המלאה'
        : topics.length + ' סוגיות · ' + group.length + ' שלבי לימוד'
  const quote = excerpt(entry)
  const explanation = overview
    ? 'בין הנושאים ללימוד – ' +
      topics
        .map((l) => l.title)
        .slice(0, 2)
        .join(' · ')
    : description(entry)
  const url = origin + path
  const imagePath = path + 'card.jpg'
  const message = [
    shareIntro,
    '*' + pageTitle + ' | ' + title + '*\n' + subtitle,
    '״' + quote + '״',
    '💡 ' + explanation,
    'נוסח הגמרא מתוך ספריא · מהדורת ויליאם דוידסון',
    dedication,
    'להמשך הלימוד 👇\n' + url,
  ].join('\n\n')
  return {
    scope,
    entry,
    path,
    url,
    imagePath,
    title,
    subtitle,
    folio,
    pageTitle,
    quote,
    explanation,
    message,
  }
}

export type ShareTarget = ReturnType<typeof targetFor>

// Share crawlers and readers should see the same title, even after hydration.
export function shareMetadata(target: ShareTarget) {
  const { scope, title, folio, entry, explanation } = target
  if (scope === 'page' || scope === 'daf') {
    return {
      title: studyMetadata(folio).title,
      description: `מסכת מגילה דף ${folio} עם ביאור בעברית ושאלות חזרה. ${explanation}`,
    }
  }
  if (scope === 'step') {
    return {
      title: `${entry.title} | ${title} · מגילה ${folio} — ${brand}`,
      description: `${entry.question} ${entry.answer}`,
    }
  }
  const summary = lessonSummaries[entry.id]
  return {
    title: `${title} | מסכת מגילה דף ${folio} — ${brand}`,
    description: `${summary.question} ${summary.conclusion}`,
  }
}

let directory: ShareTarget[] | undefined
export function allTargets() {
  if (directory) return directory
  const targets = new Map<string, ShareTarget>()
  for (const scope of Object.keys(scopes) as Scope[]) {
    for (const e of steps) {
      const id = scope + '/' + keyFor(scope, e)
      if (!targets.has(id)) targets.set(id, targetFor(scope, e))
    }
  }
  return (directory = [...targets.values()])
}

// A one-step sugya has two working reader links but only one search destination.
// Keep allTargets() intact for direct shares, QR codes and printed materials.
export function canonicalFor(target: ShareTarget) {
  return target.scope === 'step' && target.entry.lesson.steps.length === 1
    ? targetFor('lesson', target.entry).url
    : target.url
}

export function indexTargets() {
  return allTargets().filter((target) => canonicalFor(target) === target.url)
}

export function resolveTarget(path: string) {
  if (!path.startsWith('/s/megillah/')) return
  const route = path.endsWith('/') ? path : path + '/'
  return allTargets().find((t) => t.path === route)
}
