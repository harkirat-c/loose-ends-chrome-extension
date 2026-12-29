import { expect, test } from 'vitest'
import {
  readArrival,
  readCommand,
  readEdit,
  readFinish,
  readLeave,
  readNote,
  readSubmit,
  type Sender,
} from './messages'

let sender: Sender = { origin: 'https://example.com', tab: { id: 7 } }
let message = { type: 'edit', url: 'https://example.com/apply', title: 'Apply', filled: 3 }

test('a message from a page becomes an edit', () => {
  expect(readEdit(message, sender, 1000)).toEqual({
    url: 'https://example.com/apply',
    title: 'Apply',
    filled: 3,
    tab: 7,
    at: 1000,
  })
})

test('the link is cleaned here too', () => {
  let url = 'https://example.com/apply?jobId=42&email=jane@example.com#token=abc'
  expect(readEdit({ ...message, url }, sender, 1000)?.url).toBe('https://example.com/apply?jobId=42')
})

test('anything extra in the message is left behind', () => {
  let edit = readEdit({ ...message, typed: 'secret', at: 5, tab: 9 }, sender, 1000)
  expect(Object.keys(edit ?? {}).sort()).toEqual(['at', 'filled', 'tab', 'title', 'url'])
  expect(edit).toMatchObject({ tab: 7, at: 1000 })
})

test('titles are tidied and kept short', () => {
  let title = `  Apply\n\t now ${'x'.repeat(500)}`
  let read = readEdit({ ...message, title }, sender, 1000)?.title
  expect(read).toMatch(/^Apply now x+$/)
  expect(read).toHaveLength(200)
})

test.each([
  ['nothing', undefined],
  ['null', null],
  ['text', 'edit'],
  ['another type', { ...message, type: 'other' }],
  ['no link', { ...message, url: undefined }],
  ['a link that is not a web page', { ...message, url: 'javascript:alert(1)' }],
  ['a link to another site', { ...message, url: 'https://bank.example/' }],
  ['a link to the same host over http', { ...message, url: 'http://example.com/apply' }],
  ['a huge link', { ...message, url: `https://example.com/${'x'.repeat(5000)}` }],
  ['no title', { ...message, title: undefined }],
  ['a count that is text', { ...message, filled: '3' }],
  ['a negative count', { ...message, filled: -1 }],
  ['a fractional count', { ...message, filled: 2.5 }],
])('refuses %s', (_, bad) => {
  expect(readEdit(bad, sender, 1000)).toBeUndefined()
})

test.each<[string, Sender]>([
  ['no tab', { origin: 'https://example.com' }],
  ['a tab with no ID', { origin: 'https://example.com', tab: {} }],
  ['no origin', { tab: { id: 7 } }],
  ['a sandboxed frame', { origin: 'null', tab: { id: 7 } }],
  ['the extension itself', { origin: 'chrome-extension://abc', tab: { id: 7 } }],
])('refuses a sender with %s', (_, from) => {
  expect(readEdit(message, from, 1000)).toBeUndefined()
})

test('a submit message gives the cleaned page, the tab and the time', () => {
  let submit = {
    type: 'submit',
    url: 'https://example.com/apply?email=jane@example.com',
    visit: 'visit-1',
    canReopen: true,
    typed: 'x',
  }
  expect(readSubmit(submit, sender, 1000)).toEqual({
    url: 'https://example.com/apply',
    visit: 'visit-1',
    canReopen: true,
    tab: 7,
    at: 1000,
  })
  expect(readSubmit({ ...submit, canReopen: 'yes' }, sender, 1000)?.canReopen).toBe(false)
  // Chrome may not know the visit, and a page could send anything.
  for (let visit of [undefined, 9, 'my name is Jane', 'x'.repeat(100)]) {
    expect(readSubmit({ ...submit, visit }, sender, 1000)?.visit).toBeUndefined()
  }
})

test('a submit message is refused if it is for another site or another kind of message', () => {
  expect(readSubmit({ type: 'submit', url: 'https://bank.example/' }, sender, 1000)).toBeUndefined()
  expect(readSubmit({ type: 'submit' }, sender, 1000)).toBeUndefined()
  expect(readSubmit(message, sender, 1000)).toBeUndefined()
  expect(readSubmit(null, sender, 1000)).toBeUndefined()
  expect(readSubmit({ type: 'submit', url: message.url }, { origin: 'https://example.com' }, 1)).toBeUndefined()
})

