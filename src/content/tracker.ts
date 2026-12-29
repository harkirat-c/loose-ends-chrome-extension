import { describe, fieldKind, isField, type Field } from './fields'
import { formKind, type FormKind } from './forms'
import { controlsOf, formFor, partsOf, type Form } from './groups'

export type Progress = { url: string; filled: number; at: number }

let sensitiveForms = new Set<FormKind>(['login', 'payment', 'code'])
// Too little to track by themselves, but not if they follow a step that was.
let smallSteps = new Set<FormKind>(['short', 'widget'])

// Often enough to keep "how long ago" right, without a message for every key press.
let resendAfter = 30_000

/** The fields you filled in, each with the words that describe it on the page. */
type Answers = Map<Field, string>

/** Remembers which fields the user edits on this page. */
export function createTracker() {
  let started = new Map<Form, Answers>()
  // Once sensitive, always sensitive: "Show password" turns a password into an ordinary text box.
  let skipped = new WeakSet<Element>()
  let uncounted = new WeakSet<Field>()
  // A form may grow while you type, so what came before it could be tracked still counts.
  let typed = new WeakSet<Field>()
  // Many sites swap one step of a form for the next without loading a page.
  let left: Form | undefined
  let earlier = new WeakSet<Field>()

  /** Notes an edit. Gives back how many fields are filled, or undefined if it isn't tracked. */
  function edited(field: Field): number | undefined {
    let form = formFor(field)
    if (!form || skipped.has(form) || skipped.has(field) || uncounted.has(field)) return undefined
    earlier.delete(field)

    if (!started.get(form)?.has(field)) {
      let kind = formKind(form)
      if (sensitiveForms.has(kind) || isSkipped(form)) {
        for (let part of partsOf(form)) skipped.add(part)
        if (countAnswers(form) === 0) return undefined
        started.delete(form)
        return mostFilled()
      }
      if (fieldKind(field) !== 'ordinary') {
        uncounted.add(field)
        return undefined
      }
      typed.add(field)
      if (kind !== 'trackable' && !(smallSteps.has(kind) && isUnderWay(form))) return undefined
      for (let part of controlsOf(form)) {
        if (isField(part) && typed.has(part)) addAnswer(form, part)
      }
    }
    return mostFilled()
  }

  function addAnswer(form: Form, field: Field) {
    if (isNextStep(form)) carryOver(form)
    let answers = started.get(form) ?? new Map<Field, string>()
    let words = describe(field)
    // Going back to a step may draw it again, with new fields for the same answers.
    for (let [other, otherWords] of answers) {
      if (!other.isConnected && words !== '' && otherWords === words) answers.delete(other)
    }
    started.set(form, answers.set(field, words))
  }

  /** Notes that a button in a form was pressed, so what takes its place may be another step of it. */
  function passed(form: Form) {
    if (started.has(form)) left = form
  }

  /** Forgets a form that was sent, so that the next one starts afresh. */
  function finished(form: Form) {
    started.delete(form)
    if (left) started.delete(left)
    left = undefined
  }

  /** Whether a form is surely the one its page is listed for, since a page is listed only once. */
  function isListed(form: Form): boolean {
    if (isSkipped(form)) return false
    let kind = formKind(form)
    if (isNextStep(form) && (kind === 'trackable' || smallSteps.has(kind))) carryOver(form)
    // The part of the page around loose fields may by now show others.
    if (!(form instanceof HTMLFormElement) && countAll(form) === 0) return false
    // It may hold answers from an earlier visit, which the browser put back.
    if (!started.has(form) && kind !== 'trackable') return false
    let isOnly = [...started.keys()].every((other) => other === form)
    return isOnly || countAll(form) > mostFilled(form)
  }

  /** Whether a form took the place of the one whose button was pressed last. */
  function isNextStep(form: Form): boolean {
    if (!left) return false
    let answers = [...(started.get(left)?.keys() ?? [])]
    if (left === form) return !isReal(form) && answers.some((field) => !field.isConnected)
    let parts = isReal(left) ? [left] : answers
    return !parts.some((part) => part.isConnected && part.checkVisibility())
  }

  function isUnderWay(form: Form): boolean {
    return countAll(form) > 0 || isNextStep(form)
  }

  function carryOver(form: Form) {
    if (!left) return
    let answers = started.get(form) ?? new Map<Field, string>()
    for (let [field, words] of started.get(left) ?? []) {
      if (left === form && field.isConnected) continue
      earlier.add(field)
      answers.set(field, words)
    }
    started.delete(left)
    started.set(form, answers)
    left = undefined
  }

  /** Forgets every answer, once an app shows another page. What was sensitive before still is. */
  function forget() {
    started.clear()
    typed = new WeakSet()
    left = undefined
    earlier = new WeakSet()
  }

  /** Whether any field you filled in is still on screen. */
  function isShown(): boolean {
    let fields = [...started.values()].flatMap((answers) => [...answers.keys()])
    return fields.some((field) => field.isConnected && field.checkVisibility())
  }

  /** A page is one entry, so it reports the form that is furthest along. */
  function mostFilled(except?: Form): number {
    let forms = [...started.keys()].filter((form) => form.isConnected && form !== except)
    return Math.max(0, ...forms.map(countAll))
  }

  /** Counts the answers in one form that the user typed on this page, on every step. */
  function countAll(form: Form): number {
    // A `<form>` keeps the fields its steps take away. Loose ones may have been a different form.
    return countFilled(form, (field) => isReal(form) || field.isConnected || earlier.has(field))
  }

  /** Counts the answers on the step that is shown now. */
  function countAnswers(form: Form): number {
    return countFilled(form, (field) => !earlier.has(field) && (isReal(form) || field.isConnected))
  }

  function countFilled(form: Form, counts: (field: Field) => boolean): number {
    return [...(started.get(form)?.keys() ?? [])].filter(counts).filter(isFilled).length
  }

  function isSkipped(form: Form): boolean {
    return partsOf(form).some((part) => skipped.has(part))
  }

  return { edited, passed, finished, forget, isListed, isShown, mostFilled, countAnswers }
}

function isReal(form: Form): boolean {
  return form instanceof HTMLFormElement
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
