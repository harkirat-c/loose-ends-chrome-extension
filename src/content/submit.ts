import { attribute } from './fields'

// Loose Ends runs in the page's top frame, so these all load the answer in place of the page.
let sameTab = new Set(['', '_self', '_top', '_parent'])

/**
 * Whether a form's answer loads in this tab, where it can be seen. A button's own settings win.
 * Attributes are read, because a field named "action" hides `form.action`.
 */
export function opensHere(form: HTMLFormElement, button: Element | null): boolean {
  let read = (name: string) =>
    (button && attribute(button, `form${name}`)) || attribute(form, name)
  let base = document.querySelector('base[target]')
  let target = read('target') || (base ? attribute(base, 'target') : '')
  let address = URL.parse(read('action'), document.baseURI)
  return (
    sameTab.has(target.toLowerCase()) &&
    read('method').toLowerCase() !== 'dialog' &&
    ['http:', 'https:'].includes(address?.protocol ?? '')
  )
}
