export type Field =
  | 'current'
  | 'size'
  | 'focusSize'
  | 'vowels'
  | 'explain'
  | 'mode'
  | 'saved'
  | 'done'
  | 'review'
  | 'unclear'
  | 'tosafotUnclear'
  | 'tosafotDone'
  | 'tosafotStarred'
  | 'manualDafim'
  | 'notes'
  | 'tosafotNotes'
export type Note = { title: string; body: string; tags: string[]; pinned: boolean }
export type Item = {
  id: string
  field: Field
  key: string
  value: string | number | boolean | Note | null
  updatedAt: number
}
export type Preferences = {
  displayName: string
  paceType: 'none' | 'daf' | 'amud'
  paceTarget: number
  newsletter: boolean
  reminders: boolean
  days: number[]
  time: string
}
export class LastSuperAdminError extends Error {
  constructor() {
    super('אי אפשר למחוק את החשבון של מנהל־העל האחרון במערכת.')
  }
}
export type Snapshot = {
  userId: string
  canAdmin?: boolean
  email: string
  avatarUrl: string | null
  csrf: string
  settings: Preferences
  items: Item[]
  revision: number
}
