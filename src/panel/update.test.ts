import { beforeEach, expect, test, vi } from 'vitest'
import { updateChildren } from './update'

let list: HTMLElement
let moveBefore = vi.fn((node: Node, child: Node | null) => {
  list.insertBefore(node, child)
})

beforeEach(() => {
  list = document.createElement('ul')
  document.body.replaceChildren(list)
  // jsdom doesn't have this yet. Keeping focus during a move is Chrome's part, checked by hand.
  moveBefore.mockClear()
  Object.assign(list, { moveBefore })
})

function row(key: string, words = key): HTMLElement {
  let row = document.createElement('li')
  row.dataset.key = key
  let title = document.createElement('h2')
  title.textContent = words
  let button = document.createElement('button')
  button.textContent = 'Open'
  row.append(title, button)
  return row
}

function words() {
  return [...list.querySelectorAll('h2')].map((title) => title.textContent)
}

test('changed words appear without replacing the elements around them', () => {
  updateChildren(list, [row('a', 'one')])
  let button = list.querySelector('button')
  button?.focus()
  updateChildren(list, [row('a', 'two')])
  expect(words()).toEqual(['two'])
  expect(list.querySelector('button')).toBe(button)
  expect(document.activeElement).toBe(button)
})

test('focus stays put when other rows come, go and move', () => {
  updateChildren(list, [row('a'), row('b'), row('c')])
  let button = list.querySelector<HTMLElement>('[data-key="b"] button')
  button?.focus()
  updateChildren(list, [row('new'), row('c'), row('b')])
  expect(words()).toEqual(['new', 'c', 'b'])
  expect(document.activeElement).toBe(button)
})

test('a row that changes place is moved, not inserted again', () => {
  updateChildren(list, [row('a'), row('b')])
  let [a, b] = list.children
  updateChildren(list, [row('b'), row('a')])
  expect([...list.children]).toEqual([b, a])
  expect(moveBefore).toHaveBeenCalledExactlyOnceWith(b, a)
})

test('an element with another key is replaced, along with what it does', () => {
  let act = vi.fn()
  let old = row('a')
  old.addEventListener('click', act)
  updateChildren(list, [old])
  updateChildren(list, [row('b')])
  list.querySelector('button')?.click()
  expect(act).not.toHaveBeenCalled()
})

test('attributes are added, changed and removed', () => {
  let old = row('a')
  old.className = 'open'
  old.title = 'old'
  updateChildren(list, [old])
  let wanted = row('a')
  wanted.title = 'new'
  wanted.dir = 'auto'
  updateChildren(list, [wanted])
  expect(old.isConnected).toBe(true)
  expect(old.isEqualNode(wanted)).toBe(true)
})

test('an empty list removes every row', () => {
  updateChildren(list, [row('a'), row('b')])
  updateChildren(list, [])
  expect(list.children).toHaveLength(0)
})
