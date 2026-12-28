import { attribute } from './fields'

/** Whether a submit only closes a dialog, which its Cancel button may do too. */
export function closesDialog(form: HTMLFormElement, button: Element | null): boolean {
  // Attributes are read, because a field named "method" hides `form.method`.
  let method = (button && attribute(button, 'formmethod')) || attribute(form, 'method')
  return method.toLowerCase() === 'dialog'
}

/** The form that made the browser go to another page, if one did. A link or script gives none. */
export function formOf(source: Element | null): HTMLFormElement | null {
  if (source instanceof HTMLFormElement) return source
  if (source instanceof HTMLButtonElement || source instanceof HTMLInputElement) return source.form
  return null
}
