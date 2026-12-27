import { canUndo, type Ending, type Entries, type Entry } from '../shared/entries'
import { siteOf } from '../shared/url'
import { ago } from './time'

/** What the panel shows for one form. */
export type Item = {
  url: string
  title: string
  site: string
  filled: number
  detail: string
  isOpen: boolean
}

/** What was just taken off the list and can be brought back: a form, or a whole site if muted. */
export type Undo = { url: string; name: string; as: Ending }

// Until then, a form in an open tab is probably still being filled in.
export let idleMinutes = 10

export function toItems(entries: Entries, now: number): Item[] {
  return entries
    .filter(({ removed }) => !removed)
    .filter(({ tabs, editedAt }) => tabs.length === 0 || now - editedAt >= idleMinutes * 60_000)
    .toSorted((a, b) => b.editedAt - a.editedAt)
    .map((entry) => toItem(entry, now))
}

export function toUndo(entries: Entries, now: number): Undo | undefined {
  let entry = entries.find((entry) => canUndo(entry, now))
  if (!entry?.removed) return undefined
  let { url, removed } = entry
  return { url, name: removed.as === 'muted' ? siteOf(url) : titleOf(entry), as: removed.as }
}

function titleOf({ title, url }: Entry): string {
  return title || siteOf(url)
}

function toItem(entry: Entry, now: number): Item {
  let { url, filled, editedAt, tabs } = entry
  return {
    url,
    title: titleOf(entry),
    site: siteOf(url),
    filled,
    // A form is only saved with two or more fields, so this is always plural.
    detail: `${filled} fields filled, ${ago(now - editedAt)}`,
    isOpen: tabs.length > 0,
  }
}
