import { beforeEach, expect, test, vi } from 'vitest'

let sendMessage = vi.fn<(message: unknown) => Promise<void>>()
let onInput: (event: Event) => void

beforeEach(async () => {
  vi.resetModules()
  sendMessage.mockReset().mockResolvedValue()
  vi.stubGlobal('chrome', { runtime: { sendMessage } })
  // jsdom can't make trusted events, so the listener is called directly.
  vi.stubGlobal('addEventListener', (_: string, listener: typeof onInput) => (onInput = listener))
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
  onInput({ isTrusted, composedPath: () => [field] } as unknown as Event)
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
