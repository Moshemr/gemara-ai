// The guest landing page, progress map and backup validator need identifiers,
// titles and order only. Load actual study content with the reader.
import { outline, parentSteps } from './catalog.ts'
export const lessons = outline.map(([title, steps]) => ({ title, steps }))
export const steps = lessons.flatMap((lesson, unit) =>
  lesson.steps.map((id, index) => ({ id, ref: id.split('-')[0], index, unit, lesson })),
)
export type Position = (typeof steps)[number]
export const tosafot = Object.entries(parentSteps).map(([id, stepId]) => ({ id, stepId }))
