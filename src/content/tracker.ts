import { fieldKind, type Field } from './fields'
import { formKind, type FormKind } from './forms'

export type Progress = { url: string; filled: number; at: number }

let sensitiveForms = new Set<FormKind>(['login', 'payment', 'code'])

// Often enough to keep "how long ago" right, without a message for every key press.
let resendAfter = 30_000

/**
 * Returns a function to call with each field the user edits. It gives back how many fields are
 * filled in, or undefined if the edit should not be tracked.
 */
export function createTracker() {
  let edited = new Map<HTMLFormElement, Set<Field>>()
  // Once sensitive, always sensitive: "Show password" turns a password into an ordinary text box.
  let skipped = new WeakSet<HTMLFormElement | Field>()

  return (field: Field): number | undefined => {
    let form = field.form
    if (!form || skipped.has(form) || skipped.has(field)) return undefined
    let fields = edited.get(form) ?? new Set()

    if (!fields.has(field)) {
      let kind = formKind(form)
      if (sensitiveForms.has(kind)) {
        skipped.add(form)
        return edited.delete(form) ? mostFilled(edited) : undefined
      }
      if (kind !== 'trackable') return undefined
      if (fieldKind(field) !== 'ordinary') {
        skipped.add(field)
        return undefined
      }
      edited.set(form, fields.add(field))
    }
    return mostFilled(edited)
  }
}

/** A page is one entry, so it reports the form that is furthest along. */
function mostFilled(edited: Map<HTMLFormElement, Set<Field>>): number {
  let counts = [...edited]
    .filter(([form]) => form.isConnected)
    .map(([, fields]) => [...fields].filter(isFilled).length)
  return Math.max(0, ...counts)
}

/** The only place a value is looked at, and only to see whether there is one. */
function isFilled(field: Field): boolean {
  if (field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(field.type)) {
    return field.checked
  }
  return field.value.trim() !== ''
}

export function shouldSend(last: Progress | undefined, next: Progress): boolean {
  if (last?.url !== next.url || last.filled !== next.filled) return true
  return next.at - last.at >= resendAfter
}
