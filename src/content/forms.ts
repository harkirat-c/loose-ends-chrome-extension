import {
  attribute,
  autofillTokens,
  choiceTypes,
  fieldKind,
  isField,
  toWords,
  type Field,
} from './fields'
import { controlsOf, isAtEdge, type Form } from './groups'

/**
 * Only `trackable` forms may be saved. A `widget` is a set of fields with no `<form>` and no button
 * to send them, such as filters or settings.
 */
export type FormKind = 'trackable' | 'login' | 'payment' | 'code' | 'search' | 'short' | 'widget'

let minFields = 2
// Logins and searches rarely ask you to type more than this besides the password or search term.
let fewTyped = 2
// Codes are at least this long when each digit has its own box.
let minCodeBoxes = 4

let payWords = /\b(pay|payment|checkout|purchase|buy now|place order|donate)\b/
let loginWords = /\b(log|sign) ?(in|on)\b/
let signUpWords = /\b(sign ?up|register|registration|create|join)\b/
let searchWords = /^(search|filter|find(?! out))\b/
let sendWords =
  /\b(submit|send|apply|save|finish|confirm|register|sign ?up|join|book|request|enroll?|create (my |an )?account)\b/
let stepWords = /\b(continue|next(?! (page|slide|month)))\b/
// "Save for later" and "Apply filters" don't send anything off.
let keepWords = /\b(draft|later|cancel|exit|search|filters?)\b/
// Fewer than the words above, because a thank-you page may offer "Sign up" or "Save".
let lastWords = /\b(submit|send|confirm|finish)\b/
let newWords = /\b(another|again|new|copy|shopping|browsing)\b/

export function formKind(form: Form): FormKind {
  let controls = controlsOf(form)
  let fields = controls.filter(isField)
  let kinds = fields.map(fieldKind)
  let ordinary = fields.filter((_, index) => kinds[index] === 'ordinary')
  let typed = ordinary.filter((field) => !isChoice(field))
  let passwords = kinds.filter((kind) => kind === 'password')
  let buttons = submitTexts(form, controls)
  let words = toWords([
    ...buttons,
    attribute(form, 'id'),
    attribute(form, 'name'),
    attribute(form, 'action').replace(/[?#].*/, ''),
  ])

  if (kinds.includes('payment') || payWords.test(words)) return 'payment'
  if (kinds.includes('code') || typed.filter(isCodeBox).length >= minCodeBoxes) return 'code'
  if (isLogin(fields.flatMap(autofillTokens), passwords.length, typed.length, words)) return 'login'
  if (kinds.includes('search') && typed.length <= fewTyped) return 'search'
  if (buttons.some((text) => searchWords.test(toWords([text])))) return 'search'
  if (countQuestions(ordinary) < minFields) return 'short'
  let canSend = buttons.some((text) => saysSend(text) || saysNext(text))
  return form instanceof HTMLFormElement || canSend ? 'trackable' : 'widget'
}

/**
 * Whether a form is one step of many, with too few fields to be tracked by itself: a single
 * question, or a last check of your answers. Its buttons are all that tell it from a newsletter.
 */
export function isStep(form: Form): boolean {
  if (isAtEdge(form) || formKind(form) !== 'short') return false
  // With no form around it, a "Next" button more often belongs to a slideshow.
  let words = form instanceof HTMLFormElement ? [lastWords, stepWords] : [lastWords]
  let texts = controlsOf(form).filter(isButton).map((button) => toWords([buttonText(button)]))
  return texts.some((text) => words.some((word) => word.test(text)) && !newWords.test(text))
}

/** Whether a button goes to a form's next step. */
export function saysNext(text: string): boolean {
  return stepWords.test(toWords([text]))
}

/** Whether a button gives up on a form, so what comes after isn't part of it. */
export function saysClose(text: string): boolean {
  return /\b(cancel|close|discard)\b/.test(toWords([text]))
}

/** Whether a button sends its form off, rather than keeping it or going to the next step. */
export function saysSend(text: string): boolean {
  let words = toWords([text])
  return sendWords.test(words) && !saysNext(text) && !keepWords.test(words)
}

// A form that could be either a login or a sign-up counts as a login, so it is never saved.
function isLogin(tokens: string[], passwords: number, typed: number, words: string): boolean {
  if (tokens.includes('current-password')) return true

  let saysLogin = loginWords.test(words)
  let signsUp = tokens.includes('new-password') || passwords > 1 || signUpWords.test(words)
  if (signsUp && !saysLogin) return false
  if (passwords > 0 && saysLogin) return true
  let asksForUser = passwords > 0 || saysLogin || tokens.includes('username')
  return asksForUser && typed <= fewTyped
}

/** A group of radio buttons is one question. */
function countQuestions(fields: Field[]): number {
  return new Set(fields.map((field) => (field.type === 'radio' ? field.name : field))).size
}

function isChoice(field: Field): boolean {
  return field instanceof HTMLSelectElement || choiceTypes.has(field.type)
}

function isCodeBox(field: Field): boolean {
  return field instanceof HTMLInputElement && field.maxLength === 1
}

/** Sites that submit with JavaScript may have no submit button, so fall back to any button. */
function submitTexts(form: Form, controls: Element[]): string[] {
  let buttons = controls.filter(isButton)
  // Outside a form, every plain `<button>` calls itself a submit button.
  let submits = form instanceof HTMLFormElement ? buttons.filter(isSubmit) : []
  return (submits.length > 0 ? submits : buttons).map(buttonText)
}

export function isButton(node: unknown): node is HTMLElement {
  return (
    node instanceof HTMLButtonElement ||
    (node instanceof HTMLInputElement && ['submit', 'button'].includes(node.type)) ||
    (node instanceof HTMLElement && node.matches('[role="button"]'))
  )
}

export function isSubmit(button: HTMLElement): boolean {
  if (!(button instanceof HTMLButtonElement || button instanceof HTMLInputElement)) return false
  return button.type === 'submit'
}

export function buttonText(button: HTMLElement): string {
  let text = button instanceof HTMLInputElement ? button.value : button.textContent
  return attribute(button, 'aria-label') || text.trim()
}
