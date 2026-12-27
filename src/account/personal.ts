import type { Progress } from '../utils/state.ts'
import type { Preferences, Snapshot } from './types.ts'

export type GuestMerge = {
  guest: Progress
  done: number
  notes: number
  download: () => void
  accept: () => Promise<void>
  skip: () => void
  switchAccount: () => Promise<void>
}

export type Personal = {
  merge?: GuestMerge
  downloadGuestBackup?: () => void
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
