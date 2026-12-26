import { cleanUrl } from './url'

/** One unfinished form. The cleaned link identifies it, so a page is never listed twice. */
export type Entry = {
  url: string
  title: string
  filled: number
  startedAt: number
  editedAt: number
  /** Tabs the form is still open in. Empty means the user has left it. */
  tabs: readonly number[]
}

export type Entries = readonly Entry[]

export type Edit = {
  url: string
  title: string
  filled: number
  tab: number
  at: number
}

// One filled field is easily an accident or a stray click.
let minFilled = 2

export function recordEdit(entries: Entries, edit: Edit): Entries {
  let { url, title, filled, tab, at } = edit
  let entry = entries.find((entry) => entry.url === url)
  if (filled < minFilled) return entry?.tabs.includes(tab) ? clearForm(entries, entry, tab) : entries

  // A tab shows one page at a time, so an edit here means it has left any other.
  let others = leaveTab(
    entries.filter((other) => other !== entry),
    tab,
  )
  let tabs = [...new Set([...(entry?.tabs ?? []), tab])]
  return [...others, { url, title, filled, startedAt: entry?.startedAt ?? at, editedAt: at, tabs }]
}

function clearForm(entries: Entries, entry: Entry, tab: number): Entries {
  if (entry.tabs.length > 1) return leaveTab(entries, tab)
  return entries.filter((other) => other !== entry)
}

export function leaveTab(entries: Entries, tab: number): Entries {
  if (!entries.some((entry) => entry.tabs.includes(tab))) return entries
  return entries.map((entry) => ({ ...entry, tabs: entry.tabs.filter((open) => open !== tab) }))
}

export function removeEntry(entries: Entries, url: string): Entries {
  if (!entries.some((entry) => entry.url === url)) return entries
  return entries.filter((entry) => entry.url !== url)
}

/** Tab IDs mean nothing after the browser restarts. */
export function leaveAllTabs(entries: Entries): Entries {
  if (entries.every((entry) => entry.tabs.length === 0)) return entries
  return entries.map((entry) => ({ ...entry, tabs: [] }))
}

/** Checks data read from storage, which an older version may have written. */
export function isEntries(value: unknown): value is Entries {
  return Array.isArray(value) && value.every(isEntry)
}

function isEntry(value: unknown): value is Entry {
  if (typeof value !== 'object' || value === null) return false
  let entry = value as Partial<Record<keyof Entry, unknown>>
  return (
    typeof entry.url === 'string' &&
    cleanUrl(entry.url) !== undefined &&
    typeof entry.title === 'string' &&
    [entry.filled, entry.startedAt, entry.editedAt].every(Number.isFinite) &&
    Array.isArray(entry.tabs) &&
    entry.tabs.every(Number.isInteger)
  )
}
