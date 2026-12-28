import { beforeEach, expect, test, vi } from 'vitest'
import { cameFrom, hasForm, isOnlyStep, lookOf, looksFinished, watchLook } from './outcome'

let load = { type: 'navigate', responseStatus: 200 } as const

function show(html: string, parent: Element = document.body) {
  let page = new DOMParser().parseFromString(html, 'text/html')
  parent.replaceChildren(...page.body.childNodes)
}

beforeEach(() => {
  // jsdom has no layout, so a hidden form is one with the `hidden` attribute.
  Object.assign(Element.prototype, {
    checkVisibility(this: Element) {
      return !this.closest('[hidden]')
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'innerText', {
    configurable: true,
    get(this: HTMLElement) {
      return this.textContent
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

let contact = '<form><input name="a"><input name="b"></form>'

/** Shows a form with two answers, and gives back a way to see if it looks sent. */
function sendForm(rest = '') {
  show(contact + rest)
  let form = document.querySelector('form')
  if (!form) throw new Error('No form')
  let answers = { count: 2 }
  return { form, answers, looksSent: watchLook(form, () => answers.count) }
}

test('a form the page sends looks sent once it goes, hides or empties', () => {
  let { form, looksSent } = sendForm()
  expect(looksSent()).toBe(false)
  form.replaceWith('Thanks')
  expect(looksSent()).toBe(true)

  let hidden = sendForm()
  hidden.form.hidden = true
  expect(hidden.looksSent()).toBe(true)

  let emptied = sendForm()
  emptied.answers.count = 0
  expect(emptied.looksSent()).toBe(true)
})

test('a form that was empty all along does not look sent', () => {
  show(contact)
  let form = document.forms[0]
  expect(form && watchLook(form, () => 0)()).toBe(false)
})

test.each([
  ['an error', '<p class="error">Try later</p>'],
  ['a spinner', '<div class="Spinner"></div>'],
  ['a busy page', '<main aria-busy="true"></main>'],
  ['the same form drawn again', contact],
  ['a payment', '<form><input autocomplete="cc-number"></form>'],
])('a form that went does not look sent while the page shows %s', (_, html) => {
  let { looksSent } = sendForm()
  show(html)
  expect(looksSent()).toBe(false)
})

test('forms that were on the page all along do not matter', () => {
  let { form, looksSent } = sendForm('<form><input name="user"><input type="password"></form>')
  form.remove()
  expect(looksSent()).toBe(true)
})

let fields = '<input name="a"><input name="b">'

/** Like `sendForm`, for fields in a `<main>` with no form around them. */
function sendLoose() {
  show(`<main>${fields}<button>Send</button></main>`)
  let main = document.querySelector('main') ?? document.body
  let first = main.querySelector('input')
  let looksSent = watchLook(main, () => (first?.isConnected ? 1 : 0))
  return { main, looksSent }
}

test('fields with no form look sent once they go or hide, though the page around them stays', () => {
  let { main, looksSent } = sendLoose()
  expect(looksSent()).toBe(false)
  show('<p>Thanks</p><input name="newsletter"><button>Join</button>', main)
  expect(looksSent()).toBe(true)

  let hidden = sendLoose()
  for (let part of hidden.main.children) part.toggleAttribute('hidden', true)
  expect(hidden.looksSent()).toBe(true)
})

test.each([
  ['a next step', fields + '<button>Finish</button>'],
  ['fields with a button it does not know', fields + '<button>Weiter</button>'],
  ['an error', '<p class="error">Try later</p>'],
])('fields with no form do not look sent if %s takes their place', (_, html) => {
  let { main, looksSent } = sendLoose()
  show(html, main)
  expect(looksSent()).toBe(false)
})

test('fields a last step had already hidden are not taken as sent', () => {
  show(`<main><div hidden>${fields}</div><button>Send</button></main>`)
  let main = document.querySelector('main') ?? document.body
  expect(watchLook(main, () => 2)()).toBe(false)
})

test('a page with fields to fill in but no form does not look finished', () => {
  show(`<main>${fields}<button>Send</button></main>`)
  expect(looksFinished(load)).toBe(false)
  expect(hasForm()).toBe(true)
  show(`<header>${fields}</header><h1>Thanks</h1>`)
  expect(looksFinished(load)).toBe(true)
})

let answers = '<input type="hidden" name="a" value="x">'

test.each([
  ['a last check of your answers', `<form>${answers}<button>Submit application</button></form>`],
  ['one question of many', '<form><input name="a"><button>Continue</button></form>'],
  ['a last check with no form', '<main><p>Jane</p><button>Confirm and send</button></main>'],
  ['a step with its buttons in a footer', '<form><footer><button>Next</button></footer></form>'],
])('%s is a step, not the end', (_, html) => {
  show(html)
  expect(looksFinished(load)).toBe(false)
  expect(hasForm()).toBe(true)
})

test.each([
  ['a newsletter', '<form><input name="email"><button>Subscribe</button></form>'],
  ['a newsletter in the footer', '<footer><form><input name="e"><button>Send</button></form></footer>'],
  ['a way to log out', '<form><button>Log out</button></form>'],
  ['a way to start another', '<form><button>Submit another response</button></form>'],
  ['a way back to the shop', '<form><button>Continue shopping</button></form>'],
  ['a slideshow', '<main><button>Next</button></main>'],
  ['a hidden step', '<div hidden><form><button>Submit</button></form></div>'],
])('a thank-you page with %s still looks finished', (_, html) => {
  show(html)
  expect(looksFinished(load)).toBe(true)
  expect(hasForm()).toBe(false)
})

test('a step is only taken for a listed form if the page has no other', () => {
  let step = '<form><input name="a"><button>Send</button></form>'
  show(step)
  let isOnly = () => isOnlyStep(document.forms[0] ?? document.body)
  expect(isOnly()).toBe(true)
  show(step + contact)
  expect(isOnly()).toBe(false)
  show(contact)
  expect(isOnly()).toBe(false)
})

test('a step with no form and no fields never looks sent by itself', () => {
  show('<main><button>Submit</button></main>')
  let main = document.querySelector('main') ?? document.body
  let looksSent = watchLook(main, () => 0)
  show('Thanks', main)
  expect(looksSent()).toBe(false)
})

test.each([
  ['a last check of your answers', `<form>${answers}<button>Submit application</button></form>`],
  ['one more question', '<form><input name="c"><button>Next</button></form>'],
  ['a last check with no form', '<main><button>Submit</button></main>'],
])('a form that gives way to %s does not look sent', (_, html) => {
  let { looksSent } = sendForm()
  show(html)
  expect(looksSent()).toBe(false)
})

test('fields with no form that give way to a last check do not look sent', () => {
  let { main, looksSent } = sendLoose()
  show('<p>Jane</p><button>Submit</button>', main)
  expect(looksSent()).toBe(false)
})

test('a form whose steps were all there from the start does not look sent at the first', () => {
  let { form, looksSent } = sendForm('<div hidden><form><button>Submit</button></form></div>')
  form.hidden = true
  document.querySelector('div')?.removeAttribute('hidden')
  expect(looksSent()).toBe(false)
})

test('a form that stays but holds nothing any more looks sent', () => {
  let { form, looksSent } = sendForm()
  show('<p>Thanks</p>', form)
  expect(looksSent()).toBe(true)
})

test('a last check with no form looks sent once its button goes', () => {
  show('<main><p>Jane</p><button>Submit</button><a href="/">Home</a></main>')
  let main = document.querySelector('main') ?? document.body
  let looksSent = watchLook(main, () => 0, document.querySelector('button'))
  expect(looksSent()).toBe(false)
  show('<p>Thanks</p><a href="/">Home</a>', main)
  expect(looksSent()).toBe(true)
})

test.each([
  ['a thank-you page', 'finished', '<h1>Thanks</h1>'],
  ['a spinner', 'loading', '<h1>Your application</h1><div class="spinner"></div>'],
  ['nothing yet', 'loading', '<div id="root"></div>'],
  ['a form beside a spinner', 'unfinished', `${contact}<div class="spinner"></div>`],
  ['a picture that loads late', 'finished', '<h1>Thanks</h1><img class="lazyloading">'],
])('a page with %s looks %s', (_, expected, html) => {
  show(html)
  expect(lookOf(load)).toBe(expected)
})

test('a picture or data file opened by itself has no body, and is no cause for an error', () => {
  let { body } = document
  body.remove()
  try {
    expect(lookOf(load)).toBe('loading')
  } finally {
    document.documentElement.append(body)
  }
})
