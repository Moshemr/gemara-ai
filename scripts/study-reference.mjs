// Build-time reading material for the same public URL the interactive reader opens.
// Do not import private state, annotations, or a learner's current position here.
import { createHash } from 'node:crypto'
import reviews from '../docs/seo/reviews.json' with { type: 'json' }
import { brand, support } from '../src/brand.ts'
import { nextPage, pageName, sourceUrl } from '../src/data/megillah/folio.ts'
import { kinds } from '../src/data/megillah/lessons.ts'
import { dafPoints, lessonSummaries } from '../src/data/megillah/summaries.ts'
import { tosafotFor } from '../src/data/megillah/tosafot.ts'
import { studyPath } from '../src/urls.ts'
import { canonicalFor, origin, printFor, shareMetadata, targetFor } from '../src/utils/sharing.ts'

export const escapeHTML = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const link = (path, name) => `<a href="${escapeHTML(path)}">${escapeHTML(name)}</a>`
const paragraph = (text) => `<p>${escapeHTML(text)}</p>`
const scopeNames = { daf: 'סיכום הדף', page: 'סוגיות העמוד', lesson: 'סיכום הסוגיה', step: 'ביאור השלב' }

function breadcrumbs(target) {
  const trail = [
    { path: '/', name: brand },
    { path: '/megillah/', name: 'מסכת מגילה' },
  ]
  for (const scope of ['daf', 'page', 'lesson', 'step']) {
    const item = scope === target.scope ? target : targetFor(scope, target.entry)
    const name =
      scope === 'step' ? item.entry.title : scope === 'lesson' ? item.title : 'דף ' + item.folio
    trail.push({ path: item.path, name })
    if (scope === target.scope) break
  }
  return trail
}

// Match the continuations imported in fetch_sources.py and split in model.ts.
function references(entry) {
  return [entry.before && '3b.17', entry.ref, entry.after && nextPage(entry.ref) + '.1'].filter(Boolean)
}

function structuredData(target, trail, entries) {
  const { title, description } = shareMetadata(target)
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map(({ name, path }, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name,
          item: origin + path,
        })),
      },
      {
        '@type': 'LearningResource',
        url: canonicalFor(target),
        name: title,
        description,
        inLanguage: 'he',
        learningResourceType: scopeNames[target.scope],
        isAccessibleForFree: true,
        image: origin + target.imagePath,
        publisher: { '@type': 'Organization', name: brand, url: origin + '/' },
        isBasedOn: [...new Set(entries.flatMap(references))].map((ref) => sourceUrl(ref)),
      },
    ],
  }
  return `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`
}

function passage(entry) {
  const text = [entry.before, entry.text, entry.after].filter(Boolean).join(' ')
  return `<blockquote cite="${sourceUrl(entry.ref)}">${escapeHTML(text)}</blockquote>
    <p class="referenceSources">מקור בספריא · ${references(entry)
      .map((ref) => link(sourceUrl(ref), 'מגילה ' + pageName(ref)))
      .join(' · ')}</p>
    <p><strong>ביאור</strong> ${escapeHTML(entry.explanation)}</p>`
}

function review(question, answer) {
  return `<h2>שאלה לחזרה</h2>${paragraph(question)}
    <details><summary>הצגת התשובה</summary>${paragraph(answer)}</details>`
}

function commentary(entry, heading = 'h2') {
  const rashi = entry.rashiGuide
    ? `<${heading}>רש״י בעברית פשוטה</${heading}>${paragraph(entry.rashiGuide)}
       ${link(sourceUrl(entry.ref, true), 'לפירוש רש״י בספריא')}`
    : ''
  const tosafot = tosafotFor(entry.id)
  const notes = tosafot.map((t) => `<li>${link(t.url, t.title)}${paragraph(t.summary)}</li>`).join('')
  return rashi + (notes ? `<${heading}>תוספות · עיון במקור ובביאור</${heading}><ul>${notes}</ul>` : '')
}

function step(entry) {
  const words = Object.entries(entry.words)
    .map(([word, meaning]) => `<div><dt>${escapeHTML(word)}</dt> <dd>${escapeHTML(meaning)}</dd></div>`)
    .join('')
  return `${passage(entry)}
    ${words ? `<h2>מילים וביטויים</h2><dl>${words}</dl>` : ''}
    ${commentary(entry)}
    ${review(entry.question, entry.answer)}`
}

function lesson(entries) {
  const first = entries[0]
  const summary = lessonSummaries[first.id]
  const sections = entries.map((entry) => {
    const name = kinds[entry.kind] + ' · ' + entry.title
    return `<li>${link(targetFor('step', entry).path, name)}${passage(entry)}${commentary(entry, 'h3')}</li>`
  })
  return `<h2>${escapeHTML(summary.question)}</h2>
    ${paragraph(summary.conclusion)}${paragraph(summary.open)}
    <h2>שלבי הסוגיה</h2><ol>${sections.join('')}</ol>
    ${review(summary.review, summary.answer)}`
}

