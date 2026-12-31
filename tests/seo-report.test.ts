import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { report } from '../scripts/seo-report.ts'
import { shift } from '../src/admin/model.ts'
import { outline } from '../src/data/megillah/catalog.ts'

const file = (name: string) =>
  readFileSync(new URL('../docs/seo/' + name + '.csv', import.meta.url), 'utf8').trim()
const header = file('weekly')
const data = Array.from({ length: 8 }, (_, n) =>
  [
    shift('2027-02-01', n * 7),
    n < 4 ? 1 : 2,
    n === 4 ? 70 : 10, // CTRs of 4/40 and 8/100
    n < 4 ? 0 : 1,
    4,
    1,
    4,
    0,
    0,
    100 + n,
    'full',
    2,
    3,
    4,
    '',
  ].join(','),
)

test('Compare full 28-day windows, use weighted CTR and the final indexing snapshots', () => {
  const output = report('\uFEFF' + [header, ...[...data].reverse()].join('\r\n'))
  assert.match(output, /2027-02-01 עד 2027-02-28/)
  assert.match(output, /2027-03-01 עד 2027-03-28/)
  assert.ok(output.includes('Google · CTR | 10.00% | 8.00% | -2.00 נקודות אחוז'))
  assert.ok(output.includes('Google · קליקים | 4 | 8 | +4 (+100.00%)'))
  assert.ok(output.includes('פורים · קליקים | 0 | 4 | +4 |'))
  assert.ok(output.includes('מדריכים · קליקים | 4 | 4 | 0 (0.00%)'))
  assert.ok(output.includes('Bing · CTR | — | — | —'))
  assert.ok(output.includes('כתובות מאונדקסות בסוף התקופה | 103 | 107 | +4'))
  assert.ok(output.includes('מפגשי אורחים | 8 | 8'))
  assert.ok(output.includes('עוזרי AI | — | —'))
  assert.doesNotMatch(output, /NaN|Infinity/)
})

test('Missing weeks break the sum, and partial consent coverage only suppresses learning metrics', () => {
  const rows = [...data]
  rows[5] = rows[5].replace('full', 'partial')
  rows.splice(2, 1)
  const output = report([header, ...rows].join('\n'))
  assert.ok(output.includes('Google · קליקים | — | 8 | —'))
  assert.ok(output.includes('מפגשי אורחים | — | — | —'))
  assert.ok(output.includes('השלמת שלב בחשבונות | — | — | —'))
  assert.ok(output.includes('ביקורים מזוהים מעוזרי AI | — | — | —'))
})

test('Reject invalid dates, duplicate or overlapping weeks and non-numeric data', () => {
  const row = data[0]
  assert.throws(() => report(header))
  assert.throws(() => report(header + '\n' + row.replace('2027-02-01', '2027-02-30')))
  assert.throws(() => report([header, row, row].join('\n')))
  assert.throws(() => report([header, row, row.replace('02-01', '02-03')].join('\n')))
  assert.throws(() => report(header + '\n' + row.replace('full', 'no')))
  assert.throws(() => report(header + '\n' + row + '-1'))
  assert.throws(() => report(header + '\n' + row + 'private text'))
})

test('Hebrew benchmark covers 20 unique questions and 50 distinct mapped search terms', () => {
  const questions = file('questions').split('\n').slice(1)
  assert.equal(questions.length, 20)
  assert.equal(new Set(questions).size, 20)
  for (const row of questions) assert.equal(row.split(',').length, 9)
  const keywords = file('keywords')
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
  assert.equal(keywords.length, 50)
  assert.equal(new Set(keywords.map(([term]) => term)).size, 50)
  const paths = new Set(['/', '/beginners/', '/aramaic/', '/daf/', '/megillah/', '/purim/'])
  for (const [, [id]] of outline) {
    paths.add('/s/megillah/lesson/' + id.replace('.', '-') + '/')
    paths.add('/s/megillah/daf/' + parseInt(id) + '/')
    paths.add('/s/megillah/page/' + id.split('.')[0] + '/')
  }
  for (const [term, intent, path] of keywords) assert.ok(term && intent && paths.has(path), path)
})
