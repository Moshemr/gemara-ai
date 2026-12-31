import { eighteen, eighteenPoints, eighteenTosafot } from './eighteen.ts'
import { twentyOne, twentyOnePoints, twentyOneTosafot } from './twentyOne.ts'
import { twentyFour, twentyFourPoints, twentyFourTosafot } from './twentyFour.ts'
import { twentyFive, twentyFivePoints, twentyFiveTosafot } from './twentyFive.ts'
import { twelve, twelvePoints, twelveTosafot } from './twelve.ts'
import { thirteen, thirteenPoints, thirteenTosafot } from './thirteen.ts'
import { fifteen, fifteenPoints, fifteenTosafot } from './fifteen.ts'
import { step, type Lesson, type Step } from './model.ts'
import { t, type Marker } from './turns.ts'
import { six, sixPoints, sixTosafot } from './six.ts'
import { eight, eightPoints, eightTosafot } from './eight.ts'
import { ten, tenPoints, tenTosafot } from './ten.ts'

// Keep a sugya's discussion, reading notes and recap next to one another.
// Only references and word boundaries are editorial. All text comes from the pinned editions.
type Reading = [
  ref: Step['ref'],
  kind: Step['kind'],
  title: string,
  explanation: string,
  words: Step['words'],
  question: string,
  answer: string,
  rashi: string,
  // A step can answer the previous discussion while opening with a new question.
  opening: string | Omit<Marker, 'from'>,
  ...changes: Marker[],
]
export type Unit = {
  title: string
  question: string
  conclusion: string
  open: string
  review: string
  answer: string
  steps: Reading[]
}

const units = [
  ...six,
  ...eight,
  ...ten,
  ...twelve,
  ...thirteen,
  ...fifteen,
  ...eighteen,
  ...twentyOne,
  ...twentyFour,
  ...twentyFive,
]
export const morePoints = {
  ...sixPoints,
  ...eightPoints,
  ...tenPoints,
  ...twelvePoints,
  ...thirteenPoints,
  ...fifteenPoints,
  ...eighteenPoints,
  ...twentyOnePoints,
  ...twentyFourPoints,
  ...twentyFivePoints,
}
export const moreTosafot = {
  ...sixTosafot,
  ...eightTosafot,
  ...tenTosafot,
  ...twelveTosafot,
  ...thirteenTosafot,
  ...fifteenTosafot,
  ...eighteenTosafot,
  ...twentyOneTosafot,
  ...twentyFourTosafot,
  ...twentyFiveTosafot,
}
export const moreMoves: Record<string, Marker[]> = {}
export const moreSummaries = Object.fromEntries(
  units.map(({ steps, title: _title, ...summary }) => [steps[0][0], summary]),
)
export const moreFocus = Object.fromEntries(units.map((u) => [u.steps[0][0], u.question]))

function scene(ref: Step['ref']): Lesson['visual'] {
  const [page, n] = ref.split('.')
  if (page === '6a' && Number(n) <= 5) return 'shores'
  if (ref === '7a.20') return 'gifts'
  if (ref === '6b.3' || ref === '6b.4') return 'manuscript'
  if (page === '6a' || (page === '6b' && Number(n) <= 13)) return 'cities'
  if (page === '6b' || (page === '7a' && Number(n) <= 2)) return 'adar'
  if (page === '7b' && Number(n) <= 9) return 'gifts'
  if (page === '11a' && Number(n) < 23) return 'manuscript'
  if (page === '11b' && Number(n) >= 6) return 'sanctuary'
  if (page === '12a') return 'gifts'
  const daf = Number.parseInt(page)
  if (daf >= 21) {
    if (page === '21a' && Number(n) <= 9) return 'hours'
    if (page === '24b' || (page === '25a' && Number(n) < 16) || ref === '25b.20') return 'synagogue'
    return 'readings'
  }
  if (daf === 20) return 'hours'
  if (daf === 19 || daf === 18 || (page === '17a' && Number(n) >= 9)) return 'manuscript'
  if (page === '17b') return 'synagogue'
  if (daf >= 11) return 'court'
  if ((page === '9b' && Number(n) >= 6) || page === '10a' || ref === '10b.16') return 'sanctuary'
  return 'manuscript'
}

export const moreLessons: Lesson[] = units.map(({ title, steps }) => ({
  title,
  visual: scene(steps[0][0]),
  steps: steps.map(
    ([ref, kind, heading, explanation, words, question, answer, rashi, opening, ...changes]) => {
      const first = typeof opening === 'string' ? t(opening, kind, heading) : opening
      moreMoves[ref] = [first, ...changes]
      return step(ref, kind, heading, explanation, words, question, answer, rashi || undefined)
    },
  ),
}))
