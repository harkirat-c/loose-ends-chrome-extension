import { beforeEach, expect, test, vi } from 'vitest'
import type { Note } from '../shared/messages'

let sendMessage = vi.fn<(message: unknown) => Promise<void>>()
let listeners: Record<string, (event: Event) => void>
let tellPage: ((note: Note) => void) | undefined

beforeEach(async () => {
  vi.useRealTimers()
  vi.resetModules()
  sendMessage.mockReset().mockResolvedValue()
  vi.unstubAllGlobals()
  tellPage = undefined
  let onMessage = { addListener: (listener: typeof tellPage) => (tellPage = listener) }
  vi.stubGlobal('chrome', { runtime: { sendMessage, onMessage } })
  // jsdom can't make trusted events, so the listener is called directly.
  listeners = {}
  vi.stubGlobal('addEventListener', (name: string, listener: (event: Event) => void) => {
    listeners[name] = listener
  })
  vi.stubGlobal('navigation', {
    activation: null,
    transition: null,
    currentEntry: { id: 'visit-1' },
    addEventListener: (name: string, listener: (event: Event) => void) => {
      listeners[name] = listener
    },
  })
  // jsdom has no layout, so anything on the page counts as shown.
  Object.assign(Element.prototype, {
    checkVisibility(this: Element) {
      return this.isConnected
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'innerText', {
    configurable: true,
    get(this: HTMLElement) {
      return this.textContent
    },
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

function submit(
  changes: { isTrusted?: boolean; defaultPrevented?: boolean; submitter?: Element } = {},
) {
  let form = document.querySelector('form')
  let event = { isTrusted: true, defaultPrevented: false, submitter: null, composedPath: () => [form] }
  listeners['submit']?.(Object.assign(event, changes))
  // Chrome only goes to the next page if the page let it.
  if (!event.defaultPrevented) navigate(form)
}

/** What Chrome reports when a form is about to load its answer here, even after `form.submit()`. */
function navigate(sourceElement: Element | null, changes = {}) {
  let event = { isTrusted: true, defaultPrevented: false, sourceElement }
  listeners['navigate']?.(Object.assign(event, changes) as unknown as Event)
  return event
}

let submitted = { type: 'submit', url: location.href, visit: 'visit-1', canReopen: true }

test('says when you submit the form you filled in', async () => {
  type('a', 'SECRET')
  submit()
  await vi.waitFor(() => {
    expect(sendMessage).toHaveBeenLastCalledWith(submitted)
  })
})

test('says when the page sends the form with no submit event', async () => {
  type('a', 'x')
  navigate(document.querySelector('form'))
  await vi.waitFor(() => {
    expect(sendMessage).toHaveBeenLastCalledWith(submitted)
  })
})

test('never reads the answers that Chrome hands over with a submit', async () => {
  let read = vi.fn()
  type('a', 'x')
  let event = Object.defineProperty({}, 'formData', { get: read, enumerable: false })
  Object.assign(event, { isTrusted: true, sourceElement: document.querySelector('form') })
  listeners['navigate']?.(event as Event)
  await vi.waitFor(() => {
    expect(sendMessage).toHaveBeenLastCalledWith(submitted)
  })
  expect(read).not.toHaveBeenCalled()
})

test.each([
  ['a link', () => document.createElement('a')],
  ['a script', () => null],
  ['another form', () => document.createElement('form')],
])('going to another page because of %s sends nothing', async (_, source) => {
  type('a', 'x')
  navigate(source())
  await new Promise((resolve) => setTimeout(resolve))
  expect(sendMessage).not.toHaveBeenCalledWith(submitted)
})

test('an answer the page fetches itself is watched, not waited for', async () => {
  type('a', 'x')
  Object.assign(navigation, { transition: {} })
  navigate(document.querySelector('form'))
  await new Promise((resolve) => setTimeout(resolve))
  expect(sendMessage).not.toHaveBeenCalledWith(submitted)
})

test('a form hidden while the next page loads is left for that page to settle', () => {
  sendByScript()
  navigate(document.querySelector('form'))
  vi.advanceTimersByTime(0)
  document.body.replaceChildren('One moment')
  vi.advanceTimersByTime(5000)
  leave()
  expect(sendMessage).toHaveBeenCalledWith(submitted)
  expect(sendMessage).not.toHaveBeenCalledWith(finished)
})

test('waits for the page to have its say before counting a submit', async () => {
  type('a', 'x')
  let event = navigate(document.querySelector('form'))
  event.defaultPrevented = true
  await new Promise((resolve) => setTimeout(resolve))
  expect(sendMessage).not.toHaveBeenCalledWith(submitted)
})

test('ignores a submit event faked by a script', async () => {
  type('a', 'x')
  submit({ isTrusted: false, defaultPrevented: true })
  navigate(document.querySelector('form'), { isTrusted: false })
  await new Promise((resolve) => setTimeout(resolve))
  expect(sendMessage).not.toHaveBeenCalledWith(submitted)
})

let finished = { type: 'finish', url: location.href }

/** Sends the form the way pages do with JavaScript, and lets time pass from then on. */
function sendByScript(name = 'a') {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  type(name, 'x')
  submit({ defaultPrevented: true })
  vi.advanceTimersByTime(0)
}

function touch(target: EventTarget = document.body, isTrusted = true) {
  listeners['pointerdown']?.({ isTrusted, composedPath: () => [target] } as unknown as Event)
}

test('a form the page sends itself is finished once it has gone', () => {
  sendByScript()
  vi.advanceTimersByTime(5000)
  expect(sendMessage).not.toHaveBeenCalledWith(finished)
  document.body.replaceChildren('Thanks')
  vi.advanceTimersByTime(2000)
  expect(sendMessage).toHaveBeenLastCalledWith(finished)
  expect(sendMessage).not.toHaveBeenCalledWith(submitted)
})

test('using the same form again after it was sent starts afresh', () => {
  sendByScript()
  let field = document.querySelector('input')
  if (field) field.value = ''
  vi.advanceTimersByTime(2000)
  expect(sendMessage).toHaveBeenLastCalledWith(finished)
  type('a', 'y')
  expect(sendMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'edit', filled: 1 }))
})

test('a form that goes after you do something else is not taken as sent', () => {
  sendByScript()
  touch()
  document.body.replaceChildren()
  vi.advanceTimersByTime(5000)
  expect(sendMessage).not.toHaveBeenCalledWith(finished)
})

test('a key press is noticed without looking at which key', () => {
  sendByScript()
  let readKey = vi.fn()
  let press = { isTrusted: true, composedPath: () => [document.body] }
  for (let name of ['key', 'code', 'keyCode']) Object.defineProperty(press, name, { get: readKey })
  listeners['keydown']?.(press as unknown as Event)
  document.body.replaceChildren()
  vi.advanceTimersByTime(5000)
  expect(sendMessage).not.toHaveBeenCalledWith(finished)
  expect(readKey).not.toHaveBeenCalled()
})

test('closing the thank-you message right away still counts', () => {
  sendByScript()
  document.body.replaceChildren('Thanks')
  touch()
  expect(sendMessage).toHaveBeenLastCalledWith(finished)
})

test('pressing the send button twice, or a fake press, changes nothing', () => {
  let button = document.createElement('button')
  document.querySelector('form')?.append(button)
  sendByScript()
  submit({ defaultPrevented: true, submitter: button })
  vi.advanceTimersByTime(0)
  touch(button)
  touch(document.body, false)
  document.body.replaceChildren('Thanks')
  vi.advanceTimersByTime(2000)
  expect(sendMessage).toHaveBeenLastCalledWith(finished)
})

test('when the page moves on by itself, the next page settles it', () => {
  sendByScript()
  leave()
  expect(sendMessage.mock.calls.slice(-2)).toEqual([[submitted], [{ type: 'leave' }]])
})

test('when the page moves on after an error, nothing was sent', () => {
  sendByScript()
  let error = Object.assign(document.createElement('p'), { className: 'error' })
  error.textContent = 'Required'
  document.body.append(error)
  leave()
  expect(sendMessage).not.toHaveBeenCalledWith(submitted)
  expect(sendMessage).toHaveBeenLastCalledWith({ type: 'leave' })
})

test('a submit is for the link the form was listed under, even if the address has changed', async () => {
  type('a', 'x')
  history.pushState(null, '', '/sending')
  submit()
  history.back()
  await vi.waitFor(() => {
    expect(sendMessage).toHaveBeenLastCalledWith(submitted)
  })
})

function arrive() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  listeners['DOMContentLoaded']?.(new Event('DOMContentLoaded'))
}

/** jsdom has no record of how the page was loaded. */
function stubLoad(prerendering = false) {
  class Load {
    type = 'navigate'
    responseStatus = 200
    redirectCount = 1
  }
  vi.stubGlobal('PerformanceNavigationTiming', Load)
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([new Load() as unknown as PerformanceEntry])
  Object.assign(document, { prerendering })
}

test('says how a page looks once it has had a moment to settle', () => {
  stubLoad()
  arrive()
  expect(sendMessage).not.toHaveBeenCalled()
  document.body.replaceChildren('Thanks')
  vi.runAllTimers()
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith({
    type: 'arrive',
    url: location.href,
    from: '',
    isEnd: true,
    hasForm: false,
    canReopen: true,
  })
})

test('a form that loads late on the next page is waited for', () => {
  stubLoad()
  document.body.replaceChildren('Your application')
  arrive()
  vi.advanceTimersByTime(2500)
  expect(sendMessage).not.toHaveBeenCalled()
  document.body.replaceChildren(step('c', 'd'))
  vi.advanceTimersByTime(1000)
  expect(sendMessage).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: 'arrive', isEnd: false, hasForm: true }),
  )
})

