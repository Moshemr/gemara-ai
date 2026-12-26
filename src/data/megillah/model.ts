import data from './texts.json' with { type: 'json' }

export const kinds = {
  statement: 'מימרה',
  question: 'קושיה',
  answer: 'תירוץ',
  proof: 'ראיה',
  result: 'מסקנה',
  idea: 'הבנה ראשונה',
  reason: 'טעם',
  dispute: 'מחלוקת',
}
type Kind = keyof typeof kinds
type Ref = keyof typeof data.texts
type Words = Record<string, string>
export const plain = (s: string) => s.replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, '')
export { pageName } from './folio.ts'
export const sourceUrl = (ref: string, rashi = false) =>
  'https://www.sefaria.org/' + (rashi ? 'Rashi_on_' : '') + 'Megillah.' + ref + '?lang=he'

// A period separates the teaching units in these two Sefaria segments.
export function step(
  id: Ref | '4a.5-1' | '4a.5-2' | '4a.9-1' | '4a.9-2',
  kind: Kind,
  title: string,
  explanation: string,
  words: Words,
  question: string,
  answer: string,
  rashiGuide?: string,
) {
  const [key, part] = id.split('-')
  const ref = key as Ref
  const { source, rashi } = data.texts[ref]
  const cut = source.indexOf('. ') + 1
  const split = ref === '4a.5' ? 1 : 2
  return {
    id,
    ref,
    kind,
    title,
    explanation,
    words,
    question,
    answer,
    rashiGuide,
    text: part === '1' ? source.slice(0, cut) : part === '2' ? source.slice(cut).trim() : source,
    before: ref === '4a.1' ? data.prev : '',
    after: ref === '5b.18' ? data.next : '',
    comments: part === '1' ? rashi.slice(0, split) : part === '2' ? rashi.slice(split) : rashi,
  }
}
export type Step = ReturnType<typeof step>
export type Lesson = {
  title: string
  visual:
    | 'walls'
    | 'esther'
    | 'study'
    | 'scroll'
    | 'village'
    | 'order'
    | 'friday'
    | 'sabbath'
    | 'road'
    | 'feast'
    | 'minyan'
    | 'city'
    | 'months'
    | 'delay'
    | 'offering'
    | 'rabbi'
    | 'planting'
    | 'custom'
    | 'tiberias'
    | 'huzal'
    | 'names'
  steps: Step[]
}
