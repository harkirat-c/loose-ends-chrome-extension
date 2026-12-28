import { expect, test, vi } from 'vitest'
import { render } from './render'
import type { Item, Undo } from './view'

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

let jumpBack = vi.fn<(url: string) => void>()
let done = vi.fn<(url: string, row: Element) => void>()
let dismiss = vi.fn<(url: string, row: Element) => void>()
let mute = vi.fn<(url: string) => void>()
let undo = vi.fn<() => void>()
let unmute = vi.fn<(site: string) => void>()

function show(items: Item[], removed?: Undo, muted: string[] = []) {
  let main = document.createElement('main')
  main.append(...render(items, removed, muted, { jumpBack, done, dismiss, mute, undo, unmute }))
  return main
}

test('lists each form with its title, site and age', () => {
  let rows = show([item(), item({ title: 'Join', site: 'club.example' })]).querySelectorAll('li')
  expect([...rows].map((row) => [...row.querySelectorAll('h2, p')].map((part) => part.textContent))).toEqual([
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

test('draws a stitch for each field, hidden from screen readers', () => {
  let drawing = show([item({ filled: 5 })]).querySelector('svg')
  expect(drawing?.querySelector('path')?.getAttribute('d')?.match(/M/g)).toHaveLength(5)
  expect(drawing?.getAttribute('aria-hidden')).toBe('true')
})

test('an empty list explains what will show up, under a finished seam', () => {
  let main = show([])
  expect(main.querySelector('p')?.textContent).toContain('leave unfinished')
  expect(main.querySelector('ul')).toBeNull()
  expect(main.querySelector('.seam')?.getAttribute('aria-hidden')).toBe('true')
  expect(main.querySelector('.tail')).toBeNull()
})

test('the explanation goes away once there is something to list', () => {
  expect(show([item()]).textContent).not.toContain('leave unfinished')
})

test('each form has its own button to jump back to it', () => {
  let main = show([item(), item({ url: 'https://club.example/', title: 'Join <b>us</b>' })])
  let button = main.querySelectorAll('li')[1]?.querySelector('button')
  expect(button?.textContent).toBe('Jump back')
  expect(button?.ariaLabel).toBe('Jump back to Join <b>us</b>')
  button?.click()
  expect(jumpBack).toHaveBeenCalledExactlyOnceWith('https://club.example/')
})

test.each([
  ['Done', 'Done with Join', 1, done],
  ['Dismiss', 'Dismiss Join', 2, dismiss],
])('each form has its own %s button', (label, spoken, place, action) => {
  let main = show([item(), item({ url: 'https://club.example/', title: 'Join' })])
  let row = main.querySelectorAll('li')[1]
  let button = row?.querySelectorAll('button')[place]
  expect(button?.textContent).toBe(label)
  expect(button?.ariaLabel).toBe(spoken)
  button?.click()
  expect(action).toHaveBeenCalledExactlyOnceWith('https://club.example/', row)
})

test.each([
  ['done', 'Done with <i>Join</i>'],
  ['dismissed', 'Dismissed <i>Join</i>'],
  ['muted', 'Muted <i>Join</i>'],
] as const)('a form that was %s can be brought back, even from an empty list', (as, words) => {
  undo.mockClear()
  let main = show([], { url: 'https://club.example/', name: '<i>Join</i>', as })
  expect(main.querySelector('[role="status"]')?.textContent).toBe(words)
  let button = main.querySelector('button')
  expect(button?.textContent).toBe('Undo')
  expect(button?.ariaLabel).toBe('Undo, bring back <i>Join</i>')
  button?.click()
  expect(undo).toHaveBeenCalledOnce()
})

test('nothing is offered to undo when nothing was taken off', () => {
  expect(show([item()]).querySelector('.undo')).toBeNull()
})

test('each form has a button that mutes its whole site', () => {
  let main = show([item(), item({ url: 'https://club.example/', site: 'club.example' })])
  let button = main.querySelectorAll('li')[1]?.querySelectorAll('button')[3]
  expect(button?.textContent).toBe('Mute site')
  expect(button?.ariaLabel).toBe('Mute site club.example')
  button?.click()
  expect(mute).toHaveBeenCalledExactlyOnceWith('https://club.example/')
})

test('muted sites are listed by name as plain text, even when there are no forms', () => {
  let main = show([], undefined, ['club.example', '<b>a.example</b>'])
  let names = [...main.querySelectorAll('.sites li p')].map((name) => name.textContent)
  expect(names).toEqual(['<b>a.example</b>', 'club.example'])
  expect(main.querySelector('.sites h2')?.textContent).toBe('Muted sites')
  expect(main.querySelector('.sites svg')?.getAttribute('aria-hidden')).toBe('true')
})

test('each muted site has its own button to unmute it', () => {
  let button = show([item()], undefined, ['a.example', 'club.example']).querySelectorAll('.sites button')[1]
  expect(button?.textContent).toBe('Unmute')
  expect(button?.ariaLabel).toBe('Unmute club.example')
  if (button instanceof HTMLElement) button.click()
  expect(unmute).toHaveBeenCalledExactlyOnceWith('club.example')
})

test('nothing is said about muted sites when there are none', () => {
  expect(show([item()]).querySelector('.sites')).toBeNull()
})