test('leaving a thank-you page early still says that it looked finished', () => {
  stubLoad()
  document.body.replaceChildren('Thanks')
  arrive()
  vi.advanceTimersByTime(1000)
  leave()
  vi.runAllTimers()
  expect(sendMessage).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ type: 'arrive', isEnd: true }),
  )
})

test('typing before the page has settled tells how it looks first', () => {
  stubLoad()
  arrive()
  type('a', 'x')
  vi.runAllTimers()
  let types = sendMessage.mock.calls.map(([message]) => (message as { type: string }).type)
  expect(types).toEqual(['arrive', 'edit'])
})

test('says when you leave a page with a form, even one you typed nothing in', () => {
  stubLoad()
  arrive()
  vi.runAllTimers()
  leave()
  expect(sendMessage).toHaveBeenLastCalledWith({ type: 'leave' })
})

test('says nothing about a page Chrome loads ahead of time', () => {
  stubLoad(true)
  arrive()
  vi.runAllTimers()
  expect(sendMessage).not.toHaveBeenCalled()
})

test('a form sent right after its page loaded is not settled by that same page', () => {
  stubLoad()
  arrive()
  type('a', 'x')
  submit()
  vi.runAllTimers()
  expect(sendMessage).toHaveBeenLastCalledWith(submitted)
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

/** Fills in fields with no form around them, then clicks a button beside them. */
function clickLoose(text = 'Send', isTrusted = true) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  let main = document.createElement('main')
  main.append(...document.querySelectorAll('input'))
  let button = Object.assign(document.createElement('button'), { textContent: text })
  main.append(button, Object.assign(document.createElement('button'), { textContent: 'Submit' }))
  document.body.replaceChildren(main)
  type('a', 'x')
  touch(button)
  listeners['click']?.({ isTrusted, composedPath: () => [button] } as unknown as Event)
  return main
}

test('fields with no form are finished once you send them and they go', () => {
  let main = clickLoose()
  vi.advanceTimersByTime(5000)
  expect(sendMessage).not.toHaveBeenCalledWith(finished)
  main.replaceChildren('Thanks')
  vi.advanceTimersByTime(2000)
  expect(sendMessage).toHaveBeenLastCalledWith(finished)
})

test('fields with no form are settled by the next page, if there is one', () => {
  clickLoose()
  leave()
  expect(sendMessage.mock.calls.slice(-2)).toEqual([[submitted], [{ type: 'leave' }]])
})

test.each([
  ['Close', true],
  ['Send', false],
])('fields that go after a click on "%s" (real: %s) are not taken as sent', (text, isTrusted) => {
  clickLoose(text, isTrusted).replaceChildren()
  vi.advanceTimersByTime(5000)
  leave()
  expect(sendMessage).not.toHaveBeenCalledWith(finished)
  expect(sendMessage).not.toHaveBeenCalledWith(submitted)
})

test('going to the next step finishes nothing, but the page it opens may', () => {
  clickLoose('Next').replaceChildren('Step 2')
  vi.advanceTimersByTime(5000)
  expect(sendMessage).not.toHaveBeenCalledWith(finished)
  leave()
  expect(sendMessage).toHaveBeenCalledWith(submitted)
})

test('a last check with nothing to fill in is sent too, since it may end a longer form', async () => {
  let form = document.createElement('form')
  form.method = 'post'
  form.append(Object.assign(document.createElement('button'), { textContent: 'Submit application' }))
  document.body.replaceChildren(form)
  navigate(form)
  await vi.waitFor(() => {
    expect(sendMessage).toHaveBeenLastCalledWith({ ...submitted, canReopen: false })
  })
})

/** Presses a button in a form that its page handles itself, then shows something in its place. */
function pressAndShow(text: string, ...next: (Node | string)[]) {
  let form = document.querySelector('form')
  let button = Object.assign(document.createElement('button'), { textContent: text })
  form?.append(button)
  touch(button)
  listeners['click']?.({ isTrusted: true, composedPath: () => [button] } as unknown as Event)
  submit({ defaultPrevented: true, submitter: button })
  document.body.replaceChildren(...next)
}

function step(...names: string[]) {
  let form = document.createElement('form')
  for (let name of names) form.append(Object.assign(document.createElement('input'), { name }))
  return form
}

test('a form with steps on one page is finished only after the last one', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  type('a', 'x')
  type('b', 'x')
  pressAndShow('Continue', step('c', 'd'))
  vi.advanceTimersByTime(5000)
  type('c', 'x')
  expect(sendMessage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'edit', filled: 3 }))

  let check = step()
  check.append(Object.assign(document.createElement('button'), { textContent: 'Submit' }))
  pressAndShow('Continue', check)
  vi.advanceTimersByTime(5000)
  expect(sendMessage).not.toHaveBeenCalledWith(finished)

  pressAndShow('Submit application', 'Thanks')
  vi.advanceTimersByTime(2000)
  expect(sendMessage).toHaveBeenLastCalledWith(finished)
})

