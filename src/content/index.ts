import type {
  ArriveMessage,
  EditMessage,
  FinishMessage,
  LeaveMessage,
  SubmitMessage,
} from '../shared/messages'
import { cleanUrl } from '../shared/url'
import { isField } from './fields'
import { buttonText, isButton, saysClose, saysNext } from './forms'
import { formFor, type Form } from './groups'
import {
  cameFrom,
  hasError,
  hasForm,
  isOnlyStep,
  lookOf,
  looksFinished,
  watchLook,
  type Load,
} from './outcome'
import { waitToSettle } from './settle'
import { canReopen, closesDialog, formOf, sendsItself } from './submit'
import { createTracker, shouldSend, type Progress } from './tracker'
import { watch } from './watch'

let { edited, passed, finished, forget, isListed, isShown, countAnswers } = createTracker()
let last: Progress | undefined
// The address the form on screen is listed under. An app may change it while the form stays.
let page = location.href
let lastTouch: 'form button' | 'elsewhere' | undefined

/** A form that was sent, but may never lead to a next page that shows whether it worked. */
type Sending = {
  form: Form
  button: HTMLElement | null
  looksSent: () => boolean
  stop: () => void
}
let sending: Sending | undefined

/** A page that has just opened, and may show how the form before it went. */
type Opening = {
  load: Load
  source: ReturnType<typeof cameFrom>
  canReopen: boolean
  canEnd: boolean
  /** The form's address before, if an app went on from it without loading a page. */
  before?: string
}
let opening: (Opening & { wait: ReturnType<typeof waitToSettle> }) | undefined

// Stops waiting for a form to go after an app changed the address.
let stopMoving: (() => void) | undefined
// Set if the form from an earlier page may have come back here, so leaving matters too.
let showsForm = false

// Listening on the window first means a page can't stop the event before it gets here.
addEventListener('input', onInput, { capture: true, passive: true })
addEventListener('submit', onSubmit, { capture: true })
addEventListener('click', onClick, { capture: true, passive: true })
navigation.addEventListener('navigate', onNavigate)
navigation.addEventListener('currententrychange', onMove)
addEventListener('pointerdown', onTouch, { capture: true, passive: true })
addEventListener('keydown', onTouch, { capture: true, passive: true })
addEventListener('pagehide', onLeave)
addEventListener('DOMContentLoaded', () => {
  let load = pageLoad()
  if (load) open({ load, source: cameFrom(), canReopen: load.redirectCount > 0, canEnd: true })
})

function onInput(event: Event) {
  // Shadow DOM hides the real field from `event.target`.
  let field = event.composedPath()[0]
  // Scripts can fake typing. Only a real person starts a form.
  if (!event.isTrusted || !isField(field)) return
  if (stopMoving && !isShown()) onMoved()
  let filled = edited(field)
  if (filled === undefined) return

  let next = { url: page, filled, at: Date.now() }
  if (!shouldSend(last, next)) return
  last = next
  settle()
  send({ type: 'edit', url: next.url, title: document.title, filled })
}

function onSubmit(event: SubmitEvent) {
  let form = event.composedPath()[0]
  if (!event.isTrusted || !(form instanceof HTMLFormElement)) return
  let button = event.submitter
  if (mayBeListed(form) && !closesDialog(form, button)) startWatching(form, button)
}

/** Many sites send a form when you click a button, with no submit event or even no `<form>`. */
function onClick(event: Event) {
  let button = event.composedPath().find(isButton)
  let form = button && formFor(button)
  if (!event.isTrusted || !button || !form) return
  if (sendsItself(button) && mayBeListed(form)) startWatching(form, button)
  // Whatever the button says, what takes the form's place next may be another step of it.
  else if (!saysClose(buttonText(button))) {
    passed(form)
    if (mayBeListed(form)) lastTouch = 'form button'
  }
}

/** A step may be too short to be tracked. Only the service worker knows if it is part of a form. */
function mayBeListed(form: Form): boolean {
  return isListed(form) || isOnlyStep(form)
}

function startWatching(form: Form, button: HTMLElement | null) {
  sending?.stop()
  passed(form)
  lastTouch = 'form button'
  // Worked out now, because the page may clear the form next.
  let looksSent = watchLook(form, () => countAnswers(form), last ? button : null)
  // Going to the next step finishes nothing, unless it opens a page that shows otherwise.
  if (button && saysNext(buttonText(button))) looksSent = () => false
  settle()
  sending = { form, button, looksSent, stop: watch(looksSent, onSent) }
}

