import { kinds } from './model.ts'

export const turnKinds = {
  ...kinds,
  inquiry: 'בירור',
  objection: 'קושיה נגדית',
  quote: 'ציטוט',
  clarify: 'הבהרה',
  proposal: 'הצעה',
  refute: 'דחייה',
}

export type Kind = keyof typeof turnKinds
export type Turn = {
  text: string
  speaker: string
  kind: Kind
  summary: string
  about?: string
  source?: string
  opinion?: number
  relatesTo?: string
}
export type Guide = { question: string; turns: Turn[] }

// Each subsequent turn starts at a unique phrase in the original text. Markers
// omit vowels so an editorial change to the niqqud cannot shift a speaker.
export type Marker = Omit<Turn, 'text'> & { from?: string }
export function t(
  speaker: string,
  kind: Kind,
  summary: string,
  details: Omit<Marker, 'speaker' | 'kind' | 'summary'> = {},
): Marker {
  return { speaker, kind, summary, ...details }
}
