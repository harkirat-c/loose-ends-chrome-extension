import { expect, test } from 'vitest'
import { controlsOf, formFor, partsOf } from './groups'

function show(html: string) {
  let page = new DOMParser().parseFromString(html, 'text/html')
  document.body.replaceChildren(...page.body.childNodes)
}

function find(selector: string): HTMLElement {
  let element = document.querySelector<HTMLElement>(selector)
  if (!element) throw new Error(`Nothing matches ${selector}`)
  return element
}

test('a field belongs to its form, wherever it is', () => {
  show('<form id="f"><i role="button"></i></form><main><input form="f"></main>')
  expect(formFor(find('input'))).toBe(find('form'))
  expect(formFor(find('i'))).toBe(find('form'))
})

test('a field named "form" does not confuse its form', () => {
  show('<form><input name="form"></form>')
  expect(formFor(find('form'))).toBe(find('form'))
})

test.each([
  ['the main part', '<main><section><input></section></main>', 'main'],
  ['a dialog over it', '<main><div role="alertdialog"><input></div></main>', '[role]'],
  ['a part marked as a form', '<main><div role="form"><input></div></main>', '[role]'],
  ['a header inside the main part', '<main><header><input></header></main>', 'main'],
  ['the whole page, if it has no parts', '<div><input></div>', 'body'],
])('a field with no form belongs to %s', (_, html, expected) => {
  show(html)
  expect(formFor(find('input'))).toBe(find(expected))
})

test.each(['header', 'nav', 'aside', 'footer'])('a field in the page %s belongs to nothing', (tag) => {
  show(`<${tag}><input></${tag}>`)
  expect(formFor(find('input'))).toBeNull()
})

test('a field that has gone belongs to nothing', () => {
  expect(formFor(document.createElement('input'))).toBeNull()
})

test('a part of the page leaves out what belongs to its forms and dialogs', () => {
  show(`<main>
    <input id="mine"><b role="button"></b>
    <form><input><button></button></form>
    <dialog><input><button></button></dialog>
  </main>`)
  expect(controlsOf(find('main'))).toEqual([find('#mine'), find('b')])
  expect(partsOf(find('main'))).toEqual([find('#mine')])
  expect(partsOf(find('form'))).toEqual([find('form')])
})
