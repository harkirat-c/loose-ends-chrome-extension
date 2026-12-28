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
  /** Set once it is submitted, until it is known whether that worked. */
  submitted?: { tab: number; at: number } | undefined
  /** Set once it is off the list. It is kept for a short while so that can be undone. */
  removed?: { as: Ending; at: number } | undefined
}

/** How a form leaves the list: it is finished, unwanted, or from a site that is unwanted. */
export type Ending = (typeof endings)[number]

export let endings = ['done', 'dismissed', 'muted'] as const

// Long enough to notice a mistake, short enough not to hold on to a form nobody wants listed.
export let undoMinutes = 10

export type Entries = readonly Entry[]

export type Edit = {
  url: string
  title: string
  filled: number
  tab: number
  at: number
}

export type Submit = { url: string; tab: number; at: number }

/** A page that has loaded, which may be the answer to a submit. */
export type Arrival = {
  tab: number
  /** The site whose page led to it. */
  from: string
  /** Whether it looks like the end, not an error or another form. */
  isEnd: boolean
  at: number
}

// After this long, the next page is more likely one you opened yourself.
let answerTime = 60_000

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

/** Marks a form as submitted. It stays on the list, because that may still fail. */
export function recordSubmit(entries: Entries, { url, tab, at }: Submit): Entries {
  if (!entries.some((entry) => entry.url === url && !entry.removed)) return entries
  return entries.map((entry) => (entry.url === url ? { ...entry, submitted: { tab, at } } : entry))
}

/** Settles a submit: the form is done if the next page looks like the end, and stays listed if not. */
export function recordArrival(entries: Entries, { tab, from, isEnd, at }: Arrival): Entries {
  let isWaiting = ({ submitted }: Entry) => submitted?.tab === tab
  if (!entries.some(isWaiting)) return entries

  let isDone = ({ url, submitted }: Entry) =>
    isEnd &&
    submitted?.tab === tab &&
    at - submitted.at <= answerTime &&
    new URL(url).origin === from
  return removeEntries(entries, isDone, 'done', at).map((entry) =>
    isWaiting(entry) ? { ...entry, submitted: undefined } : entry,
  )
}

export function leaveTab(entries: Entries, tab: number): Entries {
  if (!entries.some((entry) => entry.tabs.includes(tab))) return entries
  return entries.map((entry) => ({ ...entry, tabs: entry.tabs.filter((open) => open !== tab) }))
}

/** Takes forms off the list. Only the latest removal can be undone, so earlier ones are deleted. */
export function removeEntries(
  entries: Entries,
  isUnwanted: (entry: Entry) => boolean,
  as: Ending,
  at: number,
): Entries {
  let listed = entries.filter((entry) => !entry.removed)
  if (!listed.some(isUnwanted)) return entries
  return listed.map((entry) => (isUnwanted(entry) ? { ...entry, removed: { as, at } } : entry))
}

export function undoRemoval(entries: Entries): Entries {
  if (!entries.some((entry) => entry.removed)) return entries
  return entries.map((entry) => ({ ...entry, removed: undefined }))
}

export function canUndo({ removed }: Entry, now: number): boolean {
  return removed !== undefined && now - removed.at < undoMinutes * 60_000
}

/** Deletes a form for good once it is too late to undo. */
export function forgetRemoved(entries: Entries, now: number): Entries {
  let kept = entries.filter((entry) => !entry.removed || canUndo(entry, now))
  return kept.length === entries.length ? entries : kept
}

/** Tab IDs mean nothing after the browser restarts, so a submit can't be followed up either. */
export function leaveAllTabs(entries: Entries): Entries {
  if (entries.every(({ tabs, submitted }) => tabs.length === 0 && !submitted)) return entries
  return entries.map((entry) => ({ ...entry, tabs: [], submitted: undefined }))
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
    entry.tabs.every(Number.isInteger) &&
    (entry.submitted === undefined || isSubmitted(entry.submitted)) &&
    (entry.removed === undefined || isRemoval(entry.removed))
  )
}

function isSubmitted(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  let { tab, at } = value as { tab?: unknown; at?: unknown }
  return Number.isInteger(tab) && Number.isFinite(at)
}

function isRemoval(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  let { as, at } = value as { as?: unknown; at?: unknown }
  return isEnding(as) && Number.isFinite(at)
}

export function isEnding(value: unknown): value is Ending {
  return endings.some((ending) => ending === value)
}