/** Chrome is about to load a form's answer here, even if the page sent it with `form.submit()`. */
function onNavigate(event: NavigateEvent) {
  // The event also holds the answers themselves, in `formData`. They are never read.
  let form = formOf(event.sourceElement)
  if (!event.isTrusted || !form || !mayBeListed(form)) return
  let opens = canReopen(form, event.sourceElement)
  let url = page
  // By then the page has had its turn, and may have stopped this to fetch the answer itself.
  setTimeout(() => {
    if (event.defaultPrevented || navigation.transition) return
    settle()
    stopWatching()
    sendSubmit(url, opens)
  })
}

function onSent() {
  if (!sending) return
  send({ type: 'finish', url: page })
  finished(sending.form)
  stopWatching()
  // The next edit starts a new form, even if as many fields are filled.
  last = undefined
  showsForm = false
  onMove()
}

/** An app changed the address without loading a page. It may draw the new page only later. */
function onMove() {
  if (opening && lastTouch) opening.wait.leave()
  if (opening) {
    // You went on yourself, so what comes next says nothing about the form before.
    if (lastTouch) opening.canEnd = false
    page = location.href
    return
  }
  stopMoving?.()
  stopMoving = undefined
  let isSame = cleanUrl(location.href) === cleanUrl(page)
  if (!isSame && (last || showsForm || sending)) {
    // Some apps only give the form a new address, so it isn't left until it goes.
    stopMoving = watch(() => !isShown(), onMoved)
    return
  }
  if (!isSame) forget()
  page = location.href
}

/** The form has gone since the address changed. A press on its button may have led to a next step. */
function onMoved() {
  let isNext = lastTouch === 'form button'
  let before = page
  let canEnd = sending !== undefined
  stopMoving?.()
  stopMoving = undefined
  stopWatching()
  forget()
  last = undefined
  lastTouch = undefined
  page = location.href
  // Until it is known what came next, the form is still to be left.
  showsForm = isNext
  if (!isNext) {
    send({ type: 'leave' })
    return
  }
  let source = { from: location.origin, visit: undefined }
  open({ load: appLoad, source, canReopen: true, canEnd, before })
}

/**
 * Once you do something else, the form may go because of that, as when you close a dialog. This only
 * needs to know that a key or button was pressed, so it never looks at which one.
 */
function onTouch(event: Event) {
  if (!event.isTrusted) return
  if (sending?.button && event.composedPath().includes(sending.button)) return
  if (sending?.looksSent()) onSent()
  else if (stopMoving && !isShown()) onMoved()
  stopWatching()
  lastTouch = 'elsewhere'
}

function stopWatching() {
  sending?.stop()
  sending = undefined
}

function onLeave() {
  opening?.wait.leave()
  if (sending?.looksSent()) onSent()
  else if (stopMoving && !isShown()) onMoved()
  // The page moved on by itself after sending a form, so the next page settles it.
  else if (sending && !hasError()) sendSubmit(page, true)
  stopWatching()
  if (!last && !showsForm) return
  // The Back button can bring this page back, and then the next edit has to be sent again.
  last = undefined
  send({ type: 'leave' })
}

function open(next: Opening) {
  opening = { ...next, wait: waitToSettle(() => lookOf(next.load), settle) }
}

/**
 * Tells how this page looks, once. Any page may be the answer to a submit, and only the service
 * worker knows if one was waiting. An edit or a submit here comes after that, so it can't wait.
 */
function settle() {
  if (!opening) return
  let { wait, load, source, canReopen, canEnd, before } = opening
  wait.stop()
  opening = undefined
  // Chrome may load a link ahead of time, while you are still on the page before it.
  if ('prerendering' in document && document.prerendering) return
  showsForm = hasForm()
  // Sent only now, so that a later page is never taken for the answer.
  if (before) {
    sendSubmit(before, true)
    send({ type: 'leave' })
  }
  let isEnd = canEnd && looksFinished(load)
  send({ type: 'arrive', url: page, ...source, isEnd, hasForm: showsForm, canReopen })
}

// An app's own page has no load of its own to go wrong. What it shows still counts.
let appLoad: Load = { type: 'navigate', responseStatus: 200 }

function pageLoad(): PerformanceNavigationTiming | undefined {
  let [load] = performance.getEntriesByType('navigation')
  return load instanceof PerformanceNavigationTiming ? load : undefined
}

function sendSubmit(url: string, opens: boolean) {
  send({ type: 'submit', url, visit: navigation.currentEntry?.id, canReopen: opens })
}

type Message = EditMessage | SubmitMessage | FinishMessage | LeaveMessage | ArriveMessage

function send(message: Message) {
  chrome.runtime.sendMessage(message).catch((error: unknown) => {
    console.error('Loose Ends could not update the list', error)
  })
}