test('a "Continue" button never finishes a form by itself', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  type('a', 'x')
  pressAndShow('Continue', 'A step it does not recognise')
  vi.advanceTimersByTime(5000)
  expect(sendMessage).not.toHaveBeenCalledWith(finished)
})

/** Changes the address the way apps do, without loading a page. */
function go(path: string) {
  history.pushState(null, '', path)
  listeners['currententrychange']?.(new Event('currententrychange'))
}

function press(text: string, submits = true) {
  let button = Object.assign(document.createElement('button'), { textContent: text })
  document.querySelector('form')?.append(button)
  touch(button)
  listeners['click']?.({ isTrusted: true, composedPath: () => [button] } as unknown as Event)
  if (submits) submit({ defaultPrevented: true, submitter: button })
}

/** Fills in a form in an app that has an address for each of its pages. */
function startInApp() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  go('/apply/1')
  touch()
  type('a', 'x')
  type('b', 'x')
  sendMessage.mockClear()
}

function sent() {
  return sendMessage.mock.calls.map(([message]) => message)
}

let at = (path: string) => new URL(path, location.origin).href
let nextStep: unknown[] = [
  expect.objectContaining({ type: 'submit', url: at('/apply/1'), canReopen: true }),
  { type: 'leave' },
  expect.objectContaining({ type: 'arrive', url: at('/apply/2'), from: location.origin, isEnd: false, hasForm: true }),
]

