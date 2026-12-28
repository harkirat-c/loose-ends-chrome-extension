import { beforeEach, expect, test, vi } from 'vitest'
import html from './index.html?raw'

let get = vi.fn<() => Promise<{ entries?: unknown; muted?: unknown }>>()
let getSession = vi.fn<() => Promise<{ saveFailed?: boolean }>>()
let sendMessage = vi.fn<(message: unknown) => Promise<boolean>>()
let createTab = vi.fn<(options: { url: string }) => Promise<void>>()
let storageChanged: () => void
let motions: { finished: Promise<unknown> }[]

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setInterval', 'Date'] })
  get.mockReset()
  getSession.mockReset().mockResolvedValue({})
  sendMessage.mockReset().mockResolvedValue(true)
  createTab.mockReset().mockResolvedValue()
  motions = []
  // jsdom has no animations.
  Object.assign(Element.prototype, { getAnimations: () => motions })
  vi.stubGlobal('chrome', {
    runtime: { sendMessage },
    tabs: { create: createTab },
    storage: {
      local: { get },
      session: { get: getSession },
      onChanged: { addListener: (listener: typeof storageChanged) => (storageChanged = listener) },
    },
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
    expect(document.activeElement).toBe(document.querySelector('h1'))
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

let form = { url: 'https://a.example/', title: 'Apply', filled: 2, startedAt: 1, editedAt: 1, tabs: [] }

test('a change shows while the panel is open', async () => {
  get.mockResolvedValueOnce({}).mockResolvedValue({ entries: [form] })
  await import('./index')
  await waitForHeading('No forms left hanging')
  storageChanged()
  await waitForHeading('1 form left hanging')
  expect(document.querySelectorAll('li')).toHaveLength(1)
})

test('a failed save shows while the panel is open, and goes once one works', async () => {
  get.mockResolvedValue({})
  await import('./index')
  await waitForHeading('No forms left hanging')
  getSession.mockResolvedValue({ saveFailed: true })
  storageChanged()
  await vi.waitFor(() => {
    expect(document.querySelector('.notice')).not.toBeNull()
  })
  getSession.mockResolvedValue({})
  storageChanged()
  await vi.waitFor(() => {
    expect(document.querySelector('.notice')).toBeNull()
  })
})

test('ages move on, and a form in an open tab appears after ten minutes', async () => {
  let minute = 60_000
  vi.setSystemTime(100 * minute)
  let left = { ...form, editedAt: 99 * minute }
  let open = { ...form, url: 'https://b.example/', editedAt: 91 * minute, tabs: [7] }
  get.mockResolvedValue({ entries: [left, open] })
  await import('./index')
  await waitForHeading('1 form left hanging')
  let row = document.querySelector('li')
  expect(row?.textContent).toContain('1 minute ago')

  vi.advanceTimersByTime(minute)
  await waitForHeading('2 forms left hanging')
  expect(document.querySelector('li')).toBe(row)
  expect(row?.textContent).toContain('2 minutes ago')
})

test('a slow answer never replaces a newer one', async () => {
  let answerSlowly: (saved: { entries?: unknown }) => void = () => undefined
  get
    .mockReturnValueOnce(new Promise((resolve) => (answerSlowly = resolve)))
    .mockResolvedValue({ entries: [form] })
  await import('./index')
  storageChanged()
  await waitForHeading('1 form left hanging')
  answerSlowly({})
  await new Promise((resolve) => setTimeout(resolve))
  await waitForHeading('1 form left hanging')
})

test('an update leaves focus on a button that is still there', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValue({ entries: 'oops' })
  await import('./index')
  let button = await waitForHeading('Your list can’t be read')
  button?.focus()
  let loads = get.mock.calls.length
  storageChanged()
  await vi.waitFor(() => {
    expect(get.mock.calls.length).toBeGreaterThan(loads)
  })
  await new Promise((resolve) => setTimeout(resolve))
  expect(document.activeElement).toBe(button)
})

test('focus moves to the heading when an update takes its button away', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValueOnce({ entries: 'oops' }).mockResolvedValue({})
  await import('./index')
  let button = await waitForHeading('Your list can’t be read')
  button?.focus()
  storageChanged()
  await waitForHeading('No forms left hanging')
  expect(document.activeElement).toBe(document.querySelector('h1'))
})

