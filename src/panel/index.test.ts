import { beforeEach, expect, test, vi } from 'vitest'
import html from './index.html?raw'

let get = vi.fn<() => Promise<{ entries?: unknown }>>()
let getSession = vi.fn<() => Promise<{ saveFailed?: boolean }>>()
let sendMessage = vi.fn<(message: unknown) => Promise<boolean>>()

beforeEach(() => {
  vi.resetModules()
  get.mockReset()
  getSession.mockReset().mockResolvedValue({})
  sendMessage.mockReset().mockResolvedValue(true)
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    storage: { local: { get }, session: { get: getSession } },
  })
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

/** Waits for the panel to show a heading, then gives back its button, if any. */
async function waitForHeading(title: string) {
  await vi.waitFor(() => {
    expect(document.querySelector('h1')?.textContent).toBe(title)
  })
  return document.querySelector('button')
}

test('a damaged list can be replaced with a new one', async () => {
  let report = vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValueOnce({ entries: 'oops' }).mockResolvedValue({})
  await import('./index')
  let button = await waitForHeading('Your list can’t be read')
  expect(button?.textContent).toBe('Delete it and start a new list')
  expect(report).toHaveBeenCalledWith(expect.any(String), expect.any(Error))

  button?.click()
  await waitForHeading('No forms left hanging')
  expect(sendMessage).toHaveBeenCalledWith({ type: 'start-again' })
  expect(document.activeElement?.textContent).toBe('No forms left hanging')
})

test('the problem stays on screen if starting again fails', async () => {
  let report = vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValue({ entries: 'oops' })
  sendMessage.mockRejectedValue(new Error('no answer'))
  await import('./index')
  let button = await waitForHeading('Your list can’t be read')
  button?.click()
  await vi.waitFor(() => {
    expect(document.querySelector('button')).not.toBe(button)
  })
  expect(await waitForHeading('Your list can’t be read')).not.toBeNull()
  expect(report).toHaveBeenCalledWith('Could not start a new list', expect.any(Error))
})

test('storage that does not answer can be tried again, and nothing is deleted', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  get.mockRejectedValueOnce(new Error('no answer')).mockResolvedValue({})
  await import('./index')
  let button = await waitForHeading('Your list didn’t load')
  expect(button?.textContent).toBe('Try again')
  button?.click()
  await waitForHeading('No forms left hanging')
  expect(sendMessage).not.toHaveBeenCalled()
})

test('says when the last change could not be saved', async () => {
  get.mockResolvedValue({})
  getSession.mockResolvedValue({ saveFailed: true })
  await import('./index')
  await waitForHeading('No forms left hanging')
  expect(document.querySelector('.notice')?.textContent).toContain('couldn’t be saved')
})
