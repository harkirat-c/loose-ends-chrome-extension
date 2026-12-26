import { beforeEach, expect, test, vi } from 'vitest'
import html from './index.html?raw'

let get = vi.fn<() => Promise<{ entries?: unknown }>>()

beforeEach(() => {
  vi.resetModules()
  get.mockReset()
  vi.stubGlobal('chrome', { storage: { local: { get } } })
  let page = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...page.body.childNodes)
})

test('says it is loading until the list is ready', async () => {
  let answer: (saved: { entries?: unknown }) => void = () => undefined
  get.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  await import('./index')
  let main = document.querySelector('main')
  expect(main?.textContent).toContain('Loading your forms')
  expect(main?.ariaBusy).toBe('true')

  answer({})
  await vi.waitFor(() => {
    expect(main?.textContent).toContain('No forms left hanging')
  })
  expect(main?.textContent).not.toContain('Loading')
  expect(main?.ariaBusy).toBe('false')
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
