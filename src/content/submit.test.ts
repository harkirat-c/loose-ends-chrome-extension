import { expect, test } from 'vitest'
import { closesDialog, formOf } from './submit'

function parts(html: string) {
  let page = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...page.body.childNodes)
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

test('finds the form that a page change came from', () => {
  let { form, button } = parts('<form id="f"></form><button form="f"></button><a href="/"></a>')
  expect(formOf(form)).toBe(form)
  expect(formOf(button)).toBe(form)
  expect(formOf(document.querySelector('a'))).toBeNull()
  expect(formOf(null)).toBeNull()
})
