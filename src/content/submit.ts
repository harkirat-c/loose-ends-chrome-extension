import { attribute } from './fields'

// Loose Ends runs in the page's top frame, so these all load the answer in place of the page.
let sameTab = new Set(['', '_self', '_top', '_parent'])

/** Whether a form's answer loads in this tab, where it can be seen. */
export function opensHere(form: HTMLFormElement, button: Element | null): boolean {
  let base = document.querySelector('base[target]')
  let target = setting(form, button, 'target') || (base ? attribute(base, 'target') : '')
  let address = URL.parse(setting(form, button, 'action'), document.baseURI)
  return sameTab.has(target.toLowerCase()) && ['http:', 'https:'].includes(address?.protocol ?? '')
}

/** Whether a submit only closes a dialog, which its Cancel button may do too. */
export function closesDialog(form: HTMLFormElement, button: Element | null): boolean {
  return setting(form, button, 'method').toLowerCase() === 'dialog'
}

/** A button's own setting wins. Attributes are read, because a field named "action" hides `form.action`. */
function setting(form: HTMLFormElement, button: Element | null, name: string): string {
  return (button && attribute(button, `form${name}`)) || attribute(form, name)
}
