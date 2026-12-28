import { beforeEach, expect, test, vi } from 'vitest'
import { cameFrom, hasForm, looksFinished } from './outcome'

let load = { type: 'navigate', responseStatus: 200 } as const

function show(html: string) {
  let page = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...page.body.childNodes)
}

beforeEach(() => {
  // jsdom has no layout, so a hidden form is one with the `hidden` attribute.
  Object.assign(Element.prototype, {
    checkVisibility(this: Element) {
      return !this.closest('[hidden]')
    },
  })
})

test.each([
  ['a thank-you page', '<h1>Thanks</h1>', true],
  ['a page with a search box', '<form role="search"><input name="q"></form>', true],
  ['a page with a one-field newsletter form', '<form><input name="email"></form>', true],
  ['a page with a hidden login', '<div hidden><form><input name="u"><input type="password"></form></div>', true],
  ['the same form, or its next step', '<form><input name="a"><input name="b"></form>', false],
  ['a login', '<form><input name="user"><input type="password"></form>', false],
  ['a payment', '<form><input autocomplete="cc-number"></form>', false],
  ['a code', '<form><input autocomplete="one-time-code"></form>', false],
])('%s looks finished: %s', (_, html, expected) => {
  show(html)
  expect(looksFinished(load)).toBe(expected)
})

test.each([
  [200, true],
  [201, true],
  [304, true],
  [400, false],
  [422, false],
  [500, false],
  // Chrome doesn't know what the server said.
  [0, false],
])('a page with status %i looks finished: %s', (responseStatus, expected) => {
  show('<h1>Hello</h1>')
  expect(looksFinished({ ...load, responseStatus })).toBe(expected)
})

test.each(['reload', 'back_forward'] as const)('a %s is not an answer', (type) => {
  show('<h1>Thanks</h1>')
  expect(looksFinished({ ...load, type })).toBe(false)
})

test.each([
  ['a field marked as wrong', '<input aria-invalid="true">'],
  ['an error message', '<p class="form-errors">Bitte E-Mail angeben</p>'],
  ['a Bootstrap error', '<div class="alert alert-danger">No puede ser</div>'],
  ['an error heading', '<h1>Something went wrong</h1>'],
  ['a session that ran out', '<h1>Your session has expired</h1>'],
])('a page with %s does not look finished', (_, html) => {
  show(html)
  expect(looksFinished(load)).toBe(false)
})

test.each([
  ['a success message in an alert', '<div role="alert" class="alert alert-success">Sent</div>'],
  ['an empty place for errors', '<p class="error"> </p>'],
  ['a hidden error', '<p class="error" hidden>Required</p>'],
  ['a red button', '<button class="btn btn-danger">Delete my account</button>'],
  ['a whole page inside an error handler', `<div class="error-boundary">${'Thanks. '.repeat(100)}</div>`],
  ['the word error in its text', '<p>Tell us if you spot an error.</p>'],
])('a page with %s still looks finished', (_, html) => {
  show(html)
  expect(looksFinished(load)).toBe(true)
})

test('a page titled as an error does not look finished', () => {
  show('<p>Hello</p>')
  document.title = 'Error 1020'
  expect(looksFinished(load)).toBe(false)
  document.title = ''
})

test('knows whether a page shows a form to fill in', () => {
  show('<form><input name="a"><input name="b"></form>')
  expect(hasForm()).toBe(true)
  show('<form hidden><input name="a"><input name="b"></form>')
  expect(hasForm()).toBe(false)
  show('<form><input name="user"><input type="password"></form>')
  expect(hasForm()).toBe(false)
})

test('knows which visit and site led here, without the rest of the address', () => {
  vi.stubGlobal('navigation', { activation: { from: { id: 'visit-1' } } })
  expect(cameFrom()).toEqual({ from: '', visit: 'visit-1' })
  vi.stubGlobal('navigation', { activation: { from: null } })
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://a.example/apply?name=Jane')
  expect(cameFrom()).toEqual({ from: 'https://a.example', visit: undefined })
})