function opening(entry, label) {
  return `<h2>${label} · ${escapeHTML(entry.title)}</h2>
    ${passage(entry)}${review(entry.question, entry.answer)}`
}

function page(entries) {
  // A sugya may have started on the previous amud. Its link and summary always
  // belong to the whole sugya, but the opening passage belongs to this amud.
  const items = []
  for (const [unit, group] of Map.groupBy(entries, (entry) => entry.lesson)) {
    const lesson = targetFor('lesson', group[0])
    const question = lessonSummaries[lesson.entry.id].question
    items.push(
      `<li>${link(lesson.path, unit.title)} · ${escapeHTML(lesson.folio)}${paragraph(question)}</li>`,
    )
  }
  return `<h2>סוגיות העמוד</h2><ul>${items.join('')}</ul>
    ${opening(entries[0], 'בפתח העמוד')}`
}

function daf(entries) {
  const points = dafPoints[Number.parseInt(entries[0].ref)]
  const pages = []
  for (const [name, group] of Map.groupBy(entries, (entry) => pageName(entry.ref))) {
    const titles = [...new Set(group.map((entry) => entry.lesson.title))]
    pages.push(
      `<li>${link(targetFor('page', group[0]).path, 'דף ' + name)}${paragraph(titles.join(' · '))}</li>`,
    )
  }
  return `<h2>עיקרי הדף</h2><ul>${points.map((p) => `<li>${escapeHTML(p)}</li>`).join('')}</ul>
    <h2>לימוד לפי עמודים</h2><ul>${pages.join('')}</ul>
    ${opening(entries[0], 'בפתח הדף')}`
}

// Only a documented review of this exact lesson can be shown to a learner.
// A content edit automatically retires the previous attribution.
export function reviewNote(record, revision) {
  if (!record || record.revision !== revision) return ''
  const { reviewer, date } = record
  if (
    typeof reviewer !== 'string' ||
    !reviewer.trim() ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    Date.parse(date) > Date.now()
  ) {
    throw Error('Invalid lesson review')
  }
  return `<p>בדיקת הביאור בסוגיה · ${escapeHTML(reviewer)} · <time datetime="${date}">${date}</time></p>`
}

export function studyReference(target) {
  const { scope, entry, path, url, pageTitle } = target
  const { entries, path: pdf } = printFor(scope, entry)
  const trail = breadcrumbs(target)
  const crumbs = trail.slice(0, -1).map((item) => link(item.path, item.name))
  const title = scope === 'lesson' ? entry.lesson.title : scope === 'step' ? entry.title : pageTitle
  const body = scope === 'step' ? step(entry) : { lesson, page, daf }[scope](entries)
  const revision = createHash('sha256')
    .update(title + '\n' + body)
    .digest('hex')
  const subject = encodeURIComponent('דיווח על טעות · ' + pageTitle + ' · ' + title)
  const report = `mailto:${support}?subject=${subject}&body=${encodeURIComponent(url + '\n')}`
  const html = `<details id="study-reference" class="studyReference" open data-study-path="${path}" data-study-id="${entry.id}" data-study-revision="${revision}">
    <summary>${scopeNames[scope]} · ${escapeHTML(pageTitle)}</summary>
    <article>
      <nav aria-label="נתיב הלימוד">${crumbs.join(' / ')}</nav>
      <h1>${escapeHTML(title)}</h1>
      ${body}
      <div class="referenceCredits">
        ${scope === 'lesson' ? reviewNote(reviews[entry.id], revision) : ''}
        <p>${link(pdf, 'דף לימוד להדפסה (PDF)')} · ${link(studyPath, 'כניסה ללימוד')}</p>
        <p>נוסח הגמרא מתוך ספריא · מהדורת ויליאם דוידסון · ניקוד דיקטה · <a href="https://creativecommons.org/licenses/by-nc/4.0/"><bdi>CC BY-NC</bdi></a> · חלוקה לשלבי לימוד. רש״י ותוספות במהדורת וילנא. ${link('/sources/', 'מקורות וזכויות יוצרים')}</p>
        <p>הביאורים והשאלות נערכו בסיוע בינה מלאכותית. ייתכנו טעויות. יש לעיין במקור ואין לפסוק הלכה מהביאורים. ${link(report, 'דיווח על טעות')}</p>
      </div>
    </article>
  </details>`
  return { html, schema: structuredData(target, trail, entries), revision }
}

if (import.meta.main) {
  const { allTargets } = await import('../src/utils/sharing.ts')
  for (const target of allTargets().filter((t) => t.scope === 'lesson')) {
    console.log(target.entry.id, studyReference(target).revision, target.title)
  }
}
