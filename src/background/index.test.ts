import { beforeEach, expect, test, vi } from 'vitest'

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  answer: (worked: boolean) => void,
) => boolean

let setPanelBehavior = vi.fn<typeof chrome.sidePanel.setPanelBehavior>()
let setAccessLevel = vi.fn<(options: { accessLevel: string }) => Promise<void>>()
let set = vi.fn<(items: { entries: unknown }) => Promise<void>>()
let tellTab = vi.fn<(tab: number, note: unknown, to: { frameId: number }) => Promise<void>>()
let listen: Listener
let session: { saveFailed?: boolean }
let closeTab: (tab: number) => void
let startBrowser: () => void
let saved: { entries?: unknown; muted?: unknown }

beforeEach(() => {
  vi.resetModules()
  saved = {}
  session = {}
  setPanelBehavior.mockReset().mockResolvedValue()
  setAccessLevel.mockReset().mockResolvedValue()
  tellTab.mockReset().mockResolvedValue()
  set.mockReset().mockImplementation((items) => {
    saved = items
    return Promise.resolve()
  })
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'abc',
      onMessage: { addListener: (listener: Listener) => (listen = listener) },
      onStartup: { addListener: (listener: typeof startBrowser) => (startBrowser = listener) },
    },
    tabs: {
      onRemoved: { addListener: (listener: typeof closeTab) => (closeTab = listener) },
      sendMessage: tellTab,
    },
    sidePanel: { setPanelBehavior },
    storage: {
      local: {
        get: () => Promise.resolve(saved),
        set,
        remove: () => {
          saved = {}
          return Promise.resolve()
        },
        setAccessLevel,
      },
      session: {
        set: (items: typeof session) => Promise.resolve((session = items)).then(() => undefined),
        remove: () => Promise.resolve((session = {})).then(() => undefined),
      },
    },
  })
})

let sender = { origin: 'https://example.com', tab: { id: 7 } } as chrome.runtime.MessageSender
let message = { type: 'edit', url: 'https://example.com/apply', title: 'Apply', filled: 3 }

let panel = { origin: 'chrome-extension://abc' } as chrome.runtime.MessageSender

function send(message: unknown, from: chrome.runtime.MessageSender) {
  let answer = vi.fn<(worked: boolean) => void>()
  let answersLater = listen(message, from, answer)
  return { answer, answersLater }
}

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

test('a failed save is remembered until one works', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  set.mockRejectedValueOnce(new Error('storage is full'))
  await import('./index')
  send(message, sender)
  await vi.waitFor(() => {
    expect(session).toEqual({ saveFailed: true })
  })
  send(message, sender)
  await vi.waitFor(() => {
    expect(session).toEqual({})
  })
})

test('closing the tab after a failed save does not hide the failure', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  set.mockRejectedValueOnce(new Error('storage is full'))
  await import('./index')
  send(message, sender)
  closeTab(7)
  // Answered only after the changes before it, so both have ended by then.
  let { answer } = send({ type: 'start-again' }, panel)
  await vi.waitFor(() => {
    expect(answer).toHaveBeenCalled()
  })
  expect(session).toEqual({ saveFailed: true })
})

test('the panel can replace a damaged list, and is told when that is done', async () => {
  saved = { entries: 'oops' }
  await import('./index')
  let { answer, answersLater } = send({ type: 'start-again' }, panel)
  expect(answersLater).toBe(true)
  await vi.waitFor(() => {
    expect(answer).toHaveBeenCalledWith(true)
  })
  expect(saved).toEqual({})
})

test('a web page cannot replace the list', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  saved = { entries: 'oops' }
  await import('./index')
  expect(send({ type: 'start-again' }, sender).answersLater).toBe(false)
  expect(saved).toEqual({ entries: 'oops' })
})

test('the panel can take a form off the list and put it back', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(1000)
  await import('./index')
  send(message, sender)
  let other = { ...message, url: 'https://example.com/other' }
  send(other, { ...sender, tab: { id: 8 } } as typeof sender)
  let removal = send({ type: 'remove', url: message.url, as: 'done' }, panel)
  await vi.waitFor(() => {
    expect(removal.answer).toHaveBeenCalledWith(true)
  })
  expect(saved.entries).toEqual([
    expect.objectContaining({ url: message.url, removed: { as: 'done', at: 1000 } }),
    expect.not.objectContaining({ removed: expect.anything() as unknown }),
  ])

  let undoing = send({ type: 'undo' }, panel)
  await vi.waitFor(() => {
    expect(undoing.answer).toHaveBeenCalledWith(true)
  })
  expect(saved.entries).toEqual([
    expect.objectContaining({ url: message.url, removed: undefined }),
    expect.objectContaining({ url: other.url }),
  ])
})

test('a submitted form is kept, and marked as waiting for an answer', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(1000)
  await import('./index')
  send(message, sender)
  send({ type: 'submit', url: message.url }, sender)
  send({ type: 'leave' }, sender)
  await vi.waitFor(() => {
    expect(saved.entries).toEqual([
      expect.objectContaining({ url: message.url, tabs: [], submitted: { tab: 7, at: 1000, canReopen: false } }),
    ])
  })
})

let arrive = {
  type: 'arrive',
  url: 'https://example.com/sent',
  from: 'https://example.com',
  isEnd: true,
  hasForm: false,
  canReopen: false,
}

