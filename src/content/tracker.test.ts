import { beforeEach, expect, test } from 'vitest'
import { isField, type Field } from './fields'
import { createTracker, shouldSend } from './tracker'

beforeEach(() => {
  // jsdom has no layout, so a hidden form is one with the `hidden` attribute.
  Object.assign(Element.prototype, {
    checkVisibility(this: Element) {
      return this.isConnected && !this.closest('[hidden]')
    },
  })
})

function show(html: string, parent: Element = document.body) {
  let page = new DOMParser().parseFromString(html, 'text/html')
  parent.replaceChildren(...page.body.childNodes)
}

function find(name: string): Field {
  let field = document.querySelector(`[name="${name}"]`)
  if (!isField(field)) throw new Error(`No field called ${name}`)
  return field
}

function type(name: string, value = 'x'): Field {
  let field = find(name)
  field.value = value
  return field
}

function tick(name: string): Field {
  let field = find(name)
  if (field instanceof HTMLInputElement) field.checked = !field.checked
  return field
}

let contact = '<form><input name="a"><input name="b"><textarea name="c"></textarea></form>'

test('counts the fields you fill in', () => {
  show(contact)
  let { edited } = createTracker()
  expect(edited(type('a'))).toBe(1)
  expect(edited(type('a', 'xy'))).toBe(1)
  expect(edited(type('b'))).toBe(2)
  expect(edited(type('c'))).toBe(3)
})

test('stops counting a field once it is empty or only spaces', () => {
  show(contact)
  let { edited } = createTracker()
  edited(type('a'))
  edited(type('b'))
  expect(edited(type('b', ''))).toBe(1)
  expect(edited(type('a', '  '))).toBe(0)
})

test('does not count fields the page filled in', () => {
  show('<form><input name="a" value="Jane"><input name="b"></form>')
  expect(createTracker().edited(type('b'))).toBe(1)
})

test('counts ticks, choices and one answer per radio group', () => {
  show(`<form>
    <input type="checkbox" name="tick">
    <select name="pick"><option value=""></option><option value="1"></option></select>
    <input type="radio" name="r" id="one"><input type="radio" name="r" id="two">
  </form>`)
  let { edited } = createTracker()
  expect(edited(tick('tick'))).toBe(1)
  expect(edited(type('pick', '1'))).toBe(2)
  for (let radio of document.querySelectorAll<HTMLInputElement>('[type="radio"]')) {
    radio.checked = true
    expect(edited(radio)).toBe(3)
  }
  expect(edited(tick('tick'))).toBe(2)
  expect(edited(type('pick', ''))).toBe(1)
})

test('does not count the password in a sign-up, even once it is shown as text', () => {
  show('<form><input name="a"><input name="b"><input name="c"><input name="p" type="password"></form>')
  let { edited } = createTracker()
  edited(type('a'))
  expect(edited(type('p'))).toBeUndefined()
  find('p').setAttribute('type', 'text')
  expect(edited(type('p', 'xy'))).toBeUndefined()
  expect(edited(type('b'))).toBe(2)
})

test('a login stays skipped once its password is shown as text', () => {
  show('<form><input name="user"><input name="p" type="password"></form>')
  let { edited } = createTracker()
  expect(edited(type('user'))).toBeUndefined()
  find('p').setAttribute('type', 'text')
  expect(edited(type('p'))).toBeUndefined()
  expect(edited(type('user'))).toBeUndefined()
})

test('forgets a form that turns out to take payments', () => {
  show(contact)
  let { edited } = createTracker()
  edited(type('a'))
  edited(type('b'))
  let card = document.createElement('input')
  card.name = 'cardNumber'
  document.querySelector('form')?.append(card)
  expect(edited(type('cardNumber'))).toBe(0)
  expect(edited(type('a'))).toBeUndefined()
})

test('ignores short forms and fields outside a form', () => {
  show('<form><input name="only"></form><input name="loose">')
  let { edited } = createTracker()
  expect(edited(type('only'))).toBeUndefined()
  expect(edited(type('loose'))).toBeUndefined()
})

test('starting a second form does not hide progress in the first', () => {
  show(contact + '<form><input name="x"><input name="y"></form>')
  let { edited } = createTracker()
  edited(type('a'))
  edited(type('b'))
  edited(type('c'))
  expect(edited(type('x'))).toBe(3)
})

test('a form that has gone no longer counts', () => {
  show(contact)
  let { edited } = createTracker()
  edited(type('a'))
  edited(type('b'))
  show('<form><input name="x"><input name="y"></form>')
  expect(edited(type('x'))).toBe(1)
})

test('fields removed by a later step still count', () => {
  show(contact)
  let { edited } = createTracker()
  edited(type('a'))
  edited(type('b'))
  find('a').remove()
  expect(edited(type('c'))).toBe(3)
})

function findForm(index = 0): HTMLFormElement {
  let form = document.forms[index]
  if (!form) throw new Error(`No form ${index}`)
  return form
}

