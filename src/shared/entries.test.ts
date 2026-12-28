import { expect, test } from 'vitest'
import {
  canUndo,
  forgetRemoved,
  isEntries,
  leaveAllTabs,
  leaveTab,
  recordArrival,
  recordEdit,
  recordFinish,
  recordSubmit,
  removeEntries,
  undoMinutes,
  undoRemoval,
  type Edit,
  type Ending,
  type Entries,
  type Entry,
} from './entries'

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

let other = 'https://example.com/other'
let undoFor = undoMinutes * 60_000

function removeEntry(entries: Entries, url: string, as: Ending, at: number) {
  return removeEntries(entries, (entry) => entry.url === url, as, at)
}

test('a form taken off the list is kept, marked with how and when', () => {
  let left = entry({ url: other, tabs: [] })
  expect(removeEntry([entry(), left], url, 'done', 5000)).toEqual([
    entry({ removed: { as: 'done', at: 5000 } }),
    left,
  ])
})

test('only the latest form taken off is kept', () => {
  let entries = removeEntry([entry(), entry({ url: other })], url, 'done', 5000)
  expect(removeEntry(entries, other, 'dismissed', 6000)).toEqual([
    entry({ url: other, removed: { as: 'dismissed', at: 6000 } }),
  ])
})

test('taking off a form that has already gone changes nothing', () => {
  let entries = [entry()]
  expect(removeEntry(entries, other, 'done', 5000)).toBe(entries)
  let removed = removeEntry(entries, url, 'done', 5000)
  expect(removeEntry(removed, url, 'dismissed', 6000)).toBe(removed)
})

test('undoing puts the form back as it was', () => {
  let entries = [entry(), entry({ url: other })]
  expect(undoRemoval(removeEntry(entries, url, 'done', 5000))).toEqual(entries)
  expect(undoRemoval(entries)).toBe(entries)
})

test('a tab closed in the meantime is not listed as open after undoing', () => {
  let entries = leaveTab(removeEntry([entry()], url, 'done', 5000), 1)
  expect(undoRemoval(entries)).toEqual([entry({ tabs: [] })])
})

test('typing again brings back a form that was taken off', () => {
  let entries = removeEntry([entry()], url, 'dismissed', 5000)
  let [back] = recordEdit(entries, edit({ at: 6000 }))
  expect(back).toEqual(entry({ editedAt: 6000 }))
  expect(back?.removed).toBeUndefined()
})

test('a form taken off is deleted for good once it is too late to undo', () => {
  let entries = removeEntry([entry(), entry({ url: other })], url, 'done', 5000)
  let [removed = entry()] = entries
  let end = 5000 + undoFor
  expect(canUndo(removed, end - 1)).toBe(true)
  expect(forgetRemoved(entries, end - 1)).toBe(entries)
  expect(canUndo(removed, end)).toBe(false)
  expect(forgetRemoved(entries, end)).toEqual([entry({ url: other })])
})

test('a form still on the list has nothing to undo', () => {
  expect(canUndo(entry(), 1000)).toBe(false)
})

let submitted = { tab: 1, at: 5000, visit: 'visit-1' }

test('a submitted form stays on the list, marked with where and when', () => {
  let left = entry({ url: other, tabs: [] })
  let entries = recordSubmit([entry(), left], { url, ...submitted })
  expect(entries).toEqual([entry({ submitted }), left])
  // The page goes away right after submitting, before its answer arrives.
  expect(leaveTab(entries, 1)).toEqual([entry({ submitted, tabs: [] }), left])
})

test('submitting a form that is not on the list changes nothing', () => {
  let entries = [entry()]
  expect(recordSubmit(entries, { url: other, ...submitted })).toBe(entries)
  let removed = removeEntry(entries, url, 'dismissed', 4000)
  expect(recordSubmit(removed, { url, ...submitted })).toBe(removed)
})

test('editing a submitted form means it is not finished after all', () => {
  let [edited] = recordEdit([entry({ submitted })], edit({ at: 6000 }))
  expect(edited?.submitted).toBeUndefined()
})

test('restarting the browser forgets a submit, since the answer is lost', () => {
  let entries = [entry({ tabs: [], submitted })]
  expect(leaveAllTabs(entries)).toEqual([entry({ tabs: [] })])
})

test.each([
  [undefined, true],
  [submitted, true],
  [null, false],
  [true, false],
  [{ tab: 1 }, false],
  [{ tab: 1, at: 5000 }, true],
  [{ tab: 1, at: 5000, visit: 9 }, false],
  [{ tab: 1.5, at: 5000 }, false],
])('%j saved as the submit: %s', (value, expected) => {
  expect(isEntries([{ ...entry(), submitted: value }])).toBe(expected)
})

let sent = [entry({ tabs: [], submitted }), entry({ url: other })]
let arrival = {
  tab: 1,
  url: 'https://example.com/sent',
  from: 'https://example.com',
  isEnd: true,
  hasForm: false,
  at: 6000,
}

test('a submitted form is done once the next page looks finished', () => {
  expect(recordArrival(sent, arrival)).toEqual([
    entry({ tabs: [], removed: { as: 'done', at: 6000 } }),
    entry({ url: other }),
  ])
})

