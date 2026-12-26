import { beforeEach, expect, test, vi } from 'vitest'
import { jumpBack } from './jump'

let url = 'https://example.com/apply'
let get = vi.fn<() => Promise<{ entries: unknown }>>()
let update = vi.fn<(tab: number, changes: object) => Promise<{ windowId: number }>>()
let create = vi.fn<(options: object) => Promise<void>>()
let focus = vi.fn<(window: number, changes: object) => Promise<void>>()

function openIn(...tabs: number[]) {
  let entry = { url, title: 'Apply', filled: 2, startedAt: 1, editedAt: 1, tabs }
  get.mockResolvedValue({ entries: [{ ...entry, url: 'https://other.example/', tabs: [1] }, entry] })
}

beforeEach(() => {
  get.mockReset()
  update.mockReset().mockResolvedValue({ windowId: 5 })
  create.mockReset().mockResolvedValue()
  focus.mockReset().mockResolvedValue()
  vi.stubGlobal('chrome', {
    storage: { local: { get } },
    tabs: { update, create },
    windows: { update: focus },
  })
})

test('a form still open in a tab gets that tab and its window', async () => {
  openIn(7)
  await jumpBack(url)
  expect(update).toHaveBeenCalledExactlyOnceWith(7, { active: true })
  expect(focus).toHaveBeenCalledExactlyOnceWith(5, { focused: true })
  expect(create).not.toHaveBeenCalled()
})

test('a form open in several tabs goes to the one it was opened in last', async () => {
  openIn(7, 9)
  await jumpBack(url)
  expect(update).toHaveBeenCalledExactlyOnceWith(9, { active: true })
})

test('a form you left opens in a new tab', async () => {
  openIn()
  await jumpBack(url)
  expect(update).not.toHaveBeenCalled()
  expect(create).toHaveBeenCalledExactlyOnceWith({ url })
})

test('a form whose tab has just closed opens in a new one', async () => {
  openIn(7)
  update.mockRejectedValue(new Error('No tab with id: 7.'))
  await jumpBack(url)
  expect(create).toHaveBeenCalledExactlyOnceWith({ url })
  expect(focus).not.toHaveBeenCalled()
})

test('a form that can’t be opened is an error', async () => {
  openIn()
  create.mockRejectedValue(new Error('no window'))
  await expect(jumpBack(url)).rejects.toThrow('no window')
})
