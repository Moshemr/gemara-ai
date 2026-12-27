export type Field =
  | 'current'
  | 'size'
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
export type Snapshot = {
  userId: string
  email: string
  csrf: string
  settings: Preferences
  items: Item[]
  revision: number
}
export type Personal = {
  profile: Snapshot
  welcome: boolean
  dismissWelcome: () => void
  save: (prefs: Preferences) => Promise<void>
  logout: (clear: boolean) => Promise<void>
  remove: () => Promise<void>
  download: () => Promise<void>
  mailAvailable: boolean
  syncStatus: string
}