test('a form is left once an app shows another page instead', () => {
  startInApp()
  touch()
  go('/home')
  document.body.replaceChildren('Home')
  vi.advanceTimersByTime(60_000)
  expect(sent()).toEqual([{ type: 'leave' }])
})

test('a form is still there if only its address changes', () => {
  startInApp()
  go('/apply/draft-7')
  vi.advanceTimersByTime(60_000)
  type('b', '')
  expect(sent()).toEqual([
    expect.objectContaining({ type: 'edit', url: at('/apply/1'), filled: 1 }),
  ])
})

test('an address that differs only in what is never saved is still the same page', () => {
  startInApp()
  go('/apply/1?sent=yes#top')
  document.body.replaceChildren('Saving')
  vi.advanceTimersByTime(5000)
  expect(sent()).toEqual([])
})

test.each([
  ['Continue', true],
  ['Weiter', false],
])('after "%s" (submits: %s), a form at a new address is the next step', (text, submits) => {
  startInApp()
  press(text, submits)
  go('/apply/2')
  // Some apps draw the next page a little after they change the address.
  vi.advanceTimersByTime(3000)
  expect(sent()).toEqual([])
  document.body.replaceChildren(step('c', 'd'))
  vi.advanceTimersByTime(3000)
  expect(sent()).toEqual(nextStep)
  type('c', 'x')
  expect(sent().at(-1)).toMatchObject({ type: 'edit', url: at('/apply/2'), filled: 1 })
})

