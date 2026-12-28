import { expect, test } from 'vitest'
import type { Entry } from './entries'
import {
  applyArrival,
  applyEdit,
  applyRemoval,
  applySubmit,
  applyUndo,
  applyUnmute,
  isMuted,
  type Saved,
} from './saved'

function entry(url: string): Entry {
  return { url, title: 'Apply', filled: 2, startedAt: 1, editedAt: 1, tabs: [] }
}

let jobs = entry('https://www.jobs.example/apply')
let moreJobs = entry('https://jobs.example/other')
let club = entry('https://club.example/join')
let saved: Saved = { entries: [jobs, club, moreJobs], muted: [] }
let removed = { as: 'muted', at: 5 } as const

test('muting takes every form from the site off the list, and only those', () => {
  expect(applyRemoval(saved, jobs.url, 'muted', 5)).toEqual({
    entries: [{ ...jobs, removed }, club, { ...moreJobs, removed }],
    muted: ['jobs.example'],
  })
})

test('marking done or dismissing leaves the site’s other forms alone', () => {
  expect(applyRemoval(saved, jobs.url, 'done', 5)).toEqual({
    entries: [{ ...jobs, removed: { as: 'done', at: 5 } }, club, moreJobs],
    muted: [],
  })
})

test('a muted site gets no new forms, but others do', () => {
  let muted: Saved = { entries: [], muted: ['jobs.example'] }
  let edit = { title: 'Apply', filled: 3, tab: 1, at: 9 }
  expect(applyEdit(muted, { ...edit, url: jobs.url })).toBe(muted)
  expect(applyEdit(muted, { ...edit, url: club.url }).entries).toHaveLength(1)
  // A different site, even though the names look alike.
  expect(applyEdit(muted, { ...edit, url: 'https://notjobs.example/' }).entries).toHaveLength(1)
})

test('a submit is noted on its form, and muted sites stay as they were', () => {
  let submitted = { tab: 1, at: 9 }
  let after = applySubmit(saved, { url: club.url, ...submitted })
  expect(after.entries).toEqual([jobs, { ...club, submitted }, moreJobs])
  expect(after.muted).toBe(saved.muted)
})

test('a form that was done by submitting it can be brought back', () => {
  let sent = applySubmit(saved, { url: club.url, tab: 1, at: 9 })
  let done = applyArrival(sent, {
    tab: 1,
    url: 'https://club.example/thanks',
    from: 'https://club.example',
    isEnd: true,
    hasForm: false,
    at: 10,
  })
  expect(done.entries[1]).toEqual({ ...club, removed: { as: 'done', at: 10 } })
  expect(applyUndo(done)).toEqual(saved)
})

test('undoing a mute brings back all its forms and unmutes only that site', () => {
  let before = { ...saved, muted: ['old.example'] }
  expect(applyUndo(applyRemoval(before, jobs.url, 'muted', 5))).toEqual(before)
})

test('undoing something else leaves muted sites muted', () => {
  let before = { ...saved, muted: ['old.example'] }
  let undone = applyUndo(applyRemoval(before, club.url, 'dismissed', 5))
  expect(undone).toEqual(before)
  expect(undone.muted).toBe(before.muted)
})

test('unmuting a site tracks it again and leaves other sites muted', () => {
  let muted = applyUnmute({ entries: [club], muted: ['jobs.example', 'old.example'] }, 'jobs.example')
  expect(muted).toEqual({ entries: [club], muted: ['old.example'] })
  let edit = { url: jobs.url, title: 'Apply', filled: 3, tab: 1, at: 9 }
  expect(applyEdit(muted, edit).entries).toHaveLength(2)
})

test('unmuting a site brings back its forms while that can still be undone', () => {
  expect(applyUnmute(applyRemoval(saved, jobs.url, 'muted', 5), 'jobs.example')).toEqual(saved)
})

test('unmuting a site leaves anything else that can be undone alone', () => {
  let old = { ...saved, muted: ['old.example'] }
  let dismissed = applyRemoval(old, jobs.url, 'dismissed', 5)
  expect(applyUnmute(dismissed, 'old.example').entries).toBe(dismissed.entries)
  let muted = applyRemoval(old, jobs.url, 'muted', 5)
  expect(applyUnmute(muted, 'old.example').entries).toBe(muted.entries)
})

test('unmuting a site that is not muted changes nothing', () => {
  expect(applyUnmute(saved, 'jobs.example')).toBe(saved)
})

test('muting a site twice lists it once', () => {
  let once = applyRemoval(saved, jobs.url, 'muted', 5)
  expect(applyRemoval(once, moreJobs.url, 'muted', 6)).toEqual(once)
})

test.each([
  [[], true],
  [['a.example'], true],
  ['a.example', false],
  [[1], false],
  [null, false],
])('%j as the muted sites: %s', (value, expected) => {
  expect(isMuted(value)).toBe(expected)
})
