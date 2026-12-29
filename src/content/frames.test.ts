import { beforeEach, expect, test } from 'vitest'
import type { Note } from '../shared/messages'
import { createFrames } from './frames'

let frame: HTMLIFrameElement

beforeEach(() => {
  // jsdom has no layout, so a hidden frame is one with the `hidden` attribute.
  Object.assign(Element.prototype, {
    checkVisibility(this: Element) {
      return this.isConnected && !this.closest('[hidden]')
    },
  })
  frame = document.createElement('iframe')
  frame.tabIndex = 0
  document.body.replaceChildren(frame)
})

let site = 'https://jobs.example'

function edit(filled: number, path = '/1', tab = 3): Note {
  return { type: 'edit', url: site + path, title: 'Frame', filled, tab, at: 1000 }
}

function submit(path = '/1'): Note {
  return { type: 'submit', url: site + path, visit: 'a', canReopen: true, tab: 3, at: 2000 }
}

function arrive(path: string, looks: { isEnd: boolean; hasForm: boolean }, tab = 3): Note {
  return { type: 'arrive', url: site + path, from: site, visit: 'a', canReopen: true, ...looks, tab, at: 3000 }
}

let end = { isEnd: true, hasForm: false }
let form = { isEnd: false, hasForm: true }

test('counts the form that is furthest along', () => {
  let { heard, filled } = createFrames()
  heard(edit(2))
  heard(edit(4, '/other', 5))
  expect(filled()).toBe(4)
  heard(edit(3, '/other', 5))
  expect(filled()).toBe(3)
})

test('adds the steps of a form together', () => {
  let { heard, filled } = createFrames()
  heard(edit(2))
  heard(submit())
  expect(heard(arrive('/2', form))).toBe(false)
  heard(edit(1, '/2'))
  expect(filled()).toBe(3)
})

test('a form is finished once the page after it in the same frame looks like the end', () => {
  let { heard, filled } = createFrames()
  heard(edit(2))
  heard(submit())
  expect(heard(arrive('/ad', end, 9))).toBe(false)
  expect(heard(arrive('/thanks', end))).toBe(true)
  expect(filled()).toBe(0)
})

test('a form its frame sent is finished', () => {
  let { heard } = createFrames()
  heard(edit(2))
  expect(heard({ type: 'finish', url: `${site}/1`, tab: 3, at: 2000 })).toBe(true)
})

test('another page in the frame is not the end if nothing was sent', () => {
  let { heard } = createFrames()
  heard(edit(2))
  expect(heard(arrive('/home', end))).toBe(false)
})

test('a form counts only while its frame is shown', () => {
  let { heard, filled, isShown } = createFrames()
  expect(isShown()).toBe(false)
  frame.focus()
  heard(edit(2))
  expect(isShown()).toBe(true)
  frame.hidden = true
  expect(isShown()).toBe(false)
  frame.remove()
  expect(filled()).toBe(0)
})

test('knows if a frame shows a form, until the frame moves on or goes', () => {
  let { heard, hasForm } = createFrames()
  heard(arrive('/1', form))
  expect(hasForm()).toBe(true)
  frame.hidden = true
  expect(hasForm()).toBe(false)
  frame.hidden = false
  heard(arrive('/thanks', end))
  expect(hasForm()).toBe(false)
})

test('once a frame asks for a card, the page takes payments for good', () => {
  let { heard, forget, hasPayment } = createFrames()
  expect(hasPayment()).toBe(false)
  heard({ type: 'payment' })
  forget()
  expect(hasPayment()).toBe(true)
})

test('nothing carries over once an app has gone to another page', () => {
  let { heard, forget, filled } = createFrames()
  heard(edit(2))
  forget()
  expect(filled()).toBe(0)
})
