import { cleanUrl } from './url'

/** One unfinished form. The cleaned link identifies it, so a page is never listed twice. */
export type Entry = {
  url: string
  title: string
  /** Fields filled in on every step together. */
  filled: number
  /** The form's other steps. The entry's own link is for the step edited last. */
  steps?: readonly Step[] | undefined
  startedAt: number
  editedAt: number
  /** Tabs the form is still open in. Empty means the user has left it. */
  tabs: readonly number[]
  /** Set once it is submitted, until it is known whether that worked. */
  submitted?: Omit<Submit, 'url'> | undefined
  /** The page that answered the latest submit: the next step, or this one sent back to be fixed. */
  again?: { tab: number; url: string } | undefined
  /** Set once it is off the list. It is kept for a short while so that can be undone. */
  removed?: { as: Ending; at: number } | undefined
}

/** One page of a form that has several. */
export type Step = { url: string; filled: number }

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

export type Submit = {
  url: string
  tab: number
  /** Chrome's random ID for the visit it was sent from, if it gave one. */
  visit?: string | undefined
  /** Whether the answer's address will open again, as it does after a link. */
  canReopen?: boolean | undefined
  at: number
}

export type Finish = { url: string; tab: number; at: number }

/** A page that has loaded, which may be the answer to a submit. */
export type Arrival = {
  tab: number
  url: string
  /** The site whose page led to it, and the ID of that visit. Either may be unknown. */
  from: string
  visit?: string | undefined
  /** Whether it looks like the end, not an error or another form. */
  isEnd: boolean
  /** Whether it has a form to fill in, which may be the next step or the same one sent back. */
  hasForm: boolean
  /** Whether its address will open again, as it does after a redirect. */
  canReopen?: boolean | undefined
  at: number
}

// After this long, the next page is more likely one you opened yourself.
let answerTime = 60_000

// One filled field is easily an accident or a stray click.
let minFilled = 2

export function recordEdit(entries: Entries, edit: Edit): Entries {
  let { tab, at } = edit
  let entry = findEntry(entries, edit)
  // Filling in a form you have finished starts a new one.
  if (entry?.removed?.as === 'done') entry = undefined
  let page = entry ? toStep(entries, entry, edit) : { ...edit, steps: undefined, again: undefined }
  let { url, title, filled, steps, again } = page
  if (filled < minFilled) return entry?.tabs.includes(tab) ? clearForm(entries, entry, tab) : entries

  // A tab shows one page at a time, so an edit here means it has left any other.
  let others = leaveTab(
    entries.filter((other) => other !== entry && other.url !== url),
    tab,
  )
  let tabs = [...new Set([...(entry?.tabs ?? []), tab])]
  let startedAt = entry?.startedAt ?? at
  return [...others, { url, title, filled, steps, startedAt, editedAt: at, tabs, again }]
}

/** Works out what an edit on one page of a form means for the whole form. */
function toStep(entries: Entries, entry: Entry, { url, title, filled, tab }: Edit) {
  let all = stepsOf(entry)
  // Two listed forms may share a step, but not a link.
  let isTaken = entries.some((other) => other !== entry && other.url === url && !other.removed)
  // A page that isn't a known step may only work as an answer, so it is never linked.
  let step = all.find((step) => step.url === url && !isTaken) ?? ownStep(entry)
  let steps = all.filter(({ url }) => url !== step.url)
  // A form that was sent back still holds its old answers.
  let isAgain = isAt(entry, { url, tab })
  let kept = isAgain ? Math.max(step.filled, filled) : filled
  return {
    url: step.url,
    title: isAgain && step.url === entry.url ? entry.title : title,
    filled: kept + countSteps(steps),
    steps: steps.length > 0 ? steps : undefined,
    // A new step held no answers, so from here on its count can go down as well as up.
    again: step.filled > 0 || step.url !== url ? entry.again : undefined,
  }
}

function stepsOf(entry: Entry): Step[] {
  return [...(entry.steps ?? []), ownStep(entry)]
}

function ownStep({ url, filled, steps = [] }: Entry): Step {
  return { url, filled: filled - countSteps(steps) }
}

function countSteps(steps: readonly Step[]): number {
  return steps.reduce((sum, { filled }) => sum + filled, 0)
}

type Page = { url: string; tab: number }

/** Finds the form a page belongs to. A step may be shared, so the form edited last comes first. */
function findEntry(entries: Entries, page: Page): Entry | undefined {
  return (
    entries.find((entry) => isAt(entry, page)) ??
    entries.find(({ url }) => url === page.url) ??
    entries.findLast(({ steps }) => steps?.some(({ url }) => url === page.url))
  )
}