test.each([
  ['the next page does not look finished', { isEnd: false }],
  ['the next page was reached from another site', { from: 'https://a.example' }],
  ['the next page was reached from nowhere, as when you type an address', { from: '' }],
  ['Chrome’s own “can’t connect” page came in between', { from: '', visit: 'visit-2' }],
  ['the next page came more than a minute later', { at: submitted.at + 60_001 }],
])('a submitted form stays listed, and stops waiting, if %s', (_, change) => {
  let entries = recordArrival(sent, { ...arrival, ...change })
  expect(entries).toEqual([entry({ tabs: [] }), entry({ url: other })])
  // The page after that says nothing about the submit.
  expect(recordArrival(entries, arrival)).toBe(entries)
})

test('a form is done even if its site hides where you came from', () => {
  let hidden = { ...arrival, from: '', visit: submitted.visit }
  expect(recordArrival(sent, hidden)[0]?.removed?.as).toBe('done')
  // Nothing known about either visit is not a match.
  let old = [entry({ submitted: { tab: 1, at: 5000 } })]
  expect(recordArrival(old, { ...arrival, from: '' })[0]?.removed).toBeUndefined()
})

test('a page in another tab says nothing about a submit', () => {
  expect(recordArrival(sent, { ...arrival, tab: 2 })).toBe(sent)
})

test('a form dismissed while it was waiting stays dismissed', () => {
  let removed = { as: 'dismissed', at: 5500 } as const
  let entries = recordArrival([entry({ submitted, removed })], arrival)
  expect(entries).toEqual([entry({ removed })])
})

let sentBack = { ...arrival, isEnd: false, hasForm: true }
let again = { tab: 1, url: sentBack.url }

test('a form that is sent back is open in its tab again, under its own link', () => {
  expect(recordArrival(sent, sentBack)).toEqual([entry({ again }), entry({ url: other })])
})

test.each([
  ['the page came from another site', { from: 'https://a.example' }],
  ['the page came too late', { at: submitted.at + 60_001 }],
  ['the page has no form', { hasForm: false }],
])('a form is not taken as sent back if %s', (_, change) => {
  expect(recordArrival(sent, { ...sentBack, ...change })[0]).toEqual(entry({ tabs: [] }))
})

test('fixing a form that was sent back updates its entry, and keeps its title and count', () => {
  let entries = [entry({ filled: 7, again })]
  let fix = edit({ url: again.url, title: 'Please check', filled: 1, at: 7000 })
  expect(recordEdit(entries, fix)).toEqual([entry({ filled: 7, editedAt: 7000, again })])
  // The same address in another tab is something else.
  expect(recordEdit(entries, { ...fix, filled: 2, tab: 2 })).toHaveLength(2)
})

test('fixing one field never deletes a form that was sent back to its own address', () => {
  let entries = [entry({ filled: 7, again: { tab: 1, url } })]
  expect(recordEdit(entries, edit({ filled: 1 }))[0]?.filled).toBe(7)
})

test('sending a form again settles the entry it belongs to', () => {
  let resent = recordSubmit([entry({ again })], { url: again.url, ...submitted })
  expect(resent).toEqual([entry({ again, submitted })])
  let left = leaveTab(resent, 1)
  expect(left).toEqual([entry({ tabs: [], submitted })])
  expect(recordArrival(left, arrival)[0]?.removed?.as).toBe('done')
})

test('leaving a form that was sent back forgets the other address', () => {
  expect(leaveTab([entry({ again })], 1)).toEqual([entry({ tabs: [] })])
  expect(leaveAllTabs([entry({ again })])).toEqual([entry({ tabs: [] })])
})

test.each([
  [again, true],
  [{ tab: 1 }, false],
  [{ tab: 1, url: 'javascript:alert(1)' }, false],
  [null, false],
])('%j saved as the page it was sent back on: %s', (value, expected) => {
  expect(isEntries([{ ...entry(), again: value }])).toBe(expected)
})

test('a form its page sent is done, and no longer open in that tab', () => {
  let removed = { as: 'done', at: 6000 } as const
  let finish = { url, tab: 1, at: 6000 }
  expect(recordFinish([entry(), entry({ url: other })], finish)).toEqual([
    entry({ tabs: [], removed }),
    entry({ url: other, tabs: [] }),
  ])
  expect(recordFinish([entry({ again })], { ...finish, url: again.url })).toEqual([
    entry({ tabs: [], removed }),
  ])
})

test('finishing a form that is not on the list changes nothing', () => {
  let entries = [entry()]
  expect(recordFinish(entries, { url: other, tab: 1, at: 6000 })).toBe(entries)
  let dismissed = removeEntry(entries, url, 'dismissed', 5000)
  expect(recordFinish(dismissed, { url, tab: 1, at: 6000 })).toBe(dismissed)
})

let step2 = 'https://example.com/apply/2'
let step3 = 'https://example.com/apply/3'
let nextStep = { ...sentBack, url: step2, canReopen: true }

