import { expect, test } from 'vitest'
import { leaveAllTabs, leaveTab, recordEdit, removeEntry, type Edit, type Entry } from './entries'

let url = 'https://example.com/apply'

function edit(changes: Partial<Edit> = {}): Edit {
  return { url, title: 'Apply', filled: 2, tab: 1, at: 1000, ...changes }
}

function entry(changes: Partial<Entry> = {}): Entry {
  return { url, title: 'Apply', filled: 2, startedAt: 1000, editedAt: 1000, tabs: [1], ...changes }
}

test('a form becomes an entry once two fields are filled', () => {
  expect(recordEdit([], edit({ filled: 1 }))).toEqual([])
  expect(recordEdit([], edit({ filled: 2 }))).toEqual([entry()])
})

test('further edits update the entry but keep when it was started', () => {
  let later = edit({ title: 'Apply now', filled: 5, at: 2000 })
  expect(recordEdit([entry()], later)).toEqual([
    entry({ title: 'Apply now', filled: 5, editedAt: 2000 }),
  ])
})

test('different pages are separate entries', () => {
  let other = 'https://example.com/apply?jobId=2'
  expect(recordEdit([entry()], edit({ url: other, tab: 2 }))).toEqual([
    entry(),
    entry({ url: other, tabs: [2] }),
  ])
})

test('the same page in two tabs is one entry', () => {
  let entries = recordEdit([entry()], edit({ filled: 3, tab: 2, at: 2000 }))
  expect(entries).toEqual([entry({ filled: 3, editedAt: 2000, tabs: [1, 2] })])
  expect(recordEdit(entries, edit({ filled: 3, tab: 2, at: 2000 }))).toEqual(entries)
})

test('coming back to a form keeps one entry', () => {
  let left = entry({ filled: 7, tabs: [] })
  expect(recordEdit([left], edit({ tab: 3, at: 5000 }))).toEqual([
    entry({ editedAt: 5000, tabs: [3] }),
  ])
})

test('coming back and filling one field keeps the entry as it was', () => {
  let left = [entry({ filled: 7, tabs: [] })]
  expect(recordEdit(left, edit({ filled: 1, tab: 3 }))).toBe(left)
})

test('clearing the form removes its entry', () => {
  expect(recordEdit([entry()], edit({ filled: 1 }))).toEqual([])
})

test('clearing the form in one tab keeps it for the other', () => {
  let entries = [entry({ filled: 7, tabs: [1, 2] })]
  expect(recordEdit(entries, edit({ filled: 0, tab: 2 }))).toEqual([entry({ filled: 7 })])
})

test('a tab that moved to another page has left the first one', () => {
  let other = 'https://example.com/other'
  expect(recordEdit([entry()], edit({ url: other }))).toEqual([
    entry({ tabs: [] }),
    entry({ url: other }),
  ])
})

test('an entry counts as left when its last tab goes', () => {
  let entries = [entry({ tabs: [1, 2] })]
  let afterOne = leaveTab(entries, 1)
  expect(afterOne).toEqual([entry({ tabs: [2] })])
  expect(leaveTab(afterOne, 2)).toEqual([entry({ tabs: [] })])
})

test('restarting the browser leaves every tab', () => {
  let other = entry({ url: 'https://example.com/other', tabs: [2, 3] })
  expect(leaveAllTabs([entry(), other])).toEqual([
    entry({ tabs: [] }),
    entry({ url: other.url, tabs: [] }),
  ])
})

test('the list is never changed in place', () => {
  let entries = Object.freeze([Object.freeze(entry({ tabs: Object.freeze([1]) }))])
  recordEdit(entries, edit({ filled: 4 }))
  recordEdit(entries, edit({ filled: 0 }))
  leaveTab(entries, 1)
  leaveAllTabs(entries)
  expect(entries).toEqual([entry()])
})

test('nothing to change gives back the same list, so it need not be saved', () => {
  let entries = [entry({ tabs: [] })]
  expect(leaveTab(entries, 9)).toBe(entries)
  expect(leaveAllTabs(entries)).toBe(entries)
})

test('one form can be taken off the list, open or not', () => {
  let left = entry({ url: 'https://example.com/left', tabs: [] })
  expect(removeEntry([entry(), left], url)).toEqual([left])
  expect(removeEntry([entry(), left], left.url)).toEqual([entry()])
})

test('taking off a form that has already gone changes nothing', () => {
  let entries = [entry()]
  expect(removeEntry(entries, 'https://example.com/other')).toBe(entries)
})

test('typing again brings back a form that was taken off', () => {
  let entries = removeEntry([entry()], url)
  expect(leaveTab(entries, 1)).toBe(entries)
  expect(recordEdit(entries, edit({ at: 5000 }))).toEqual([
    entry({ startedAt: 5000, editedAt: 5000 }),
  ])
})
