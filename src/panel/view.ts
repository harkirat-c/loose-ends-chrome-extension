import type { Entries, Entry } from '../shared/entries'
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

// Until then, a form in an open tab is probably still being filled in.
let idleAfter = 10 * 60_000

export function toItems(entries: Entries, now: number): Item[] {
  return entries
    .filter(({ tabs, editedAt }) => tabs.length === 0 || now - editedAt >= idleAfter)
    .toSorted((a, b) => b.editedAt - a.editedAt)
    .map((entry) => toItem(entry, now))
}

function toItem({ url, title, filled, editedAt, tabs }: Entry, now: number): Item {
  let site = siteOf(url)
  return {
    url,
    title: title || site,
    site,
    filled,
    // A form is only saved with two or more fields, so this is always plural.
    detail: `${filled.toString()} fields filled, ${ago(now - editedAt)}`,
    isOpen: tabs.length > 0,
  }
}
