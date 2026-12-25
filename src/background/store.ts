import { isEntries, type Entries } from '../shared/entries'

let key = 'entries'

// Changes run one at a time, so two quick ones can't both start from the same old list.
let queue: Promise<unknown> = Promise.resolve()

export async function readEntries(): Promise<Entries> {
  let { [key]: entries = [] } = await chrome.storage.local.get(key)
  if (!isEntries(entries)) throw new Error('The saved list could not be read')
  return entries
}

export function updateEntries(change: (entries: Entries) => Entries): Promise<void> {
  let update = queue.then(async () => {
    let entries = await readEntries()
    let changed = change(entries)
    if (changed !== entries) await chrome.storage.local.set({ [key]: changed })
  })
  // The caller handles a failure. The queue only waits for the update to end.
  queue = Promise.allSettled([update])
  return update
}

/** Content scripts share a process with web pages, so they get no access to the list. */
export function lockStorage(): Promise<void> {
  return chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
}