test('the form you filled in is the one listed', () => {
  show(contact + '<form><input name="x"><input name="y"></form><form><input name="only"></form>')
  let { edited, isListed } = createTracker()
  edited(type('a'))
  edited(type('b'))
  edited(type('x'))
  expect(isListed(findForm(0))).toBe(true)
  expect(isListed(findForm(1))).toBe(false)
  expect(isListed(findForm(2))).toBe(false)
})

test('when two forms are equally far along, neither is sure to be the one listed', () => {
  show(contact + '<form><input name="x"><input name="y"></form>')
  let { edited, isListed } = createTracker()
  edited(type('a'))
  edited(type('x'))
  expect(isListed(findForm(0))).toBe(false)
  expect(isListed(findForm(1))).toBe(false)
})

test('a form with answers from an earlier visit may be the one listed, but a login may not', () => {
  show(contact + '<form><input name="user"><input name="p" type="password"></form>')
  let { edited, isListed } = createTracker()
  expect(isListed(findForm(0))).toBe(true)
  edited(type('user'))
  find('p').setAttribute('type', 'text')
  expect(isListed(findForm(1))).toBe(false)
})

test.each([
  ['the count changed', { filled: 3 }, true],
  ['the address changed', { url: 'https://example.com/b' }, true],
  ['nothing changed', { at: 30_999 }, false],
  ['typing went on for a while', { at: 31_000 }, true],
])('when %s, sending is %s', (_, change, expected) => {
  let last = { url: 'https://example.com/a', filled: 2, at: 1000 }
  expect(shouldSend(last, { ...last, ...change })).toBe(expected)
  expect(shouldSend(undefined, last)).toBe(true)
})

let loose = '<main><input name="a"><input name="b"><button>Send</button></main>'

test('counts fields with no form, if a button there sends them', () => {
  show(loose)
  let { edited, isListed } = createTracker()
  edited(type('a'))
  expect(edited(type('b'))).toBe(2)
  expect(isListed(document.querySelector('main') ?? document.body)).toBe(true)

  show('<main><input name="a"><input name="b"></main>')
  expect(createTracker().edited(type('a'))).toBeUndefined()
})

test('fields with no form that give way to others are a different form', () => {
  show(loose)
  let main = document.querySelector('main') ?? document.body
  let { edited, isListed } = createTracker()
  edited(type('a'))
  edited(type('b'))
  show('<input name="x"><input name="y"><button>Save</button>', main)
  expect(isListed(main)).toBe(false)
  expect(edited(type('x'))).toBe(1)
})

test('a login with no form stays skipped, but what replaces it does not', () => {
  show('<main><input name="user"><input name="p" type="password"><button>Log in</button></main>')
  let main = document.querySelector('main') ?? document.body
  let { edited, isListed } = createTracker()
  expect(edited(type('user'))).toBeUndefined()
  find('p').setAttribute('type', 'text')
  main.append(Object.assign(document.createElement('input'), { name: 'extra' }))
  document.querySelector('button')?.replaceChildren('Send')
  for (let name of ['user', 'p', 'extra']) expect(edited(type(name))).toBeUndefined()
  expect(isListed(main)).toBe(false)

  show('<input name="a"><input name="b"><button>Send</button>', main)
  expect(edited(type('a'))).toBe(1)
})

test('does not count the password in a sign-up with no form', () => {
  show(loose)
  document.querySelector('main')?.append(
    Object.assign(document.createElement('input'), { name: 'p', autocomplete: 'new-password' }),
  )
  let { edited } = createTracker()
  expect(edited(type('p'))).toBeUndefined()
  expect(edited(type('a'))).toBe(1)
})

/** Fills in a first step with two answers and presses a button in it. */
function passFirstStep(html = contact) {
  show(html)
  let tracker = createTracker()
  tracker.edited(type('a'))
  tracker.edited(type('b'))
  tracker.passed(document.querySelector<HTMLElement>('form, main') ?? document.body)
  return tracker
}

let secondStep = '<form><input name="x"><input name="y"><button>Send</button></form>'

test('a next step that takes the place of the last one adds to its answers', () => {
  let { edited, isListed } = passFirstStep()
  show(secondStep)
  expect(edited(type('x'))).toBe(3)
  expect(edited(type('y'))).toBe(4)
  expect(edited(type('y', ''))).toBe(3)
  expect(isListed(findForm())).toBe(true)
})

test('steps with no form around them add up too', () => {
  let { edited, passed, isListed } = passFirstStep(loose)
  let main = document.querySelector('main') ?? document.body
  show('<input name="x"><input name="y"><button>Next</button>', main)
  expect(edited(type('x'))).toBe(3)
  passed(main)
  show('<p>Check your answers</p><button>Submit</button>', main)
  expect(isListed(main)).toBe(true)
})

test('a step that hides the last one adds to its answers', () => {
  let { edited } = passFirstStep(contact + `<div hidden>${secondStep}</div>`)
  findForm(0).hidden = true
  document.querySelector('div')?.removeAttribute('hidden')
  expect(edited(type('x'))).toBe(3)
})

