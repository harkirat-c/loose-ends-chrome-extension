import { expect, test } from 'vitest'
import { fieldKind, isField } from './fields'

function kind(html: string) {
  let page = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...page.body.childNodes)
  let field = document.querySelector('input, select, textarea')
  if (!isField(field)) throw new Error('The test HTML has no field')
  return fieldKind(field)
}

test.each([
  '<input>',
  '<input type="email" name="email">',
  '<input type="made-up">',
  '<input type="date" name="passport_expiry">',
  '<input type="file" name="cv">',
  '<input type="checkbox" name="terms">',
  '<input type="radio" name="size">',
  '<select name="country"></select>',
  '<textarea name="message"></textarea>',
])('ordinary: %s', (html) => {
  expect(kind(html)).toBe('ordinary')
})

test.each([
  '<input type="password">',
  '<input autocomplete="current-password">',
  '<input autocomplete="section-a NEW-PASSWORD webauthn">',
  // "Show password" buttons switch the type to text.
  '<input type="text" name="userPassword">',
  '<label>Choose a password <input></label>',
])('password: %s', (html) => {
  expect(kind(html)).toBe('password')
})

test.each([
  '<input autocomplete="cc-number">',
  '<input autocomplete="billing cc-exp">',
  '<select autocomplete="cc-exp-month"></select>',
  '<input name="cardNumber">',
  '<input id="cardnumber">',
  '<input type="password" name="cvv">',
  '<input placeholder="Card number">',
  '<input aria-label="Name on card">',
  '<label for="x">Card expiry</label><input id="x">',
  '<span id="hint">IBAN</span><input aria-labelledby="hint">',
])('payment: %s', (html) => {
  expect(kind(html)).toBe('payment')
})

test.each([
  '<input autocomplete="one-time-code">',
  '<input name="otp">',
  '<input name="otp_1">',
  '<input type="tel" id="verificationCode">',
  '<label>Security code <input></label>',
  '<input type="password" name="pin">',
])('code: %s', (html) => {
  expect(kind(html)).toBe('code')
})

test.each([
  '<input type="search">',
  '<input name="q">',
  '<textarea name="q"></textarea>',
  '<input role="searchbox">',
  '<input placeholder="Search products">',
  '<form role="search"><input name="term"></form>',
  '<search><input name="term"></search>',
])('search: %s', (html) => {
  expect(kind(html)).toBe('search')
})

test.each([
  '<input type="hidden">',
  '<input type="submit">',
  '<input type="button">',
  '<input type="reset">',
  '<input type="image">',
  '<input disabled>',
  '<fieldset disabled><input></fieldset>',
  '<input readonly>',
  '<textarea readonly></textarea>',
])('ignored: %s', (html) => {
  expect(kind(html)).toBe('ignored')
})

test.each([
  ['a postcode', '<input name="postcode">'],
  ['a discount code', '<label>Discount code <input></label>'],
  ['an Indian postal PIN code', '<label>PIN code <input></label>'],
  ['a health card', '<label>Health card number <input></label>'],
  ['an ID card', '<input name="idCardNumber">'],
  ['a gift card message', '<input name="giftCardMessage">'],
  ['a word that contains a hint', '<input name="shipping">'],
  ['a password mentioned beside a checkbox', '<label><input type="checkbox"> Show password</label>'],
  ['a password mentioned in a long answer', '<label>Password problem <textarea></textarea></label>'],
  ['a job search question', '<label>How is your job search going? <input name="status"></label>'],
])('does not mistake %s for something sensitive', (_, html) => {
  expect(kind(html)).toBe('ordinary')
})

// Some logins keep the password read-only until it is clicked, to block autofill.
test.each([
  ['password', '<input type="password" readonly>'],
  ['payment', '<input autocomplete="cc-number" disabled>'],
])('a locked %s field is still recognised', (expected, html) => {
  expect(kind(html)).toBe(expected)
})

test('only form controls are fields', () => {
  expect(isField(document.createElement('div'))).toBe(false)
  expect(isField(null)).toBe(false)
})

test('a field already removed from the page can still be classified', () => {
  let wrapper = document.createElement('div')
  let field = document.createElement('input')
  field.setAttribute('aria-labelledby', 'gone')
  wrapper.append(field)
  expect(fieldKind(field)).toBe('ordinary')
})
