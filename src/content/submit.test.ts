import { afterEach, expect, test } from 'vitest'
import { closesDialog, opensHere } from './submit'

function parts(html: string) {
  let page = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...page.body.childNodes)
  let form = document.querySelector('form')
  if (!form) throw new Error('No form')
  return { form, button: document.querySelector('button') }
}

afterEach(() => {
  document.head.replaceChildren()
})

test.each([
  ['a plain form', '<form></form>', true],
  ['a form that posts to another site', '<form method="post" action="https://a.example/"></form>', true],
  ['a form for the whole tab', '<form target="_TOP"></form>', true],
  ['a form that opens a new tab', '<form target="_blank"></form>', false],
  ['a form that answers in a frame', '<form target="result"></form>', false],
  ['a form that writes an email', '<form action="mailto:a@a.example"></form>', false],
  ['a form that runs a script', '<form action="javascript:save()"></form>', false],
  ['a button that opens a new tab', '<form><button formtarget="_blank"></button></form>', false],
  ['a button that stays here', '<form target="_blank"><button formtarget="_self"></button></form>', true],
  ['fields named like form settings', '<form><input name="target"><input name="action"></form>', true],
])('%s: %s', (_, html, expected) => {
  let { form, button } = parts(html)
  expect(opensHere(form, button)).toBe(expected)
})

test('a page can open all its forms in a new tab', () => {
  document.head.append(Object.assign(document.createElement('base'), { target: '_blank' }))
  expect(opensHere(parts('<form></form>').form, null)).toBe(false)
  expect(opensHere(parts('<form target="_self"></form>').form, null)).toBe(true)
})

test.each([
  ['a plain form', '<form method="post"><button></button></form>', false],
  ['a form in a dialog', '<form method="Dialog"></form>', true],
  ['a button that cancels', '<form><button formmethod="dialog"></button></form>', true],
])('%s closes a dialog: %s', (_, html, expected) => {
  let { form, button } = parts(html)
  expect(closesDialog(form, button)).toBe(expected)
})