test.each([
  ['one question', '<form><input name="x"><button>Continue</button></form>'],
  ['a button it does not know', '<main><input name="x"><input name="y"><button>Weiter</button></main>'],
])('a next step with %s still counts', (_, html) => {
  let { edited } = passFirstStep()
  show(html)
  expect(edited(type('x'))).toBe(3)
  expect(edited(type('x', ''))).toBe(2)
})

test('going back to a step that is drawn again does not count its answers twice', () => {
  let { edited, passed } = passFirstStep()
  show(secondStep)
  edited(type('x'))
  passed(findForm())
  show(contact)
  expect(edited(type('a'))).toBe(3)
  expect(edited(type('a', ''))).toBe(2)
})

test('steps that ask different things under one name are all counted', () => {
  let question = (text: string) => `<form><label>${text} <input name="answer"></label><input name="n"></form>`
  show(question('Your town'))
  let { edited, passed } = createTracker()
  edited(type('answer'))
  passed(findForm())
  show(question('Your job'))
  expect(edited(type('answer'))).toBe(2)
})

test('a step you have not touched may still be the last one', () => {
  let { isListed } = passFirstStep()
  show(secondStep)
  expect(isListed(findForm())).toBe(true)
})

test('a login or payment that follows is skipped, and what came before is kept', () => {
  for (let html of [contact, loose]) {
    let { edited, isListed } = passFirstStep(html)
    let page = document.querySelector('main') ?? document.body
    show('<input name="cardNumber"><button>Next</button>', page)
    expect(edited(type('cardNumber'))).toBeUndefined()
    expect(isListed(page)).toBe(false)
  }
})

test('another form does not take over the answers if no button was pressed', () => {
  let { edited } = createTracker()
  show(contact)
  edited(type('a'))
  edited(type('b'))
  show(secondStep)
  expect(edited(type('x'))).toBe(1)
})

test('nothing carries over once an app has gone to another page', () => {
  let { edited, forget } = passFirstStep()
  forget()
  show(secondStep)
  expect(edited(type('x'))).toBe(1)
})

test('a step that stays in the same form at a new address counts by itself', () => {
  let { edited, forget } = passFirstStep(`<form>${'<input>'.repeat(2)}<input name="a"><input name="b"></form>`)
  forget()
  findForm().append(Object.assign(document.createElement('input'), { name: 'x' }))
  expect(edited(type('x'))).toBe(1)
})

test('a login stays skipped after an app has gone to another page', () => {
  show('<form><input name="email"><input name="p" type="password"><button>Log in</button></form>')
  let { edited, forget } = createTracker()
  edited(type('p'))
  forget()
  find('p').setAttribute('type', 'text')
  expect(edited(type('p'))).toBeUndefined()
})

test('a form is shown as long as one of its answers is', () => {
  show(contact)
  let { edited, isShown } = createTracker()
  expect(isShown()).toBe(false)
  edited(type('a'))
  edited(type('b'))
  find('a').remove()
  expect(isShown()).toBe(true)
  findForm().hidden = true
  expect(isShown()).toBe(false)
})

test('a new form after one that was sent starts afresh', () => {
  let { edited, finished } = passFirstStep()
  finished(findForm())
  show(contact)
  expect(edited(type('a'))).toBe(1)
})

test('a form still on the page keeps its answers to itself', () => {
  let { edited, isListed } = passFirstStep(contact + secondStep)
  expect(edited(type('x'))).toBe(2)
  expect(isListed(findForm(1))).toBe(false)
})

test('a form that grows while you type counts what you typed before', () => {
  show('<form><input name="a"><input name="p" type="password"></form>')
  let form = findForm()
  form.append(Object.assign(document.createElement('button'), { textContent: 'Sign up' }))
  let { edited } = createTracker()
  expect(edited(type('a'))).toBeUndefined()
  let extra = ['b', 'c'].map((name) => Object.assign(document.createElement('input'), { name }))
  form.append(...extra)
  expect(edited(type('b'))).toBe(2)
})

test('a password typed before a form has loaded is never counted', () => {
  show('<form><input name="p" type="password" autocomplete="new-password"></form>')
  let { edited } = createTracker()
  expect(edited(type('p'))).toBeUndefined()
  find('p').setAttribute('type', 'text')
  find('p').removeAttribute('autocomplete')
  findForm().append(...['a', 'b'].map((name) => Object.assign(document.createElement('input'), { name })))
  expect(edited(type('a'))).toBe(1)
})

test('fields count what you typed before their button loads', () => {
  show('<main><input name="a"><input name="b"></main>')
  let { edited } = createTracker()
  expect(edited(type('a'))).toBeUndefined()
  let button = Object.assign(document.createElement('button'), { textContent: 'Send' })
  document.querySelector('main')?.append(button)
  expect(edited(type('b'))).toBe(2)
})
