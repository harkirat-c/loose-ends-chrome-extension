import { forgetRemoved, type Entries } from '../shared/entries'
import { DamagedListError, entriesKey, readEntries } from '../shared/storage'

// Changes run one at a time, so two quick ones can't both start from the same old list.
let queue: Promise<unknown> = Promise.resolve()

/** Returns whether there was anything to save. */
export function updateEntries(change: (entries: Entries) => Entries): Promise<boolean> {
  return enqueue(async () => {
    let entries = await readEntries()
    // Forgetting comes first, so nothing can be undone too late.
    let changed = change(forgetRemoved(entries, Date.now()))
    if (changed === entries) return false
    await chrome.storage.local.set({ [entriesKey]: changed })
    return true
  })
}

/** Deletes the list only if it is damaged, so asking twice can't delete a new one. Returns whether it did. */
export function deleteDamagedList(): Promise<boolean> {
  return enqueue(async () => {
    try {
      await readEntries()
      return false
    } catch (error) {
      if (!(error instanceof DamagedListError)) throw error
      await chrome.storage.local.remove(entriesKey)
      return true
    }
  })
}

function enqueue(task: () => Promise<boolean>): Promise<boolean> {
  let result = queue.then(task)
  // The caller handles a failure. The queue only waits for the task to end.
  queue = Promise.allSettled([result])
  return result
}

/** Content scripts share a process with web pages, so they get no access to the list. */
export function lockStorage(): Promise<void> {
  return chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
}