test('a finish message gives the cleaned page, the tab and the time', () => {
  let finish = { type: 'finish', url: 'https://example.com/apply?email=jane@example.com' }
  expect(readFinish(finish, sender, 1000)).toEqual({ url: message.url, tab: 7, at: 1000 })
  expect(readFinish({ ...finish, url: 'https://bank.example/' }, sender, 1000)).toBeUndefined()
  expect(readFinish(message, sender, 1000)).toBeUndefined()
})

let arrive = {
  type: 'arrive',
  url: 'https://example.com/sent?email=jane@example.com',
  from: 'https://example.com',
  visit: 'visit-1',
  isEnd: true,
  hasForm: false,
  canReopen: true,
}

test('an arrival gives the cleaned page, the tab, the time and only the known parts', () => {
  expect(readArrival({ ...arrive, typed: 'x', tab: 9 }, sender, 1000)).toEqual({
    tab: 7,
    url: 'https://example.com/sent',
    from: 'https://example.com',
    visit: 'visit-1',
    isEnd: true,
    hasForm: false,
    canReopen: true,
    at: 1000,
  })
})

test.each([
  null,
  message,
  { ...arrive, from: undefined },
  { ...arrive, isEnd: 'yes' },
  { ...arrive, hasForm: undefined },
  { ...arrive, canReopen: 1 },
  { ...arrive, url: 'https://bank.example/' },
])('%j is not an arrival', (other) => {
  expect(readArrival(other, sender, 1000)).toBeUndefined()
})

test('an arrival from no tab is refused', () => {
  expect(readArrival(arrive, { origin: 'https://example.com' }, 1000)).toBeUndefined()
})

test('a leave message gives the tab Chrome says it came from', () => {
  expect(readLeave({ type: 'leave' }, sender)).toBe(7)
  expect(readLeave({ type: 'leave', tab: 9 }, sender)).toBe(7)
})

test.each([undefined, null, 'leave', {}, message])('%j is not a leave message', (other) => {
  expect(readLeave(other, sender)).toBeUndefined()
})

let panel: Sender = { origin: 'chrome-extension://abc' }
let commands = [
  { type: 'start-again' },
  { type: 'remove', url: 'https://example.com/apply', as: 'done' },
  { type: 'remove', url: 'https://example.com/apply', as: 'dismissed' },
  { type: 'remove', url: 'https://example.com/apply', as: 'muted' },
  { type: 'undo' },
  { type: 'unmute', site: 'example.com' },
]

test.each(commands)('the panel may send $type $as', (command) => {
  expect(readCommand({ ...command, extra: 1 }, panel, 'abc')).toEqual(command)
})

test.each<[string, Sender]>([
  ['a web page', sender],
  ['another extension', { origin: 'chrome-extension://xyz' }],
  ['a sandboxed frame', { origin: 'null' }],
  ['a sender with no origin', {}],
])('no command is accepted from %s', (_, from) => {
  for (let command of commands) expect(readCommand(command, from, 'abc')).toBeUndefined()
})

test.each([
  undefined,
  null,
  'remove',
  {},
  message,
  { type: 'leave' },
  { type: 'remove' },
  { type: 'remove', url: 1, as: 'done' },
  { type: 'remove', url: 'https://example.com/apply' },
  { type: 'remove', url: 'https://example.com/apply', as: 'sold' },
  { type: 'unmute' },
  { type: 'unmute', site: 1 },
])('%j is not a command, even from the panel', (other) => {
  expect(readCommand(other, panel, 'abc')).toBeUndefined()
})

test('a message about a form keeps its type, and one from the extension or a leave is refused', () => {
  expect(readNote(message, sender, 1000)).toMatchObject({ type: 'edit', filled: 3, tab: 7 })
  expect(readNote(arrive, sender, 1000)).toMatchObject({ type: 'arrive', isEnd: true })
  expect(readNote({ type: 'submit', url: message.url }, sender, 1000)).toMatchObject({ type: 'submit' })
  expect(readNote({ type: 'finish', url: message.url }, sender, 1000)).toMatchObject({ type: 'finish' })
  expect(readNote({ type: 'payment', card: '4242' }, sender, 1000)).toEqual({ type: 'payment' })
  for (let other of [{ type: 'leave' }, null, commands[0]]) {
    expect(readNote(other, sender, 1000)).toBeUndefined()
  }
})
