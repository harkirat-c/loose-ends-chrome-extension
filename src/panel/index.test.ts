import { beforeEach, expect, test, vi } from 'vitest'

let get = vi.fn<() => Promise<{ entries?: unknown }>>()

beforeEach(() => {
  vi.resetModules()
  get.mockReset()
  vi.stubGlobal('chrome', { storage: { local: { get } } })
  document.body.replaceChildren(document.createElement('main'))
})

test('shows the saved forms, last edited first', async () => {
  let entry = { url: 'https://a.example/', filled: 2, startedAt: 1, tabs: [] }
  get.mockResolvedValue({
    entries: [
      { ...entry, title: 'First', editedAt: 1 },
      { ...entry, title: 'Second', editedAt: 2 },
    ],
  })
  await import('./index')
  await vi.waitFor(() => {
    let titles = [...document.querySelectorAll('h2')].map((title) => title.textContent)
    expect(titles).toEqual(['Second', 'First'])
  })
})

test('a list that cannot be read is reported', async () => {
  let report = vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValue({ entries: 'oops' })
  await import('./index')
  await vi.waitFor(() => {
    expect(report).toHaveBeenCalledWith(expect.any(String), expect.any(Error))
  })
})
