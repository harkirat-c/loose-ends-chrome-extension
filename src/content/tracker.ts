import { fieldKind, type Field } from './fields'
import { formKind, type FormKind } from './forms'

export type Progress = { url: string; filled: number; at: number }

let sensitiveForms = new Set<FormKind>(['login', 'payment', 'code'])

// Often enough to keep "how long ago" right, without a message for every key press.
let resendAfter = 30_000

/** Remembers which fields the user edits on this page. */
export function createTracker() {
  let started = new Map<HTMLFormElement, Set<Field>>()
  // Once sensitive, always sensitive: "Show password" turns a password into an ordinary text box.
  let skipped = new WeakSet<HTMLFormElement | Field>()

  /** Notes an edit. Gives back how many fields are filled, or undefined if it isn't tracked. */
  function edited(field: Field): number | undefined {
    let form = field.form
    if (!form || skipped.has(form) || skipped.has(field)) return undefined
    let fields = started.get(form) ?? new Set()

    if (!fields.has(field)) {
      let kind = formKind(form)
      if (sensitiveForms.has(kind)) {
        skipped.add(form)
        return started.delete(form) ? mostFilled(started) : undefined
      }
      if (kind !== 'trackable') return undefined
      if (fieldKind(field) !== 'ordinary') {
        skipped.add(field)
        return undefined
      }
      started.set(form, fields.add(field))
    }
    return mostFilled(started)
  }

  /** Whether a form is surely the one its page is listed for, since a page is listed only once. */
  function isListed(form: HTMLFormElement): boolean {
    if (skipped.has(form)) return false
    // It may hold answers from an earlier visit, which the browser put back.
    if (!started.has(form) && formKind(form) !== 'trackable') return false
    let others = new Map([...started].filter(([other]) => other !== form))
    return others.size === 0 || countAnswers(form) > mostFilled(others)
  }

  /** Counts the answers in one form that the user typed on this page. */
  function countAnswers(form: HTMLFormElement): number {
    return countFilled(started.get(form))
  }

  return { edited, isListed, countAnswers }
}

/** A page is one entry, so it reports the form that is furthest along. */
function mostFilled(started: Map<HTMLFormElement, Set<Field>>): number {
  let counts = [...started]
    .filter(([form]) => form.isConnected)
    .map(([, fields]) => countFilled(fields))
  return Math.max(0, ...counts)
}

function countFilled(fields = new Set<Field>()): number {
  return [...fields].filter(isFilled).length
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
