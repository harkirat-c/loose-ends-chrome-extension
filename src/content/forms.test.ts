import { expect, test } from 'vitest'
import { formKind, saysSend } from './forms'

let name = '<input name="name">'
let email = '<input name="email" type="email">'
let phone = '<input name="phone" type="tel">'
let password = '<input type="password">'
let remember = '<input type="checkbox" name="remember">'

function kind(fields: string, attributes = '') {
  let html = `<form ${attributes}>${fields}</form>`
  let page = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...page.body.childNodes)
  let form = document.querySelector('form')
  if (!form) throw new Error('The test HTML has no form')
  return formKind(form)
}

test.each([
  ['a contact form', name + email],
  ['a form with a "Find out more" button', name + email + '<button>Find out more</button>'],
  ['a form with choices', email + '<select name="topic"></select>'],
  ['a long sign-up', name + email + phone + password],
  ['a sign-up marked for autofill', name + email + '<input autocomplete="new-password">'],
  ['a sign-up with a repeated password', name + email + password + password],
  ['a sign-up named by its button', name + email + password + '<button>Create account</button>'],
  [
    'a sign-up that also offers logging in',
    name + email + password + '<button>Join</button><button type="button">Log in</button>',
  ],
  ['a long form with a search box', name + email + phone + '<input type="search">'],
])('tracks %s', (_, fields) => {
  expect(kind(fields)).toBe('trackable')
})

test('tracks a sign-up named by its address', () => {
  expect(kind(name + email + password, 'action="/users/sign_up"')).toBe('trackable')
})

test('counts fields placed outside the form that belong to it', () => {
  let page = new DOMParser().parseFromString(
    `<form id="f">${name}</form><input form="f">`,
    'text/html',
  )
  document.body.replaceChildren(...page.body.childNodes)
  let form = document.querySelector('form')
  expect(form && formKind(form)).toBe('trackable')
})

test.each([
  ['email and password', email + password],
  ['a remember me box', email + password + remember],
  ['an organisation field', name + email + password],
  ['email first, password later', email + remember + '<button>Sign in</button>'],
  ['a username marked for autofill', '<input autocomplete="username webauthn">' + remember],
  ['a current password in a longer form', name + email + phone + '<input autocomplete="current-password">'],
  ['extra fields and a login button', name + email + phone + password + '<button>Log in</button>'],
  [
    'a login that claims a new password to block autofill',
    email + remember + '<input autocomplete="new-password"><input type="submit" value="Log in">',
  ],
])('skips a login with %s', (_, fields) => {
  expect(kind(fields)).toBe('login')
})

test('skips a login named only by its address', () => {
  expect(kind(email + remember, 'action="/session/logIn?next=/register"')).toBe('login')
})

test.each([
  ['a card field', name + email + '<input autocomplete="cc-number">'],
  ['a button run by JavaScript', name + email + '<button type="button">Place order</button>'],
  ['a card inside an iframe', name + email + '<iframe></iframe><button>Pay $20</button>'],
])('skips a payment with %s', (_, fields) => {
  expect(kind(fields)).toBe('payment')
})

test.each([
  ['one box', name + email + '<input autocomplete="one-time-code">'],
  ['a box per digit', '<input maxlength="1">'.repeat(6)],
])('skips a code form with %s', (_, fields) => {
  expect(kind(fields)).toBe('code')
})

test.each([
  ['a search box and filters', '<input type="search"><select></select><select></select>'],
  ['a search box and a place', '<input name="q">' + name + remember],
  ['a search button', name + email + phone + '<button>Search flights</button>'],
])('skips a search with %s', (_, fields) => {
  expect(kind(fields)).toBe('search')
})

test.each([
  ['no fields', ''],
  ['one comment box', '<textarea name="comment"></textarea>'],
  ['one question with several choices', '<input type="radio" name="a">'.repeat(3)],
  ['fields that cannot be filled in', name + '<input type="hidden"><input readonly>'],
])('is too short with %s', (_, fields) => {
  expect(kind(fields)).toBe('short')
})

test('fields named like form properties do not break it', () => {
  expect(kind('<input name="elements"><input name="id"><input name="action">')).toBe('trackable')
})

function looseKind(html: string) {
  let page = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...page.body.childNodes)
  return formKind(document.body)
}

test.each([
  ['with a button that sends them', '<button>Submit</button>', 'trackable'],
  ['with a drawn button', '<div role="button">Create account</div>', 'trackable'],
  ['with a button to the next step', '<button type="button">Next</button>', 'trackable'],
  ['with no button', '', 'widget'],
  ['that filter a list', '<button>Apply filters</button><button>Next page</button>', 'widget'],
  ['that search', '<button>Reset</button><button>Search</button>', 'search'],
  ['that pay', '<button>Send</button><button type="button">Pay now</button>', 'payment'],
  ['that log in', '<input type="password"><button>Log in</button><button>Sign up</button>', 'login'],
  ['beside a form with a button', '<form><button>Send</button></form>', 'widget'],
])('fields outside a form %s', (_, html, expected) => {
  expect(looseKind(name + email + html)).toBe(expected)
})

test('one field outside a form is too short', () => {
  expect(looseKind(name + '<button>Send</button>')).toBe('short')
})

test.each([
  ['Submit application', true],
  ['Save', true],
  ['Save and continue', false],
  ['Save for later', false],
  ['Cancel request', false],
  ['Resend', false],
  ['Menu', false],
])('a button that says "%s" sends its form: %s', (text, expected) => {
  expect(saysSend(text)).toBe(expected)
})
