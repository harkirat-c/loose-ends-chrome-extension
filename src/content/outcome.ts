import { formKind, type FormKind } from './forms'

type Load = Pick<PerformanceNavigationTiming, 'type' | 'responseStatus'>

// Any of these means there is more to do. Searches and one-field newsletter forms are on every page.
let unfinished = new Set<FormKind>(['trackable', 'login', 'payment', 'code'])

// Sites write class names in English, whatever language the page is in.
let errorParts = '[class*="error" i], [class*="invalid" i], [class*="alert-danger" i]'
let busyParts =
  '[aria-busy="true"], progress, [role="progressbar"], [class*="spinner" i], [class*="loading" i]'
// Longer text is more likely a part of the page than a message.
let maxError = 300
let errorWords = /\b(error|failed|failure|wrong|invalid|expired|denied|not found|try again)\b/i

/** Whether this page could be the end of a submit: it loaded well, with no error or form to fill in. */
export function looksFinished({ type, responseStatus }: Load): boolean {
  let isAnswer = type === 'navigate' && responseStatus >= 200 && responseStatus < 400
  return isAnswer && !hasError() && !shownForms().some(isUnfinished)
}

/** Whether there is a form to fill in, such as the same one sent back to be fixed. */
export function hasForm(): boolean {
  return shownForms().some((form) => formKind(form) === 'trackable')
}

/**
 * Remembers how the page looks as it sends a form itself. The function it gives back tells whether
 * that seems to have worked: the form has gone or been emptied, and nothing else needs doing.
 */
export function watchLook(form: HTMLFormElement, countAnswers: () => number): () => boolean {
  let before = new Set(shownForms())
  let hadAnswers = countAnswers() > 0
  return () => {
    let isGone = !form.isConnected || !form.checkVisibility()
    let isEmptied = hadAnswers && countAnswers() === 0
    if (!isGone && !isEmptied) return false
    let added = shownForms().filter((other) => !before.has(other))
    return !hasError() && shown(busyParts).length === 0 && !added.some(isUnfinished)
  }
}

function isUnfinished(form: HTMLFormElement): boolean {
  return unfinished.has(formKind(form))
}

export function hasError(): boolean {
  let headings = [document.title, ...shownTexts('h1')]
  if (headings.some((heading) => errorWords.test(heading))) return true
  if (shown('[aria-invalid="true"]').length > 0) return true
  return shownTexts(errorParts).some((text) => text !== '' && text.length <= maxError)
}

/** A form that is still fading in counts as shown. */
function shownForms(): HTMLFormElement[] {
  return [...document.querySelectorAll('form')].filter((form) => form.checkVisibility())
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
