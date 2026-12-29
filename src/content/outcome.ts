import { fieldKind, isField } from './fields'
import { formKind, isStep, type FormKind } from './forms'
import { controlsOf, formFor, partsOf, type Form } from './groups'

export type Load = Pick<PerformanceNavigationTiming, 'type' | 'responseStatus'>

// Any of these means there is more to do. Searches and one-field newsletter forms are on every page.
let unfinished = new Set<FormKind>(['trackable', 'widget', 'login', 'payment', 'code'])

// Sites write class names in English, whatever language the page is in.
let errorParts = '[class*="error" i], [class*="invalid" i], [class*="alert-danger" i]'
let busyParts =
  '[aria-busy="true"], progress, [role="progressbar"], [class*="spinner" i], [class*="loading" i]'
// Longer text is more likely a part of the page than a message.
let maxError = 300
let fillable = 'form, input, select, textarea'
let buttons = 'button, input, [role="button"]'
let errorWords = /\b(error|failed|failure|wrong|invalid|expired|denied|not found|try again)\b/i

/** How far a page has got: still loading, showing something to do, or perhaps the end. */
export type Look = 'loading' | 'unfinished' | 'finished'

export function lookOf(load: Load): Look {
  if (!looksFinished(load)) return 'unfinished'
  // A file such as a picture, opened by itself, has no body.
  let isBlank = !document.querySelector('body')?.innerText.trim()
  return isBlank || isBusy() ? 'loading' : 'finished'
}

/** Whether this page could be the end of a submit: it loaded well, with no error or form to fill in. */
export function looksFinished({ type, responseStatus }: Load): boolean {
  let isAnswer = type === 'navigate' && responseStatus >= 200 && responseStatus < 400
  return isAnswer && !hasError() && !shownForms().some(isUnfinished) && !hasStep()
}

/** Whether there is a form to go on with, such as the next step or the same one sent back. */
export function hasForm(): boolean {
  return hasTrackable() || hasStep()
}

/** Whether a form is a step too short to be tracked, on a page with no other form it could be about. */
export function isOnlyStep(form: Form): boolean {
  return isStep(form) && !hasTrackable()
}

/** Whether the page asks for a card, whatever else is in the same form. */
export function hasPayment(): boolean {
  return shownParts(fillable).some((part) => isField(part) && fieldKind(part) === 'payment')
}

function hasTrackable(): boolean {
  return shownForms().some((form) => formKind(form) === 'trackable')
}

function hasStep(): boolean {
  return formsOf(shownParts(buttons)).some(isStep)
}

/**
 * Remembers how the page looks as it sends a form itself. The function it gives back tells whether
 * that seems to have worked: the form has gone or been emptied, and nothing else needs doing.
 *
 * A last step with no form and no fields has only its button that could go.
 */
export function watchLook(
  form: Form,
  countAnswers: () => number,
  button: Element | null = null,
): () => boolean {
  let fields = partsOf(form)
  let parts = fields.length > 0 || !button ? fields : [button]
  let before = new Set(shownParts(`${fillable}, ${buttons}`))
  // Some sites keep the form, and put their thank-you message inside it.
  let canEmpty = form instanceof HTMLFormElement && controlsOf(form).length > 0
  let isShown = () => parts.some((part) => part.checkVisibility())
  // The last step of a form may hide the fields of the steps before it.
  let wasShown = isShown()
  let hadAnswers = countAnswers() > 0
  return () => {
    let isGone = parts.length > 0 && !parts.some((part) => part.isConnected)
    let isBare = canEmpty && controlsOf(form).length === 0
    let isHidden = wasShown && !isShown()
    let isEmptied = hadAnswers && countAnswers() === 0
    if (!isGone && !isBare && !isHidden && !isEmptied) return false
    return !hasError() && !isBusy() && !hasNextStep(before)
  }
}

function isBusy(): boolean {
  // Pictures are often marked as loading too, long after the page itself is ready.
  return shown(busyParts).some((part) => !part.matches('img, picture, video, iframe'))
}

/** Whether there is something to go on with that wasn't there before. */
function hasNextStep(before: Set<Element>): boolean {
  let isNew = (part: Element) => !before.has(part)
  let added = (selector: string) => formsOf(shownParts(selector).filter(isNew)).filter(isNew)
  return added(fillable).some(isUnfinished) || added(buttons).some(isStep)
}

function isUnfinished(form: Form): boolean {
  return unfinished.has(formKind(form))
}

export function hasError(): boolean {
  let headings = [document.title, ...shownTexts('h1')]
  if (headings.some((heading) => errorWords.test(heading))) return true
  if (shown('[aria-invalid="true"]').length > 0) return true
  return shownTexts(errorParts).some((text) => text !== '' && text.length <= maxError)
}

/** A form that is still fading in counts as shown. */
function shownForms(): Form[] {
  return formsOf(shownParts(fillable))
}

function shownParts(selector: string): Element[] {
  return [...document.querySelectorAll(selector)].filter((part) => part.checkVisibility())
}

function formsOf(parts: Element[]): Form[] {
  return [...new Set(parts.map(formFor))].filter((form) => form !== null)
}

function shownTexts(selector: string): string[] {
  return shown(selector).map((element) => element.textContent.trim())
}

function shown(selector: string): Element[] {
  // Many pages keep errors and spinners in place all the time, and only make them see-through.
  let options = { opacityProperty: true, visibilityProperty: true }
  return [...document.querySelectorAll(selector)].filter((part) => part.checkVisibility(options))
}

/**
 * What led to this page: the site, unless it hides that, and Chrome's own random ID for the visit.
 * Chrome only gives the ID if it was on this same site.
 */
export function cameFrom(): { from: string; visit: string | undefined } {
  let from = URL.parse(document.referrer)?.origin ?? ''
  return { from, visit: navigation.activation?.from?.id }
}
