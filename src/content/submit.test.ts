import { expect, test } from 'vitest'
import { canReopen, closesDialog, formOf, sendsItself } from './submit'
import { isButton } from './forms'

function show(html: string) {
  let page = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...page.body.childNodes)
}

function parts(html: string) {
  show(html)
  let form = document.querySelector('form')
  if (!form) throw new Error('No form')
  return { form, button: document.querySelector('button') }
}

test.each([
  ['a plain form', '<form method="post"><button></button></form>', false],
  ['a form in a dialog', '<form method="Dialog"></form>', true],
  ['a button that cancels', '<form><button formmethod="dialog"></button></form>', true],
  ['a field named like a form setting', '<form><input name="method" value="dialog"></form>', false],
])('%s closes a dialog: %s', (_, html, expected) => {
  let { form, button } = parts(html)
  expect(closesDialog(form, button)).toBe(expected)
})

test.each([
  ['no method', '<form><button></button></form>', true],
  ['a posted form', '<form method="POST"><button></button></form>', false],
  ['a button that posts', '<form><button formmethod="post"></button></form>', false],
])('the answer to %s can be opened again: %s', (_, html, expected) => {
  let { form, button } = parts(html)
  expect(canReopen(form, button)).toBe(expected)
  // Chrome names the form itself after `form.submit()`.
  expect(canReopen(form, form)).toBe(attributeOf(form) !== 'post')
})

function attributeOf(form: HTMLFormElement) {
  return form.getAttribute('method')?.toLowerCase()
}

test('finds the form that a page change came from', () => {
  let { form, button } = parts('<form id="f"></form><button form="f"></button><a href="/"></a>')
  expect(formOf(form)).toBe(form)
  expect(formOf(button)).toBe(form)
  expect(formOf(document.querySelector('a'))).toBeNull()
  expect(formOf(null)).toBeNull()
})

test.each([
  ['a button with no form', '<button><b>Send</b></button>', true],
  ['a drawn button', '<div role="button"><b>Send</b></div>', true],
  ['a plain button in a form', '<form><button type="button"><b>Send</b></button></form>', true],
  // This one gives a submit event.
  ['a submit button in a form', '<form><button><b>Send</b></button></form>', false],
  ['a button to the next step', '<button><b>Continue</b></button>', true],
  ['a button that does something else', '<button><b>Close</b></button>', false],
  ['text', '<p><b>Send</b></p>', false],
])('a click on %s sends its form: %s', (_, html, expected) => {
  show(html)
  let path = [document.querySelector('b'), document.querySelector('b')?.parentElement, document]
  let button = path.find(isButton)
  expect(button !== undefined && sendsItself(button)).toBe(expected)
})
