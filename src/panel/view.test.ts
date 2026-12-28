import { expect, test } from 'vitest'
import type { Entry } from '../shared/entries'
import { toItems, toUndo } from './view'

let minute = 60_000
let now = 1_000 * minute

function entry(changes: Partial<Entry> = {}): Entry {
  return {
    url: 'https://www.example.com/apply?jobId=42',
    title: 'Apply',
    filled: 3,
    startedAt: now - 60 * minute,
    editedAt: now - 60 * minute,
    tabs: [],
    ...changes,
  }
}

test('describes a form for the list', () => {
  expect(toItems([entry()], now)).toEqual([
    {
      url: 'https://www.example.com/apply?jobId=42',
      title: 'Apply',
      site: 'example.com',
      filled: 3,
      detail: '3 fields filled, 1 hour ago',
      isOpen: false,
    },
  ])
})

test('a form you left is listed at once', () => {
  expect(toItems([entry({ editedAt: now })], now)).toHaveLength(1)
})

test.each([
  ['hidden just before ten minutes', 10 * minute - 1, 0],
  ['listed from ten minutes', 10 * minute, 1],
])('a form still open in a tab is %s', (_, since, count) => {
  let items = toItems([entry({ editedAt: now - since, tabs: [7] })], now)
  expect(items).toHaveLength(count)
  expect(items.every((item) => item.isOpen)).toBe(true)
})

test('the form edited last comes first, and the saved list stays as it was', () => {
  let entries = [
    entry({ title: 'old', editedAt: now - 3 * minute }),
    entry({ title: 'new', editedAt: now - 1 * minute }),
    entry({ title: 'middle', editedAt: now - 2 * minute }),
  ]
  expect(toItems(entries, now).map(({ title }) => title)).toEqual(['new', 'middle', 'old'])
  expect(entries.map(({ title }) => title)).toEqual(['old', 'new', 'middle'])
})

test('a page with no title is listed by its site', () => {
  expect(toItems([entry({ title: '' })], now)[0]?.title).toBe('example.com')
})

test('an empty list gives no items', () => {
  expect(toItems([], now)).toEqual([])
})

test('a form taken off the list is not shown, but can be brought back for ten minutes', () => {
  let entries = [entry({ removed: { as: 'done', at: now } }), entry({ url: 'https://b.example/' })]
  expect(toItems(entries, now)).toHaveLength(1)
  expect(toUndo(entries, now + 10 * minute - 1)).toEqual({
    url: 'https://www.example.com/apply?jobId=42',
    name: 'Apply',
    as: 'done',
  })
  expect(toUndo(entries, now + 10 * minute)).toBeUndefined()
  expect(toItems(entries, now + 10 * minute)).toHaveLength(1)
})

test('there is nothing to bring back if nothing was taken off', () => {
  expect(toUndo([entry()], now)).toBeUndefined()
})

test('a muted site is brought back by its name, not the title of one form', () => {
  let entries = [entry({ removed: { as: 'muted', at: now } })]
  expect(toUndo(entries, now)).toMatchObject({ name: 'example.com', as: 'muted' })
})
