import type {
  ArriveMessage,
  EditMessage,
  FinishMessage,
  LeaveMessage,
  SubmitMessage,
} from '../shared/messages'
import { isField } from './fields'
import { buttonText, isButton, saysClose, saysNext } from './forms'
import { formFor, type Form } from './groups'
import { cameFrom, hasError, hasForm, isOnlyStep, lookOf, looksFinished, watchLook } from './outcome'
import { waitToSettle } from './settle'
import { canReopen, closesDialog, formOf, sendsItself } from './submit'
import { createTracker, shouldSend, type Progress } from './tracker'
import { watch } from './watch'

let { edited, passed, finished, isListed, countAnswers } = createTracker()
let last: Progress | undefined

/** A form that was sent, but may never lead to a next page that shows whether it worked. */
type Sending = {
  form: Form
  url: string
  button: HTMLElement | null
  looksSent: () => boolean
  stop: () => void
}
let sending: Sending | undefined

let settling: ReturnType<typeof waitToSettle> | undefined
// Set if the form from an earlier page may have come back here, so leaving matters too.
let showsForm = false

// Listening on the window first means a page can't stop the event before it gets here.
addEventListener('input', onInput, { capture: true, passive: true })
addEventListener('submit', onSubmit, { capture: true })
addEventListener('click', onClick, { capture: true, passive: true })
navigation.addEventListener('navigate', onNavigate)
addEventListener('pointerdown', onTouch, { capture: true, passive: true })
addEventListener('keydown', onTouch, { capture: true, passive: true })
addEventListener('pagehide', onLeave)
addEventListener('DOMContentLoaded', () => {
  let load = pageLoad()
  if (load) settling = waitToSettle(() => lookOf(load), settle)
})

function onInput(event: Event) {
  // Shadow DOM hides the real field from `event.target`.
  let field = event.composedPath()[0]
  // Scripts can fake typing. Only a real person starts a form.
  if (!event.isTrusted || !isField(field)) return
  let filled = edited(field)
  if (filled === undefined) return

  let next = { url: location.href, filled, at: Date.now() }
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
  else if (!saysClose(buttonText(button))) passed(form)
}

/** A step may be too short to be tracked. Only the service worker knows if it is part of a form. */
function mayBeListed(form: Form): boolean {
  return isListed(form) || isOnlyStep(form)
}

function startWatching(form: Form, button: HTMLElement | null) {
  sending?.stop()
  passed(form)
  // Worked out now, because the page may clear the form or change its address next.
  let url = last?.url ?? location.href
  let looksSent = watchLook(form, () => countAnswers(form), last ? button : null)
  // Going to the next step finishes nothing, unless it opens a page that shows otherwise.
  if (button && saysNext(buttonText(button))) looksSent = () => false
  settle()
  sending = { form, url, button, looksSent, stop: watch(looksSent, onSent) }
}

/** Chrome is about to load a form's answer here, even if the page sent it with `form.submit()`. */
function onNavigate(event: NavigateEvent) {
  // The event also holds the answers themselves, in `formData`. They are never read.
  let form = formOf(event.sourceElement)
  if (!event.isTrusted || !form || !mayBeListed(form)) return
  let opens = canReopen(form, event.sourceElement)
  let url = last?.url ?? location.href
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
  send({ type: 'finish', url: sending.url })
  finished(sending.form)
  stopWatching()
  // The next edit starts a new form, even if as many fields are filled.
  last = undefined
}

/**
 * Once you do something else, the form may go because of that, as when you close a dialog. This only
 * needs to know that a key or button was pressed, so it never looks at which one.
 */
function onTouch(event: Event) {
  if (!sending || !event.isTrusted) return
  if (sending.button && event.composedPath().includes(sending.button)) return
  if (sending.looksSent()) onSent()
  else stopWatching()
}

function stopWatching() {
  sending?.stop()
  sending = undefined
}

function onLeave() {
  settling?.leave()
  // The page moved on by itself after sending a form, so the next page settles it.
  if (sending?.looksSent()) onSent()
  else if (sending && !hasError()) sendSubmit(sending.url, true)
  stopWatching()
  if (!last && !showsForm) return
  // The Back button can bring this page back, and then the next edit has to be sent again.
  last = undefined
  send({ type: 'leave' })
}

/**
 * Tells how this page looks, once. Any page may be the answer to a submit, and only the service
 * worker knows if one was waiting. An edit or a submit here comes after that, so it can't wait.
 */
function settle() {
  if (!settling) return
  settling.stop()
  settling = undefined
  // Chrome may load a link ahead of time, while you are still on the page before it.
  if ('prerendering' in document && document.prerendering) return
  let load = pageLoad()
  if (!load) return
  showsForm = hasForm()
  send({
    type: 'arrive',
    url: location.href,
    ...cameFrom(),
    isEnd: looksFinished(load),
    hasForm: showsForm,
    canReopen: load.redirectCount > 0,
  })
}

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
