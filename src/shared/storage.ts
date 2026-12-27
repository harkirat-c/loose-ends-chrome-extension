import { isEntries, type Entries } from './entries'
import { isMuted, type Saved } from './saved'

export let entriesKey = 'entries'
export let mutedKey = 'muted'

// Kept in session storage, which still works when local storage is full.
let failedKey = 'saveFailed'

/** The saved list exists but is damaged, so only starting again will help. */
export class DamagedListError extends Error {
  constructor() {
    super('The saved list could not be read')
  }
}

export async function readEntries(): Promise<Entries> {
  let { [entriesKey]: entries = [] } = await chrome.storage.local.get(entriesKey)
  if (!isEntries(entries)) throw new DamagedListError()
  return entries
}

export async function readMuted(): Promise<Saved['muted']> {
  let { [mutedKey]: muted = [] } = await chrome.storage.local.get(mutedKey)
  if (!isMuted(muted)) throw new DamagedListError()
  return muted
}

export async function readSaved(): Promise<Saved> {
  let [entries, muted] = await Promise.all([readEntries(), readMuted()])
  return { entries, muted }
}

export async function readSaveFailed(): Promise<boolean> {
  let { [failedKey]: failed } = await chrome.storage.session.get(failedKey)
  return failed === true
}

export function setSaveFailed(failed: boolean): Promise<void> {
  if (failed) return chrome.storage.session.set({ [failedKey]: true })
  return chrome.storage.session.remove(failedKey)
}
