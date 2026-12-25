import { beforeEach, expect, test, vi } from 'vitest'

type Listener = (message: unknown, sender: chrome.runtime.MessageSender) => void

let setPanelBehavior = vi.fn<typeof chrome.sidePanel.setPanelBehavior>()
let setAccessLevel = vi.fn<(options: { accessLevel: string }) => Promise<void>>()
let set = vi.fn<(items: { entries: unknown }) => Promise<void>>()
let send: Listener
let closeTab: (tab: number) => void
let startBrowser: () => void
let saved: { entries?: unknown }

beforeEach(() => {
  vi.resetModules()
  saved = {}
  setPanelBehavior.mockReset().mockResolvedValue()
  setAccessLevel.mockReset().mockResolvedValue()
  set.mockReset().mockImplementation((items) => {
    saved = items
    return Promise.resolve()
  })
  vi.stubGlobal('chrome', {
    runtime: {
      onMessage: { addListener: (listener: Listener) => (send = listener) },
      onStartup: { addListener: (listener: typeof startBrowser) => (startBrowser = listener) },
    },
    tabs: { onRemoved: { addListener: (listener: typeof closeTab) => (closeTab = listener) } },
    sidePanel: { setPanelBehavior },
    storage: { local: { get: () => Promise.resolve(saved), set, setAccessLevel } },
  })
})

let sender = { origin: 'https://example.com', tab: { id: 7 } } as chrome.runtime.MessageSender
let message = { type: 'edit', url: 'https://example.com/apply', title: 'Apply', filled: 3 }

test('an edit on a page is saved', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(1000)
  await import('./index')
  send(message, sender)
  await vi.waitFor(() => {
    expect(saved.entries).toEqual([
      {
        url: 'https://example.com/apply',
        title: 'Apply',
        filled: 3,
        startedAt: 1000,
        editedAt: 1000,
        tabs: [7],
      },
    ])
  })
})

test.each([
  ['its page goes away', () => { send({ type: 'leave' }, sender) }],
  ['its tab is closed', () => { closeTab(7) }],
  ['the browser restarts', () => { startBrowser() }],
])('a form counts as left when %s', async (_, leave) => {
  await import('./index')
  send(message, sender)
  leave()
  await vi.waitFor(() => {
    expect(saved.entries).toEqual([expect.objectContaining({ filled: 3, tabs: [] })])
  })
})

test('closing some other tab changes nothing', async () => {
  await import('./index')
  send(message, sender)
  closeTab(8)
  await vi.waitFor(() => {
    expect(saved.entries).toEqual([expect.objectContaining({ tabs: [7] })])
  })
  expect(set).toHaveBeenCalledOnce()
})

test('a message that does not look right is reported without its contents', async () => {
  let report = vi.spyOn(console, 'error').mockReturnValue()
  await import('./index')
  send({ ...message, url: 'https://bank.example/', title: 'private' }, sender)
  expect(report).toHaveBeenCalledOnce()
  expect(JSON.stringify(report.mock.calls)).not.toMatch(/private|bank/)
  expect(set).not.toHaveBeenCalled()
})

test('a failed save is reported', async () => {
  let error = new Error('storage is full')
  let report = vi.spyOn(console, 'error').mockReturnValue()
  set.mockRejectedValue(error)
  await import('./index')
  send(message, sender)
  await vi.waitFor(() => {
    expect(report).toHaveBeenCalledWith(expect.any(String), error)
  })
})

test('the toolbar icon opens the side panel', async () => {
  await import('./index')
  expect(setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true })
})

test('the saved list is locked away from web pages at startup', async () => {
  await import('./index')
  expect(setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' })
})

test.each([
  ['the side panel', setPanelBehavior],
  ['the storage lock', setAccessLevel],
])('a failure to set up %s is reported', async (_, setUp) => {
  let error = new Error('not available')
  let report = vi.spyOn(console, 'error').mockReturnValue()
  setUp.mockRejectedValue(error)
  await import('./index')
  await vi.waitFor(() => {
    expect(report).toHaveBeenCalledWith(expect.any(String), error)
  })
})
