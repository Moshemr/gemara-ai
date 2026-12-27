export type Cursor = {
  step: string
  turn: number
  tab: 'explanation' | 'rashi' | 'tosafot' | 'dictionary' | 'visual'
  tosafot: string | null
  quiz: 'closed' | 'question' | 'answer'
}
export const atStep = (step: string): Cursor => ({
  step,
  turn: 0,
  tab: 'explanation',
  tosafot: null,
  quiz: 'closed',
})
export type Person = { id: string; name: string }
export type Room = {
  me: string
  host: string
  code?: string
  deputy: string | null
  locked: boolean
  members: (Person & { online: boolean })[]
  pending: Person[]
  cursor: Cursor
  ready: number
  myReady: boolean
  // Global study order, with separate arrays for Gemara and commentary.
  steps: string[]
  tosafot: string[]
  // Opaque per-participant choices never leave the server except to their author.
  mine: string[]
  counts: Record<string, number>
  ended: boolean
  expires: number
}
export type Command =
  | { type: 'approve' | 'reject' | 'remove' | 'transfer'; id: string }
  | { type: 'deputy'; id: string | null }
  | { type: 'lock'; value: boolean }
  | { type: 'move'; cursor: Cursor }
  | { type: 'ready'; value: boolean }
  | { type: 'flag'; id: string; value: boolean }
  | { type: 'leave' | 'end' | 'ping' }
export type Send = (cmd: Command) => void
export type ServerEvent =
  | { type: 'state'; room: Room }
  | { type: 'pending' }
  | { type: 'error'; message: string; fatal: boolean }
  | { type: 'pong' }
export type Credentials = { room: string; token: string }