test('a new problem gets its own button', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValueOnce({ entries: 'oops' }).mockRejectedValue(new Error('no answer'))
  await import('./index')
  await waitForHeading('Your list can’t be read')
  storageChanged()
  let button = await waitForHeading('Your list didn’t load')
  button?.click()
  expect(button?.textContent).toBe('Try again')
  expect(sendMessage).not.toHaveBeenCalled()
})

test('jumping back opens the form and keeps focus on its button', async () => {
  get.mockResolvedValue({ entries: [form] })
  await import('./index')
  let button = await waitForHeading('1 form left hanging')
  button?.focus()
  button?.click()
  await vi.waitFor(() => {
    expect(createTab).toHaveBeenCalledExactlyOnceWith({ url: form.url })
  })
  expect(document.activeElement).toBe(button)
  expect(document.querySelector('.notice')).toBeNull()
})

test('says when a form can’t be opened, until one can', async () => {
  let report = vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValue({ entries: [form] })
  createTab.mockRejectedValueOnce(new Error('no window'))
  await import('./index')
  let button = await waitForHeading('1 form left hanging')
  button?.click()
  await vi.waitFor(() => {
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('couldn’t be opened')
  })
  expect(report).toHaveBeenCalledOnce()

  button?.click()
  await vi.waitFor(() => {
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })
})

function press(label: string) {
  let row = document.querySelector('li')
  let button = [...(row?.querySelectorAll('button') ?? [])].find((button) => button.textContent === label)
  button?.focus()
  button?.click()
  return row
}

test.each([
  ['Done', 'done'],
  ['Dismiss', 'dismissed'],
])('%s takes a form off the list once its thread has ended', async (label, ending) => {
  let ended: (value?: unknown) => void = () => undefined
  motions = [{ finished: new Promise((resolve) => (ended = resolve)) }]
  get.mockResolvedValueOnce({ entries: [form] }).mockResolvedValue({ entries: [] })
  await import('./index')
  await waitForHeading('1 form left hanging')
  let row = press(label)
  // Saved right away, so closing the panel early doesn't undo it.
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'remove', url: form.url, as: ending })
  storageChanged()
  await new Promise((resolve) => setTimeout(resolve))
  expect(row?.isConnected).toBe(true)
  expect(row?.className).toBe(ending)

  ended()
  await waitForHeading('No forms left hanging')
  expect(row?.isConnected).toBe(false)
  expect(document.activeElement).toBe(document.querySelector('h1'))
})

test.each([
  ['the save fails', () => Promise.resolve(false)],
  ['the service worker does not answer', () => Promise.reject(new Error('no answer'))],
])('a form comes back, with the reason, if %s', async (_, answer) => {
  let report = vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValue({ entries: [form] })
  sendMessage.mockImplementationOnce(answer)
  await import('./index')
  await waitForHeading('1 form left hanging')
  let row = press('Done')
  await vi.waitFor(() => {
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('couldn’t be taken off')
  })
  expect(row?.isConnected).toBe(true)
  expect(row?.classList).not.toContain('done')
  expect(report).toHaveBeenCalledOnce()
})

test('undo is still offered when the panel is opened again, and brings the form back', async () => {
  let removed = { as: 'dismissed', at: Date.now() }
  get.mockResolvedValueOnce({ entries: [{ ...form, removed }] }).mockResolvedValue({ entries: [form] })
  await import('./index')
  let button = await waitForHeading('No forms left hanging')
  expect(button?.textContent).toBe('Undo')
  button?.focus()
  button?.click()
  await waitForHeading('1 form left hanging')
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'undo' })
  expect(document.querySelector('.undo')).toBeNull()
  expect(document.activeElement).toBe(document.querySelector('h1'))
})

