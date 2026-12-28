import { attribute } from './fields'
import { buttonText, isButton, isSubmit, saysNext, saysSend } from './forms'

/** Whether a submit only closes a dialog, which its Cancel button may do too. */
export function closesDialog(form: HTMLFormElement, button: Element | null): boolean {
  return methodOf(form, button) === 'dialog'
}

/** Whether a form's answer has an address of its own. One that was posted for may not open again. */
export function canReopen(form: HTMLFormElement, source: Element | null): boolean {
  return methodOf(form, source) !== 'post'
}

function methodOf(form: HTMLFormElement, button: Element | null): string {
  // Attributes are read, because a field named "method" hides `form.method`.
  let method = (button && attribute(button, 'formmethod')) || attribute(form, 'method')
  return method.toLowerCase()
}

/** The form that made the browser go to another page, if one did. A link or script gives none. */
export function formOf(source: Element | null): HTMLFormElement | null {
  if (source instanceof HTMLFormElement) return source
  if (source instanceof HTMLButtonElement || source instanceof HTMLInputElement) return source.form
  return null
}

/** The button in a click, if it seems to send its form, or go on, without giving a submit event. */
export function sendButton(path: EventTarget[]): HTMLElement | undefined {
  let button = path.find(isButton)
  if (!button || (isSubmit(button) && formOf(button))) return undefined
  let text = buttonText(button)
  return saysSend(text) || saysNext(text) ? button : undefined
}
