export type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

/** Only `ordinary` fields may be counted. The rest are sensitive, or not filled in by hand. */
export type FieldKind = 'ordinary' | 'password' | 'payment' | 'code' | 'search' | 'ignored'

let buttonTypes = new Set(['hidden', 'submit', 'button', 'reset', 'image'])
export let choiceTypes = new Set(['checkbox', 'radio', 'range', 'color', 'file'])

let searchNames = new Set(['q', 'query', 'search', 'keyword', 'keywords'])

// Checked in order: a card's security code is often typed as a password, and so is a PIN.
let hints: [FieldKind, RegExp][] = [
  [
    'payment',
    // Health, ID and similar cards belong to ordinary applications.
    /(?<!\b(id|identity|health|insurance|medicare|library|student|membership|loyalty|green) )\bcard ?(number|num|no|holder|expiry|exp|security)\b/,
  ],
  [
    'payment',
    /\b(name on card|cc ?(number|num|name|exp|csc|cvc|cvv)|cvv2?|cvc2?|iban|sort ?code|routing ?number)\b/,
  ],
  [
    'code',
    /\b(otp\d*|totp|[2m]fa|one ?time ?(code|password|passcode)|(verification|security|authentication|sms) ?code|passcode|pin(?! ?code))\b/,
  ],
  ['password', /\b(password|passwd|pwd|passphrase)\b/],
]

export function isField(node: unknown): node is Field {
  return (
    node instanceof HTMLInputElement ||
    node instanceof HTMLSelectElement ||
    node instanceof HTMLTextAreaElement
  )
}

export function fieldKind(field: Field): FieldKind {
  if (buttonTypes.has(field.type)) return 'ignored'
  // Sensitive kinds come before locked fields, so a locked password still marks its form as a login.
  let sensitive = autofillKind(field) ?? hintedKind(field)
  if (sensitive) return sensitive
  if (field.matches(':disabled, [readonly]')) return 'ignored'
  return isSearch(field) ? 'search' : 'ordinary'
}

function autofillKind(field: Field): FieldKind | undefined {
  let tokens = autofillTokens(field)
  if (tokens.some((token) => token.startsWith('cc-'))) return 'payment'
  if (tokens.includes('one-time-code')) return 'code'
  if (tokens.includes('current-password') || tokens.includes('new-password')) return 'password'
  return undefined
}

export function autofillTokens(field: Field): string[] {
  return attribute(field, 'autocomplete').toLowerCase().split(/\s+/)
}

function hintedKind(field: Field): FieldKind | undefined {
  // Long answers and choices mention these words without asking for them, as in "Show password".
  if (field instanceof HTMLTextAreaElement || choiceTypes.has(field.type)) return undefined
  let words = toWords([field.name, field.id, attribute(field, 'placeholder'), labelText(field)])
  let hint = hints.find(([, pattern]) => pattern.test(words))
  return hint?.[0] ?? (field.type === 'password' ? 'password' : undefined)
}

function isSearch(field: Field): boolean {
  return (
    field.type === 'search' ||
    searchNames.has(field.name.toLowerCase()) ||
    /^search\b/i.test(attribute(field, 'placeholder') || attribute(field, 'aria-label')) ||
    field.matches('[role="searchbox"], [role="search"] *, search *')
  )
}

/** What a field asks for, to tell it is the same one after a page draws it again. */
export function describe(field: Field): string {
  return [field.name, attribute(field, 'placeholder'), labelText(field)].join(' ').trim()
}

function labelText(field: Field): string {
  let ids = attribute(field, 'aria-labelledby').split(/\s+/).filter(Boolean)
  let root = field.getRootNode()
  // A field removed from the page has no document to look labels up in.
  let scope = root instanceof Document || root instanceof ShadowRoot ? root : undefined
  return [
    attribute(field, 'aria-label'),
    ...Array.from(field.labels ?? [], (label) => label.textContent),
    ...ids.map((id) => scope?.getElementById(id)?.textContent ?? ''),
  ].join(' ')
}

export function attribute(element: Element, name: string): string {
  return element.getAttribute(name)?.trim() ?? ''
}

/** Turns names such as `cardNumber` and `card_number` into `card number`. */
export function toWords(parts: string[]): string {
  return parts
    .join(' | ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[\s_\-.[\]]+/g, ' ')
}
