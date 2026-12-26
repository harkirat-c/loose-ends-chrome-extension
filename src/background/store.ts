import type { Entries } from '../shared/entries'
import { entriesKey, readEntries } from '../shared/storage'

// Changes run one at a time, so two quick ones can't both start from the same old list.
let queue: Promise<unknown> = Promise.resolve()

export function updateEntries(change: (entries: Entries) => Entries): Promise<void> {
  let update = queue.then(async () => {
    let entries = await readEntries()
    let changed = change(entries)
    if (changed !== entries) await chrome.storage.local.set({ [entriesKey]: changed })
  })
  // The caller handles a failure. The queue only waits for the update to end.
  queue = Promise.allSettled([update])
  return update
}

/** Content scripts share a process with web pages, so they get no access to the list. */
export function lockStorage(): Promise<void> {
  return chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
}
