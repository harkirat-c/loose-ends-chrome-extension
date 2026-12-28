import { isField } from './fields'

/** A `<form>`, or the part of the page around fields that have none. */
export type Form = HTMLElement

let areas = '[role="form"], dialog, [role$="dialog"], main, [role="main"]'
// These hold menus, searches and newsletters, and are the same on every page of a site.
let edges = 'header, nav, aside, footer'

/** The form that a field or button belongs to. */
export function formFor(part: Element): Form | null {
  let form =
    isField(part) || part instanceof HTMLButtonElement ? part.form : part.closest('form')
  let area = form ?? part.closest<Form>(areas)
  return area ?? (isAtEdge(part) ? null : part.closest('body'))
}

export function isAtEdge(part: Element): boolean {
  return part.closest(edges) !== null && part.closest(areas) === null
}

export function controlsOf(form: Form): Element[] {
  if (form instanceof HTMLFormElement) {
    // A field named "elements" hides `form.elements`, so read it from the prototype.
    return Array.from(Reflect.get(HTMLFormElement.prototype, 'elements', form))
  }
  let controls = form.querySelectorAll('input, select, textarea, button, [role="button"]')
  return [...controls].filter((control) => formFor(control) === form)
}

/** What comes and goes with a form. The part of the page around loose fields often outlives them. */
export function partsOf(form: Form): Element[] {
  return form instanceof HTMLFormElement ? [form] : controlsOf(form).filter(isField)
}