/** A form with three fields filled in on its first step, and its second step now open. */
let onStep2 = recordArrival([entry({ filled: 3, tabs: [], submitted })], nextStep)

function editStep(entries: Entries, changes: Partial<Edit>) {
  return recordEdit(entries, edit({ url: step2, title: 'Step 2', filled: 1, at: 7000, ...changes }))
}

test('a form follows you to its next step once you fill something in there', () => {
  expect(onStep2).toEqual([
    entry({ filled: 3, steps: [{ url: step2, filled: 0 }], again: { tab: 1, url: step2 } }),
  ])
  let moved = editStep(onStep2, {})
  expect(moved).toHaveLength(1)
  expect(moved[0]).toMatchObject({ url: step2, title: 'Step 2', filled: 4, startedAt: 1000 })
  expect(moved[0]?.steps).toEqual([{ url, filled: 3 }])
  expect(editStep(moved, { filled: 3 })[0]?.filled).toBe(6)
  // Emptying this step leaves what the first one had.
  expect(editStep(moved, { filled: 0 })[0]?.filled).toBe(3)
})

test('a form with many steps stays one item, and is done at the end', () => {
  let entries = recordSubmit(editStep(onStep2, { filled: 2 }), { ...submitted, url: step2 })
  entries = recordArrival(leaveTab(entries, 1), { ...nextStep, url: step3 })
  entries = editStep(entries, { url: step3, title: 'Step 3', filled: 4 })
  expect(entries).toHaveLength(1)
  expect(entries[0]).toMatchObject({ url: step3, filled: 9 })
  entries = recordSubmit(entries, { ...submitted, url: step3 })
  expect(recordArrival(leaveTab(entries, 1), arrival)[0]?.removed?.as).toBe('done')
})

test('going back to an earlier step, or opening one later, is still the same item', () => {
  let left = leaveTab(editStep(onStep2, { filled: 2 }), 1)
  let back = recordEdit(left, edit({ filled: 4, tab: 3 }))
  expect(back).toHaveLength(1)
  expect(back[0]).toMatchObject({ url, title: 'Apply', filled: 6, tabs: [3] })
  expect(back[0]?.steps).toEqual([{ url: step2, filled: 2 }])
  // Sending the first step again leads to the second, which still holds its answers.
  let resent = recordArrival(recordSubmit(back, { ...submitted, url, tab: 3 }), { ...nextStep, tab: 3 })
  expect(resent[0]?.steps).toEqual([{ url: step2, filled: 2 }])
  expect(editStep(resent, { tab: 3 })[0]).toMatchObject({ url: step2, filled: 6 })
})

test('a step you only pass through can still finish the form', () => {
  let entries = recordSubmit(onStep2, { ...submitted, url: step2 })
  expect(entries[0]?.submitted).toEqual(submitted)
  expect(recordFinish(onStep2, { url: step2, tab: 1, at: 6000 })[0]?.removed?.as).toBe('done')
})

test('an answer that may not open again is never linked, and nor is the form’s own page', () => {
  let answer = recordArrival(sent, { ...nextStep, canReopen: false })
  expect(editStep(answer, {}).at(-1)).toMatchObject({ url, filled: 2 })
  expect(recordArrival(sent, { ...nextStep, url })[0]?.steps).toBeUndefined()
  // A form sent as a link always gives an address that opens.
  let link = [entry({ submitted: { ...submitted, canReopen: true } })]
  expect(recordArrival(link, { ...nextStep, canReopen: false })[0]?.steps).toHaveLength(1)
})

test('two forms that share a step both stay listed', () => {
  let first = editStep(onStep2, { filled: 2 })
  let second = entry({ url: other, submitted: { ...submitted, tab: 2 } })
  let both = recordArrival([...first, second], { ...nextStep, tab: 2 })
  let edited = editStep(both, { tab: 2, filled: 5 })
  expect(edited.map(({ url }) => url)).toEqual([step2, other])
  expect(edited[1]?.filled).toBe(5)
})

test('starting a finished form again does not count its old steps', () => {
  let done = removeEntry(leaveTab(editStep(onStep2, {}), 1), step2, 'done', 8000)
  expect(recordEdit(done, edit({ filled: 1 }))).toBe(done)
  expect(recordEdit(done, edit({ filled: 2, at: 9000 })).at(-1)).toEqual(
    entry({ startedAt: 9000, editedAt: 9000 }),
  )
})

test.each([
  [[], true],
  [[{ url: step2, filled: 0 }], true],
  [[{ url: 'javascript:alert(1)', filled: 0 }], false],
  [[{ url: step2 }], false],
  [[null], false],
  ['x', false],
])('%j saved as the steps: %s', (steps, expected) => {
  expect(isEntries([{ ...entry(), steps }])).toBe(expected)
})

test('a finished form does not stop a new one from moving to the same step', () => {
  let done = entry({ url: step2, tabs: [], removed: { as: 'done', at: 6500 } })
  let moved = editStep([done, ...onStep2], {})
  expect(moved).toHaveLength(1)
  expect(moved[0]).toMatchObject({ url: step2, filled: 4 })
})
