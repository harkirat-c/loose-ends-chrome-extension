import {
  leaveAllTabs,
  leaveTab,
  recordArrival,
  recordEdit,
  recordFinish,
  recordSubmit,
  removeEntries,
  undoRemoval,
} from './entries'
import type { Arrival, Edit, Ending, Entries, Finish, Submit } from './entries'
import { siteOf } from './url'

/** Everything the extension saves. Kept together because muting a site changes both parts. */
export type Saved = {
  entries: Entries
  /** Sites the user never wants forms listed from. */
  muted: readonly string[]
}

export function applyEdit(saved: Saved, edit: Edit): Saved {
  if (saved.muted.includes(siteOf(edit.url))) return saved
  return { ...saved, entries: recordEdit(saved.entries, edit) }
}

export function applySubmit(saved: Saved, submit: Submit): Saved {
  return { ...saved, entries: recordSubmit(saved.entries, submit) }
}

export function applyFinish(saved: Saved, finish: Finish): Saved {
  return { ...saved, entries: recordFinish(saved.entries, finish) }
}

export function applyArrival(saved: Saved, arrival: Arrival): Saved {
  return { ...saved, entries: recordArrival(saved.entries, arrival) }
}

export function applyLeave(saved: Saved, tab: number): Saved {
  return { ...saved, entries: leaveTab(saved.entries, tab) }
}

export function applyRestart(saved: Saved): Saved {
  return { ...saved, entries: leaveAllTabs(saved.entries) }
}

/** Takes a form off the list. Muting takes every form from its site, and stops new ones. */
export function applyRemoval(
  { entries, muted }: Saved,
  url: string,
  as: Ending,
  at: number,
): Saved {
  if (as !== 'muted') {
    return { entries: removeEntries(entries, (entry) => entry.url === url, as, at), muted }
  }
  let site = siteOf(url)
  return {
    entries: removeEntries(entries, (entry) => siteOf(entry.url) === site, as, at),
    muted: muted.includes(site) ? muted : [...muted, site],
  }
}

/** Brings back whatever the latest removal took off, and unmutes the site if that was why. */
export function applyUndo({ entries, muted }: Saved): Saved {
  let site = entries.find(({ removed }) => removed?.as === 'muted')?.url
  return {
    entries: undoRemoval(entries),
    muted: site ? muted.filter((other) => other !== siteOf(site)) : muted,
  }
}

/** Tracks a site again. Its forms come back too, if muting it can still be undone. */
export function applyUnmute(saved: Saved, site: string): Saved {
  let { entries, muted } = saved
  if (!muted.includes(site)) return saved
  let isLatest = entries.some(({ url, removed }) => removed?.as === 'muted' && siteOf(url) === site)
  return {
    entries: isLatest ? undoRemoval(entries) : entries,
    muted: muted.filter((other) => other !== site),
  }
}

/** Checks data read from storage. */
export function isMuted(value: unknown): value is Saved['muted'] {
  return Array.isArray(value) && value.every((site) => typeof site === 'string')
}
