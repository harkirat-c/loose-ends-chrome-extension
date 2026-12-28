import { formKind, type FormKind } from './forms'

type Load = Pick<PerformanceNavigationTiming, 'type' | 'responseStatus'>

// Any of these means there is more to do. Searches and one-field newsletter forms are on every page.
let unfinished = new Set<FormKind>(['trackable', 'login', 'payment', 'code'])

// Sites write class names in English, whatever language the page is in.
let errorParts = '[class*="error" i], [class*="invalid" i], [class*="alert-danger" i]'
// Longer text is more likely a part of the page than a message.
let maxError = 300
let errorWords = /\b(error|failed|failure|wrong|invalid|expired|denied|not found|try again)\b/i

/** Whether this page could be the end of a submit: it loaded well, with no error or form to fill in. */
export function looksFinished({ type, responseStatus }: Load): boolean {
  let isAnswer = type === 'navigate' && responseStatus >= 200 && responseStatus < 400
  return isAnswer && !hasError() && !shownForms().some((kind) => unfinished.has(kind))
}

/** Whether there is a form to fill in, such as the same one sent back to be fixed. */
export function hasForm(): boolean {
  return shownForms().includes('trackable')
}

function hasError(): boolean {
  let headings = [document.title, ...shownTexts('h1')]
  if (headings.some((heading) => errorWords.test(heading))) return true
  if (shown('[aria-invalid="true"]').length > 0) return true
  return shownTexts(errorParts).some((text) => text !== '' && text.length <= maxError)
}

function shownForms(): FormKind[] {
  return [...document.querySelectorAll('form')].filter(isShown).map(formKind)
}

function shownTexts(selector: string): string[] {
  return shown(selector).map((element) => element.textContent.trim())
}

function shown(selector: string): Element[] {
  return [...document.querySelectorAll(selector)].filter(isShown)
}

function isShown(element: Element): boolean {
  return element.checkVisibility()
}

/**
 * What led to this page: the site, unless it hides that, and Chrome's own random ID for the visit.
 * Chrome only gives the ID if it was on this same site.
 */
export function cameFrom(): { from: string; visit: string | undefined } {
  let from = URL.parse(document.referrer)?.origin ?? ''
  return { from, visit: navigation.activation?.from?.id }
}
