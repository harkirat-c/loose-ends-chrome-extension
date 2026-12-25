import type { EditMessage } from '../shared/messages'
import { isField } from './fields'
import { createTracker, shouldSend, type Progress } from './tracker'

let track = createTracker()
let last: Progress | undefined

// Listening on the window first means a page can't stop the event before it gets here.
addEventListener('input', onInput, { capture: true, passive: true })

function onInput(event: Event) {
  // Shadow DOM hides the real field from `event.target`.
  let field = event.composedPath()[0]
  // Scripts can fake typing. Only a real person starts a form.
  if (!event.isTrusted || !isField(field)) return
  let filled = track(field)
  if (filled === undefined) return

  let next = { url: location.href, filled, at: Date.now() }
  if (!shouldSend(last, next)) return
  last = next
  let message: EditMessage = { type: 'edit', url: next.url, title: document.title, filled }
  chrome.runtime.sendMessage(message).catch((error: unknown) => {
    console.error('Loose Ends could not save this form', error)
  })
}
