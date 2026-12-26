import { expect, test } from 'vitest'
import { render } from './render'
import type { Item } from './view'

function item(changes: Partial<Item> = {}): Item {
  return {
    url: 'https://example.com/apply',
    title: 'Apply',
    site: 'example.com',
    filled: 3,
    detail: '3 fields filled, 1 hour ago',
    isOpen: false,
    ...changes,
  }
}

function show(items: Item[]) {
  let main = document.createElement('main')
  main.append(...render(items))
  return main
}

test('lists each form with its title, site and age', () => {
  let rows = show([item(), item({ title: 'Join', site: 'club.example' })]).querySelectorAll('li')
  expect([...rows].map((row) => [...row.children].map((part) => part.textContent))).toEqual([
    ['Apply', 'example.com', '3 fields filled, 1 hour ago'],
    ['Join', 'club.example', '3 fields filled, 1 hour ago'],
  ])
})

test('says when a form is still open in a tab', () => {
  expect(show([item()]).textContent).not.toContain('Still open')
  expect(show([item({ isOpen: true })]).textContent).toContain('Still open in a tab')
})

test.each([
  [0, 'No forms left hanging'],
  [1, '1 form left hanging'],
  [2, '2 forms left hanging'],
])('the headline counts %i forms', (count, headline) => {
  let items = Array.from({ length: count }, () => item())
  expect(show(items).querySelector('h1')?.textContent).toBe(headline)
})

test('a title written as HTML is shown as plain text', () => {
  let title = '<img src=x onerror=alert(1)><b>Apply</b>'
  let main = show([item({ title })])
  expect(main.querySelector('h2')?.textContent).toBe(title)
  expect(main.querySelector('img, b')).toBeNull()
})