test('a form that is sent back, fixed and sent again ends up done, as one form', async () => {
  await import('./index')
  send(message, sender)
  send({ type: 'submit', url: message.url }, sender)
  send({ type: 'leave' }, sender)
  send({ ...arrive, isEnd: false, hasForm: true }, sender)
  send({ ...message, url: arrive.url, filled: 1 }, sender)
  await vi.waitFor(() => {
    expect(saved.entries).toEqual([
      expect.objectContaining({ url: message.url, filled: 3, tabs: [7] }),
    ])
  })
  send({ type: 'submit', url: arrive.url }, sender)
  send({ type: 'leave' }, sender)
  send(arrive, sender)
  await vi.waitFor(() => {
    expect(saved.entries).toEqual([
      expect.objectContaining({
        url: message.url,
        tabs: [],
        removed: expect.objectContaining({ as: 'done' }) as unknown,
      }),
    ])
  })
})

test('a submitted form is done once the page after it looks finished', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(1000)
  await import('./index')
  send(message, sender)
  send({ type: 'submit', url: message.url }, sender)
  send({ type: 'leave' }, sender)
  send(arrive, sender)
  await vi.waitFor(() => {
    expect(saved.entries).toEqual([expect.objectContaining({ removed: { as: 'done', at: 1000 } })])
  })
})

test('a form its page sent is done', async () => {
  await import('./index')
  send(message, sender)
  send({ type: 'finish', url: message.url }, sender)
  await vi.waitFor(() => {
    expect(saved.entries).toEqual([
      expect.objectContaining({ removed: expect.objectContaining({ as: 'done' }) as unknown }),
    ])
  })
})

test('an ordinary page load saves nothing', async () => {
  let report = vi.spyOn(console, 'error').mockReturnValue()
  await import('./index')
  send({ ...arrive, from: '' }, sender)
  await new Promise((resolve) => setTimeout(resolve))
  expect(set).not.toHaveBeenCalled()
  expect(report).not.toHaveBeenCalled()
})

test('a muted site is not tracked until that is undone', async () => {
  await import('./index')
  send(message, sender)
  send({ type: 'remove', url: message.url, as: 'muted' }, panel)
  let edit = { ...message, url: 'https://example.com/other' }
  send(edit, sender)
  await vi.waitFor(() => {
    expect(saved).toEqual({ entries: [expect.objectContaining({ url: message.url })], muted: ['example.com'] })
  })
  let { answer } = send({ type: 'undo' }, panel)
  send(edit, sender)
  await vi.waitFor(() => {
    expect(answer).toHaveBeenCalledWith(true)
    expect(saved).toEqual({ entries: [expect.anything(), expect.anything()], muted: [] })
  })
})

test('a site is tracked again once it is unmuted from the panel', async () => {
  saved = { muted: ['example.com', 'old.example'] }
  await import('./index')
  send(message, sender)
  let { answer } = send({ type: 'unmute', site: 'example.com' }, panel)
  await vi.waitFor(() => {
    expect(answer).toHaveBeenCalledWith(true)
  })
  expect(saved).toEqual({ entries: [], muted: ['old.example'] })
  send(message, sender)
  await vi.waitFor(() => {
    expect(saved.entries).toHaveLength(1)
  })
})

test('the panel is told when a form could not be taken off the list', async () => {
  vi.spyOn(console, 'error').mockReturnValue()
  await import('./index')
  send(message, sender)
  await vi.waitFor(() => {
    expect(saved.entries).toHaveLength(1)
  })
  set.mockRejectedValueOnce(new Error('storage is not working'))
  let { answer } = send({ type: 'remove', url: message.url, as: 'done' }, panel)
  await vi.waitFor(() => {
    expect(answer).toHaveBeenCalledWith(false)
  })
  expect(saved.entries).toHaveLength(1)
  // The panel shows this one itself, and nothing in the list is out of date.
  expect(session).toEqual({})
})

test('a web page cannot take its own form off the list', async () => {
  let report = vi.spyOn(console, 'error').mockReturnValue()
  await import('./index')
  send(message, sender)
  expect(send({ type: 'remove', url: message.url, as: 'done' }, sender).answersLater).toBe(false)
  expect(report).toHaveBeenCalledOnce()
  // Answered only after the changes before it, so a removal would have happened by then.
  let { answer } = send({ type: 'start-again' }, panel)
  await vi.waitFor(() => {
    expect(answer).toHaveBeenCalled()
  })
  expect(saved.entries).toHaveLength(1)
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

let inFrame = { ...sender, origin: 'https://jobs.example', frameId: 3 } as typeof sender
let frameEdit = { ...message, url: 'https://jobs.example/1?email=jane@example.com' }

test('a message from a frame is checked, then passed to the page around it instead of saved', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(1000)
  await import('./index')
  send({ ...frameEdit, typed: 'secret' }, inFrame)
  expect(tellTab).toHaveBeenCalledExactlyOnceWith(
    7,
    { type: 'edit', url: 'https://jobs.example/1', title: 'Apply', filled: 3, tab: 3, at: 1000 },
    { frameId: 0 },
  )
  await new Promise((resolve) => setTimeout(resolve))
  expect(set).not.toHaveBeenCalled()
})

test('a frame cannot speak for another site, or say that the page has gone', async () => {
  let report = vi.spyOn(console, 'error').mockReturnValue()
  await import('./index')
  send(message, inFrame)
  send({ type: 'leave' }, inFrame)
  expect(report).toHaveBeenCalledTimes(2)
  expect(tellTab).not.toHaveBeenCalled()
  expect(set).not.toHaveBeenCalled()
})

test('a page that could not be told about its frame is reported', async () => {
  let error = new Error('no connection')
  let report = vi.spyOn(console, 'error').mockReturnValue()
  tellTab.mockRejectedValue(error)
  await import('./index')
  send(frameEdit, inFrame)
  await vi.waitFor(() => {
    expect(report).toHaveBeenCalledWith(expect.any(String), error)
  })
})