test('typing in the next step right away counts there, not in the step before', () => {
  startInApp()
  press('Continue')
  document.body.replaceChildren(step('c', 'd'))
  go('/apply/2')
  touch()
  type('c', 'x')
  expect(sent()).toEqual([
    ...nextStep,
    expect.objectContaining({ type: 'edit', url: at('/apply/2'), filled: 1 }),
  ])
})

test('steps that stay in one form are counted apart when each has its own address', () => {
  startInApp()
  press('Continue')
  document.querySelector('form')?.replaceChildren(...step('c', 'd').children)
  go('/apply/2')
  touch()
  type('c', 'x')
  expect(sent().at(-1)).toMatchObject({ type: 'edit', url: at('/apply/2'), filled: 1 })
})

test('after "Continue", a page in the app with nothing left to do is the end', () => {
  startInApp()
  press('Continue')
  document.body.replaceChildren('Thanks')
  go('/thanks')
  vi.advanceTimersByTime(10_000)
  expect(sent()).toHaveLength(3)
  expect(sent().at(-1)).toMatchObject({ type: 'arrive', url: at('/thanks'), isEnd: true })
})

test('a form that was sent is finished if the app then goes to a thank-you page', () => {
  startInApp()
  press('Send')
  document.body.replaceChildren('Thanks')
  go('/thanks')
  vi.advanceTimersByTime(60_000)
  expect(sent()).toEqual([{ type: 'finish', url: at('/apply/1') }])
})

test('a button that says nothing about sending never finishes a form', () => {
  startInApp()
  press('Weiter', false)
  document.body.replaceChildren('Home')
  go('/home')
  vi.advanceTimersByTime(10_000)
  expect(sent()).toContainEqual({ type: 'leave' })
  expect(sent()).not.toContainEqual(expect.objectContaining({ type: 'arrive', isEnd: true }))
})

test('going somewhere else while the next step loads does not finish a form', () => {
  startInApp()
  press('Continue')
  document.body.replaceChildren()
  go('/apply/2')
  vi.advanceTimersByTime(4000)
  touch()
  go('/home')
  document.body.replaceChildren('Home')
  vi.advanceTimersByTime(10_000)
  expect(sent()).toContainEqual({ type: 'leave' })
  expect(sent()).not.toContainEqual(expect.objectContaining({ isEnd: true }))
})

test('going on from a thank-you page early still counts as finished', () => {
  startInApp()
  press('Continue')
  document.body.replaceChildren('Thanks')
  go('/thanks')
  vi.advanceTimersByTime(3000)
  touch()
  go('/home')
  expect(sent().at(-1)).toMatchObject({ type: 'arrive', url: at('/thanks'), isEnd: true })
})

test('closing the tab while the next step loads leaves the form', () => {
  startInApp()
  press('Continue')
  document.body.replaceChildren()
  go('/apply/2')
  vi.advanceTimersByTime(4000)
  leave()
  expect(sent()).toEqual([{ type: 'leave' }])
})

test('a step you typed nothing in is left too', () => {
  startInApp()
  press('Continue')
  document.body.replaceChildren(step('c', 'd'))
  go('/apply/2')
  vi.advanceTimersByTime(5000)
  sendMessage.mockClear()
  touch()
  go('/home')
  document.body.replaceChildren('Home')
  vi.advanceTimersByTime(5000)
  expect(sent()).toEqual([{ type: 'leave' }])
})

/** Something a frame of this page has said, as the service worker passes it on. */
function hear(type: 'edit' | 'submit' | 'finish' | 'arrive', changes: object = {}) {
  let note = { type, url: 'https://jobs.example/1', tab: 3, at: Date.now(), ...changes }
  tellPage?.(note as Note)
}

let formAppears = { from: 'https://apply.example', isEnd: false, hasForm: true, canReopen: false }

test('a form in a frame is listed under the page around it', () => {
  hear('edit', { filled: 1, title: 'Frame' })
  expect(sendMessage).not.toHaveBeenCalled()
  hear('edit', { filled: 2, title: 'Frame' })
  expect(sent()).toEqual([{ type: 'edit', url: location.href, title: 'Apply', filled: 2 }])
  leave()
  expect(sent().at(-1)).toEqual({ type: 'leave' })
})

test('a page with forms inside and outside a frame reports the one furthest along', () => {
  type('a', 'x')
  hear('edit', { filled: 3 })
  type('b', 'x')
  expect(sent().map((message) => (message as { filled: number }).filled)).toEqual([1, 3])
})

