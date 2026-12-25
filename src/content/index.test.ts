import { beforeEach, expect, test, vi } from 'vitest'

let sendMessage = vi.fn<(message: unknown) => Promise<void>>()
let listeners: Record<string, (event: Event) => void>

beforeEach(async () => {
  vi.resetModules()
  sendMessage.mockReset().mockResolvedValue()
  vi.stubGlobal('chrome', { runtime: { sendMessage } })
  // jsdom can't make trusted events, so the listener is called directly.
  listeners = {}
  vi.stubGlobal('addEventListener', (name: string, listener: (event: Event) => void) => {
    listeners[name] = listener
  })
  await import('./index')

  document.title = 'Apply'
  let form = document.createElement('form')
  for (let name of ['a', 'b']) form.append(Object.assign(document.createElement('input'), { name }))
  document.body.replaceChildren(form)
})

function type(name: string, value: string, isTrusted = true) {
  let field = document.querySelector<HTMLInputElement>(`[name="${name}"]`)
  if (!field) throw new Error(`No field called ${name}`)
  field.value = value
  listeners['input']?.({ isTrusted, composedPath: () => [field] } as unknown as Event)
}

function leave() {
  listeners['pagehide']?.(new Event('pagehide'))
}

test('sends the page and the count, never what was typed', () => {
  type('a', 'SECRET')
  type('b', 'SECRET')
  expect(sendMessage.mock.calls).toEqual([
    [{ type: 'edit', url: location.href, title: 'Apply', filled: 1 }],
    [{ type: 'edit', url: location.href, title: 'Apply', filled: 2 }],
  ])
})

test('does not send a message for every key press', () => {
  type('a', 'J')
  type('a', 'Ja')
  type('a', 'Jan')
  expect(sendMessage).toHaveBeenCalledOnce()
})

test('ignores typing faked by a script', () => {
  type('a', 'x', false)
  expect(sendMessage).not.toHaveBeenCalled()
})

test('says when you leave a page with a started form', () => {
  type('a', 'x')
  leave()
  expect(sendMessage).toHaveBeenLastCalledWith({ type: 'leave' })
})

test('says nothing when you leave a page where you typed nothing', () => {
  leave()
  expect(sendMessage).not.toHaveBeenCalled()
})

test('typing after coming back with the Back button is sent again', () => {
  type('a', 'x')
  leave()
  type('a', 'xy')
  expect(sendMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'edit', filled: 1 }))
})

test('reports a failure without what was typed', async () => {
  let error = new Error('no connection')
  let report = vi.spyOn(console, 'error').mockReturnValue()
  sendMessage.mockRejectedValue(error)
  type('a', 'SECRET')
  await vi.waitFor(() => {
    expect(report).toHaveBeenCalledWith(expect.any(String), error)
  })
  expect(JSON.stringify(report.mock.calls)).not.toContain('SECRET')
})
