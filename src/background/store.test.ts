import { beforeEach, expect, test, vi } from 'vitest'
import type { Entries, Entry } from '../shared/entries'
import { readEntries, readSaved } from '../shared/storage'

let saved: Record<string, unknown>
let get = vi.fn<(key: string) => Promise<Record<string, unknown>>>()
let set = vi.fn<(items: Record<string, unknown>) => Promise<void>>()
let remove = vi.fn<(key: string) => Promise<void>>()
let setAccessLevel = vi.fn<typeof chrome.storage.local.setAccessLevel>()
let store: typeof import('./store')

function entry(url: string): Entry {
  return { url, title: 'Apply', filled: 2, startedAt: 1, editedAt: 1, tabs: [1] }
}

let a = entry('https://a.example/')
let b = entry('https://b.example/')

function updateEntries(change: (entries: Entries) => Entries) {
  return store.updateSaved(({ entries, muted }) => ({ entries: change(entries), muted }))
}

beforeEach(async () => {
  saved = {}
  // Real storage copies what it is given and answers later.
  get.mockReset().mockImplementation(async (key) => {
    await Promise.resolve()
    return key in saved ? structuredClone({ [key]: saved[key] }) : {}
  })
  set.mockReset().mockImplementation(async (items) => {
    await Promise.resolve()
    Object.assign(saved, structuredClone(items))
  })
  remove.mockReset().mockImplementation((key) => {
    saved = Object.fromEntries(Object.entries(saved).filter(([name]) => name !== key))
    return Promise.resolve()
  })
  vi.stubGlobal('chrome', { storage: { local: { get, set, remove, setAccessLevel } } })
  vi.resetModules()
  store = await import('./store')
})

test('starts with an empty list', async () => {
  expect(await readEntries()).toEqual([])
})

test('saves a change', async () => {
  await updateEntries((entries) => [...entries, a])
  expect(await readEntries()).toEqual([a])
})

test('two quick changes are both kept', async () => {
  await Promise.all([
    updateEntries((entries) => [...entries, a]),
    updateEntries((entries) => [...entries, b]),
  ])
  expect(await readEntries()).toEqual([a, b])
})

test('the list survives Chrome stopping the service worker', async () => {
  await updateEntries(() => [a])
  vi.resetModules()
  store = await import('./store')
  await updateEntries((entries) => [...entries, b])
  expect(await readEntries()).toEqual([a, b])
})

test('a change that does nothing is not saved', async () => {
  await updateEntries((entries) => entries)
  expect(set).not.toHaveBeenCalled()
})

test('a failed save is reported and does not block the next one', async () => {
  set.mockRejectedValueOnce(new Error('storage is full'))
  let failed = updateEntries(() => [a])
  let next = updateEntries((entries) => [...entries, b])
  await expect(failed).rejects.toThrow('storage is full')
  await next
  expect(await readEntries()).toEqual([b])
})

test.each([
  ['not a list', 'oops'],
  ['a list of something else', [{ url: 1 }]],
  ['an entry with bad tabs', [{ ...a, tabs: ['1'] }]],
  ['a link that is damaged', [{ ...a, url: 'https//a' }]],
  ['a link that is not a web page', [{ ...a, url: 'javascript:alert(1)' }]],
  ['an entry with a missing part', [{ ...a, title: undefined }]],
  ['an entry removed in some unknown way', [{ ...a, removed: { as: 'sold', at: 1 } }]],
  ['an entry removed at no time', [{ ...a, removed: { as: 'done' } }]],
])('unreadable data is reported and never overwritten: %s', async (_, entries) => {
  saved = { entries }
  await expect(readEntries()).rejects.toThrow('could not be read')
  await expect(updateEntries(() => [a])).rejects.toThrow('could not be read')
  expect(saved).toEqual({ entries })
})

test('a damaged list can be deleted to start again', async () => {
  saved = { entries: 'oops' }
  await store.deleteDamagedList()
  await updateEntries((entries) => [...entries, a])
  expect(await readEntries()).toEqual([a])
})

test('asking twice does not delete the new list', async () => {
  saved = { entries: 'oops' }
  await Promise.all([
    store.deleteDamagedList(),
    updateEntries((entries) => [...entries, a]),
    store.deleteDamagedList(),
  ])
  expect(await readEntries()).toEqual([a])
})

test('a list is not deleted just because storage did not answer', async () => {
  saved = { entries: [a] }
  get.mockRejectedValueOnce(new Error('no answer'))
  await expect(store.deleteDamagedList()).rejects.toThrow('no answer')
  expect(await readEntries()).toEqual([a])
})

test('web pages are locked out of the saved list', async () => {
  await store.lockStorage()
  expect(setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' })
})

test('a removed form is deleted by the next change, whatever that is, once it can’t be undone', async () => {
  saved = { entries: [{ ...a, removed: { as: 'done', at: Date.now() } }, b] }
  expect(await updateEntries((entries) => entries)).toBe(false)
  expect(await readEntries()).toHaveLength(2)

  saved = { entries: [{ ...a, removed: { as: 'done', at: 1 } }, b] }
  expect(await updateEntries((entries) => entries)).toBe(true)
  expect(await readEntries()).toEqual([b])
})

test('muted sites are saved together with the list', async () => {
  await store.updateSaved(() => ({ entries: [a], muted: ['b.example'] }))
  expect(await readSaved()).toEqual({ entries: [a], muted: ['b.example'] })
  expect(set).toHaveBeenCalledOnce()
})

test('damaged muted sites are deleted without touching a good list', async () => {
  saved = { entries: [a], muted: 'oops' }
  await expect(readSaved()).rejects.toThrow('could not be read')
  await expect(updateEntries(() => [])).rejects.toThrow('could not be read')
  expect(await store.deleteDamagedList()).toBe(true)
  expect(await readSaved()).toEqual({ entries: [a], muted: [] })
})

test('a damaged list is deleted without forgetting muted sites', async () => {
  saved = { entries: 'oops', muted: ['b.example'] }
  await store.deleteDamagedList()
  expect(await readSaved()).toEqual({ entries: [], muted: ['b.example'] })
})