test('says when undoing fails, and still offers it', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValue({ entries: [{ ...form, removed: { as: 'done', at: Date.now() } }] })
  sendMessage.mockResolvedValue(false)
  await import('./index')
  let button = await waitForHeading('No forms left hanging')
  button?.click()
  await vi.waitFor(() => {
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('couldn’t be undone')
  })
  expect(button?.isConnected).toBe(true)
})

test('moving focus to the heading does not scroll a long list back to the top', async () => {
  get.mockResolvedValueOnce({ entries: [form] }).mockResolvedValue({ entries: [] })
  await import('./index')
  await waitForHeading('1 form left hanging')
  let focus = vi.spyOn(HTMLElement.prototype, 'focus')
  press('Done')
  focus.mockClear()
  await waitForHeading('No forms left hanging')
  expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true })
})

test('muting pulls out the thread of every form on the site, and says if it fails', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  let urls = [form.url, 'https://www.a.example/other', 'https://b.example/']
  get.mockResolvedValue({ entries: urls.map((url) => ({ ...form, url })) })
  sendMessage.mockResolvedValue(false)
  await import('./index')
  await waitForHeading('3 forms left hanging')
  press('Mute site')
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'remove', url: form.url, as: 'muted' })
  expect([...document.querySelectorAll('li')].map((row) => row.className)).toEqual(['muted', 'muted', ''])
  await vi.waitFor(() => {
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('couldn’t be muted')
  })
  expect(document.querySelectorAll('li.muted')).toHaveLength(0)
})

test('muting works while another site is already muted', async () => {
  get.mockResolvedValue({ entries: [form], muted: ['old.example'] })
  await import('./index')
  await waitForHeading('1 form left hanging')
  let row = press('Mute site')
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'remove', url: form.url, as: 'muted' })
  expect([...document.querySelectorAll('li.muted')]).toEqual([row])
})

test('unmuting takes a site off the muted list and moves focus to the heading', async () => {
  get.mockResolvedValue({ muted: ['a.example', 'b.example'] })
  await import('./index')
  await waitForHeading('No forms left hanging')
  get.mockResolvedValue({ muted: ['b.example'] })
  press('Unmute')
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'unmute', site: 'a.example' })
  await vi.waitFor(() => {
    expect([...document.querySelectorAll('li p')].map((name) => name.textContent)).toEqual(['b.example'])
  })
  expect(document.activeElement).toBe(document.querySelector('h1'))
})

test('says when unmuting fails, and keeps the site listed', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  get.mockResolvedValue({ muted: ['a.example'] })
  sendMessage.mockResolvedValue(false)
  await import('./index')
  await waitForHeading('No forms left hanging')
  let row = press('Unmute')
  await vi.waitFor(() => {
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('couldn’t be unmuted')
  })
  expect(row?.isConnected).toBe(true)
})

test('a form that gets done by being submitted ties its own knot before it goes', async () => {
  let ended: (value?: unknown) => void = () => undefined
  motions = [{ finished: new Promise((resolve) => (ended = resolve)) }]
  let other = { ...form, url: 'https://b.example/' }
  get.mockResolvedValue({ entries: [form, other] })
  await import('./index')
  await waitForHeading('2 forms left hanging')
  let row = document.querySelector('li')
  get.mockResolvedValue({ entries: [{ ...form, removed: { as: 'done', at: Date.now() } }, other] })
  storageChanged()
  await vi.waitFor(() => {
    expect(row?.className).toBe('done')
  })
  expect(document.querySelectorAll('li.done')).toHaveLength(1)
  storageChanged()
  await new Promise((resolve) => setTimeout(resolve))
  expect(row?.isConnected).toBe(true)

  ended()
  await waitForHeading('1 form left hanging')
  expect(row?.isConnected).toBe(false)
  expect(sendMessage).not.toHaveBeenCalled()
})
