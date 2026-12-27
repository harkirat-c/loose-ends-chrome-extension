import { forgetRemoved } from '../shared/entries'
import type { Saved } from '../shared/saved'
import {
  DamagedListError,
  entriesKey,
  mutedKey,
  readEntries,
  readMuted,
  readSaved,
} from '../shared/storage'

// Changes run one at a time, so two quick ones can't both start from the same old list.
let queue: Promise<unknown> = Promise.resolve()

/** Returns whether there was anything to save. */
export function updateSaved(change: (saved: Saved) => Saved): Promise<boolean> {
  return enqueue(async () => {
    let { entries, muted } = await readSaved()
    // Forgetting comes first, so nothing can be undone too late.
    let changed = change({ entries: forgetRemoved(entries, Date.now()), muted })
    if (changed.entries === entries && changed.muted === muted) return false
    // Written together, so a site can't end up muted with its forms still listed.
    await chrome.storage.local.set({ [entriesKey]: changed.entries, [mutedKey]: changed.muted })
    return true
  })
}

/** Deletes only what is damaged, so asking twice can't delete a new list. Returns whether it did. */
export function deleteDamagedList(): Promise<boolean> {
  return enqueue(async () => {
    let isEntriesGone = await deleteIfDamaged(entriesKey, readEntries)
    let isMutedGone = await deleteIfDamaged(mutedKey, readMuted)
    return isEntriesGone || isMutedGone
  })
}

async function deleteIfDamaged(key: string, read: () => Promise<unknown>): Promise<boolean> {
  try {
    await read()
    return false
  } catch (error) {
    if (!(error instanceof DamagedListError)) throw error
    await chrome.storage.local.remove(key)
    return true
  }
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