function isAt({ again }: Entry, { url, tab }: Page): boolean {
  return again?.tab === tab && again.url === url
}

function clearForm(entries: Entries, entry: Entry, tab: number): Entries {
  if (entry.tabs.length > 1) return leaveTab(entries, tab)
  return entries.filter((other) => other !== entry)
}

/** Marks a form as submitted. It stays on the list, because that may still fail. */
export function recordSubmit(entries: Entries, submit: Submit): Entries {
  let { tab, visit, canReopen, at } = submit
  let sent = findEntry(entries, submit)
  if (!sent || sent.removed) return entries
  let submitted = { tab, visit, canReopen, at }
  return entries.map((entry) => (entry === sent ? { ...entry, submitted } : entry))
}

/**
 * Settles a submit. The form is done if the next page looks like the end, open again if that page
 * has a form to fill in, such as its next step, and otherwise stays listed as left.
 */
export function recordArrival(entries: Entries, arrival: Arrival): Entries {
  let { tab, url, isEnd, hasForm, at } = arrival
  if (!entries.some(({ submitted }) => submitted?.tab === tab)) return entries

  let isDone = (entry: Entry) => isEnd && isAnswer(entry, arrival)
  return removeEntries(entries, isDone, 'done', at).map((entry) => {
    if (entry.submitted?.tab !== tab) return entry
    let settled = { ...entry, submitted: undefined }
    let isBack = hasForm && !isEnd && isAnswer(entry, arrival)
    if (!isBack) return settled
    let steps = canReopen(entry, arrival) ? addStep(entry, url) : entry.steps
    return { ...settled, steps, tabs: [...new Set([...entry.tabs, tab])], again: { tab, url } }
  })
}

function canReopen({ submitted }: Entry, arrival: Arrival): boolean {
  return submitted?.canReopen === true || arrival.canReopen === true
}

function addStep(entry: Entry, url: string): Entry['steps'] {
  let isKnown = stepsOf(entry).some((step) => step.url === url)
  return isKnown ? entry.steps : [...(entry.steps ?? []), { url, filled: 0 }]
}

function isAnswer({ url, submitted }: Entry, { tab, from, visit, at }: Arrival): boolean {
  if (submitted?.tab !== tab || at - submitted.at > answerTime) return false
  return new URL(url).origin === from || (visit !== undefined && submitted.visit === visit)
}

/** Marks a form as done after its page sent it. It isn't open in that tab any more, if undone. */
export function recordFinish(entries: Entries, finish: Finish): Entries {
  let { tab, at } = finish
  let sent = findEntry(entries, finish)
  if (!sent || sent.removed) return entries
  return removeEntries(leaveTab(entries, tab), ({ url }) => url === sent.url, 'done', at)
}

export function leaveTab(entries: Entries, tab: number): Entries {
  if (!entries.some((entry) => entry.tabs.includes(tab))) return entries
  return entries.map((entry) => ({
    ...entry,
    tabs: entry.tabs.filter((open) => open !== tab),
    again: entry.again?.tab === tab ? undefined : entry.again,
  }))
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
  return entries.map((entry) => ({ ...entry, tabs: [], submitted: undefined, again: undefined }))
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
    (entry.steps === undefined || (Array.isArray(entry.steps) && entry.steps.every(isStep))) &&
    (entry.submitted === undefined || isSubmitted(entry.submitted)) &&
    (entry.again === undefined || isAgain(entry.again)) &&
    (entry.removed === undefined || isRemoval(entry.removed))
  )
}

function isStep(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  let { url, filled } = value as { url?: unknown; filled?: unknown }
  return typeof url === 'string' && cleanUrl(url) !== undefined && Number.isFinite(filled)
}

function isSubmitted(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  let { tab, at, visit, canReopen } = value as Partial<Record<keyof Submit, unknown>>
  if (visit !== undefined && !isVisit(visit)) return false
  if (canReopen !== undefined && typeof canReopen !== 'boolean') return false
  return Number.isInteger(tab) && Number.isFinite(at)
}

/** Chrome's IDs are UUIDs. Anything else could be something private. */
export function isVisit(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]{1,36}$/.test(value)
}

function isAgain(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  let { tab, url } = value as { tab?: unknown; url?: unknown }
  return Number.isInteger(tab) && typeof url === 'string' && cleanUrl(url) !== undefined
}

function isRemoval(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  let { as, at } = value as { as?: unknown; at?: unknown }
  return isEnding(as) && Number.isFinite(at)
}

export function isEnding(value: unknown): value is Ending {
  return endings.some((ending) => ending === value)
}
