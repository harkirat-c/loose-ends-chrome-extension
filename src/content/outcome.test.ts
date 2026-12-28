import { beforeEach, expect, test, vi } from 'vitest'
import { cameFrom, looksFinished } from './outcome'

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

test('knows the site you came from, even if that site hides it from other pages', () => {
  vi.stubGlobal('navigation', { activation: { from: {} } })
  expect(cameFrom()).toBe(location.origin)
  vi.stubGlobal('navigation', { activation: { from: null } })
  expect(cameFrom()).toBe('')
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('https://a.example/apply?name=Jane')
  expect(cameFrom()).toBe('https://a.example')
})