test('a form finished in a frame finishes the page, unless another form is further along', () => {
  hear('edit', { filled: 3 })
  type('a', 'x')
  hear('finish')
  expect(sent().at(-1)).toEqual({ type: 'finish', url: location.href })

  sendMessage.mockClear()
  type('a', 'x')
  type('b', 'x')
  hear('edit', { filled: 2 })
  hear('finish')
  expect(sent()).not.toContainEqual({ type: 'finish', url: location.href })
})

test('sending a short form does not finish a longer one in a frame', () => {
  sendByScript()
  hear('edit', { filled: 3 })
  touch()
  submit({ defaultPrevented: true })
  document.body.replaceChildren('Thanks')
  vi.advanceTimersByTime(5000)
  expect(sent()).not.toContainEqual(expect.objectContaining({ type: 'finish' }))
})

test('a page is a checkout, and not tracked, once a frame in it asks for a card', () => {
  type('a', 'x')
  type('b', 'x')
  tellPage?.({ type: 'payment' })
  expect(sent().at(-1)).toMatchObject({ type: 'edit', filled: 0 })
  sendMessage.mockClear()
  type('a', '')
  type('a', 'y')
  hear('edit', { filled: 2 })
  expect(sendMessage).not.toHaveBeenCalled()
})

test('an address in a frame is not tracked if the page around it asks for a card', () => {
  let card = Object.assign(document.createElement('input'), { name: 'cardNumber' })
  document.body.append(card)
  hear('edit', { filled: 3 })
  expect(sendMessage).not.toHaveBeenCalled()
})

test('a next page is not the end if a frame in it shows a form', () => {
  stubLoad()
  document.body.replaceChildren(document.createElement('iframe'), 'Your application')
  arrive()
  vi.advanceTimersByTime(1000)
  hear('arrive', formAppears)
  vi.advanceTimersByTime(5000)
  expect(sent()).toEqual([expect.objectContaining({ type: 'arrive', isEnd: false, hasForm: true })])
})

test('a form in a frame is left once an app shows another page around it', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  let frame = Object.assign(document.createElement('iframe'), { tabIndex: 0 })
  document.body.replaceChildren(frame)
  frame.focus()
  hear('edit', { filled: 2 })
  sendMessage.mockClear()
  go('/elsewhere')
  vi.advanceTimersByTime(5000)
  expect(sent()).toEqual([])
  frame.remove()
  vi.advanceTimersByTime(3000)
  expect(sent()).toEqual([{ type: 'leave' }])
})

/** Starts the script again as it runs in a frame. */
async function startInFrame() {
  vi.resetModules()
  vi.stubGlobal('parent', {})
  Object.defineProperty(location, 'ancestorOrigins', { configurable: true, value: ['https://careers.example'] })
  tellPage = undefined
  await import('./index')
}

test('a frame says what happens in it, but leaves going away to the page around it', async () => {
  await startInFrame()
  expect(tellPage).toBeUndefined()
  type('a', 'SECRET')
  leave()
  expect(sent()).toEqual([expect.objectContaining({ type: 'edit', filled: 1 })])
})

test('a frame says how it looks only if it shows a form or follows another page', async () => {
  await startInFrame()
  stubLoad()
  document.body.replaceChildren('An advert')
  arrive()
  vi.advanceTimersByTime(5000)
  expect(sendMessage).not.toHaveBeenCalled()

  document.body.replaceChildren(step('a', 'b'))
  arrive()
  vi.advanceTimersByTime(5000)
  expect(sent()).toEqual([expect.objectContaining({ type: 'arrive', hasForm: true })])

  sendMessage.mockClear()
  document.body.replaceChildren('Thanks')
  Object.assign(navigation, { activation: { from: { id: 'visit-1' } } })
  arrive()
  vi.advanceTimersByTime(5000)
  expect(sent()).toEqual([expect.objectContaining({ type: 'arrive', visit: 'visit-1', isEnd: true })])
})

test('a frame that asks for a card says only that, and only once', async () => {
  await startInFrame()
  stubLoad()
  let card = document.createElement('form')
  card.append(Object.assign(document.createElement('input'), { name: 'cardNumber' }))
  document.body.replaceChildren(card)
  arrive()
  vi.advanceTimersByTime(5000)
  type('cardNumber', '4242')
  type('cardNumber', '42424')
  expect(sent()).toEqual([{ type: 'payment' }])
})

test('a sandboxed frame says nothing, because its site is unknown', async () => {
  await startInFrame()
  vi.stubGlobal('origin', 'null')
  type('a', 'x')
  expect(sendMessage).not.toHaveBeenCalled()
})
