import { formKind, type FormKind } from './forms'

type Load = Pick<PerformanceNavigationTiming, 'type' | 'responseStatus'>

// Any of these means there is more to do. Searches and one-field newsletter forms are on every page.
let unfinished = new Set<FormKind>(['trackable', 'login', 'payment', 'code'])

/** Whether this page could be the end of a submit: it loaded well and has no other form to fill in. */
export function looksFinished({ type, responseStatus }: Load): boolean {
  let isAnswer = type === 'navigate' && responseStatus >= 200 && responseStatus < 400
  if (!isAnswer) return false
  let forms = [...document.querySelectorAll('form')]
  return !forms.some((form) => form.checkVisibility() && unfinished.has(formKind(form)))
}

/** The site whose page led here, or nothing if that isn't known, as when you type an address. */
export function cameFrom(): string {
  // Some sites hide where a visit came from, but Chrome still knows if it was this same site.
  if (navigation.activation?.from) return location.origin
  return URL.parse(document.referrer)?.origin ?? ''
}
