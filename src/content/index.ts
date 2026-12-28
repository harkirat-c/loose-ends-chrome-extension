import type { ArriveMessage, EditMessage, LeaveMessage, SubmitMessage } from '../shared/messages'
import { isField } from './fields'
import { cameFrom, hasForm, looksFinished } from './outcome'
import { opensHere } from './submit'
import { createTracker, shouldSend, type Progress } from './tracker'

let { edited, isListed } = createTracker()
let last: Progress | undefined

// Long enough for most pages to show their message or next form.
let settleTime = 1000
let settling: ReturnType<typeof setTimeout> | undefined
// Set if the form from an earlier page may have come back here, so leaving matters too.
let showsForm = false

// Listening on the window first means a page can't stop the event before it gets here.
addEventListener('input', onInput, { capture: true, passive: true })
addEventListener('submit', onSubmit, { capture: true })
addEventListener('pagehide', onLeave)
addEventListener('DOMContentLoaded', () => {
  settling = setTimeout(settle, settleTime)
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
  // Worked out now, because the page may clear the form or change its address next.
  if (!isListed(form) || !opensHere(form, event.submitter)) return
  let url = last?.url ?? location.href
  // By then the page has had its turn, and may have stopped the submit to handle it itself.
  setTimeout(() => {
    if (event.defaultPrevented) return
    settle()
    send({ type: 'submit', url, visit: navigation.currentEntry?.id })
  })
}

function onLeave() {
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
  if (settling === undefined) return
  clearTimeout(settling)
  settling = undefined
  // Chrome may load a link ahead of time, while you are still on the page before it.
  if ('prerendering' in document && document.prerendering) return
  let [load] = performance.getEntriesByType('navigation')
  if (!(load instanceof PerformanceNavigationTiming)) return
  showsForm = hasForm()
  send({
    type: 'arrive',
    url: location.href,
    ...cameFrom(),
    isEnd: looksFinished(load),
    hasForm: showsForm,
  })
}

function send(message: EditMessage | SubmitMessage | LeaveMessage | ArriveMessage) {
  chrome.runtime.sendMessage(message).catch((error: unknown) => {
    console.error('Loose Ends could not update the list', error)
  })
}
