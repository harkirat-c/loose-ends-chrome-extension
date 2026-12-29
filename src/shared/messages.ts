import {
  isEnding,
  isVisit,
  type Arrival,
  type Edit,
  type Ending,
  type Finish,
  type Submit,
} from './entries'
import { cleanUrl } from './url'

/** What a content script sends when a form is edited. It never includes what was typed. */
export type EditMessage = {
  type: 'edit'
  url: string
  title: string
  filled: number
}

/** What a content script sends when the browser submits a form. */
export type SubmitMessage = {
  type: 'submit'
  url: string
  visit: string | undefined
  canReopen: boolean
}

/** What a content script sends when its page has sent a form itself, and that seems to have worked. */
export type FinishMessage = { type: 'finish'; url: string }

/** What a content script sends when its page goes away. */
export type LeaveMessage = { type: 'leave' }

/** What a content script sends once its page has loaded. */
export type ArriveMessage = {
  type: 'arrive'
  url: string
  from: string
  visit: string | undefined
  isEnd: boolean
  hasForm: boolean
  canReopen: boolean
}

/** What a frame sends when it asks for a card, so that the page around it isn't tracked either. */
export type PaymentMessage = { type: 'payment' }

/** A checked message about a form. For one in a frame, `tab` is the frame's ID. */
export type Note =
  | ({ type: 'edit' } & Edit)
  | ({ type: 'submit' } & Submit)
  | ({ type: 'finish' } & Finish)
  | ({ type: 'arrive' } & Arrival)
  | PaymentMessage

/** What the panel can ask for. `start-again` replaces a damaged list, and `undo` a removal. */
export type Command =
  | { type: 'start-again' }
  | { type: 'remove'; url: string; as: Ending }
  | { type: 'undo' }
  | { type: 'unmute'; site: string }

/** The sender details that Chrome fills in, so a page can't fake them. */
export type Sender = {
  origin?: string
  tab?: { id?: number | undefined }
}

let maxTitle = 200
// Browsers and servers rarely accept longer links than this.
let maxUrl = 2000

/** Checks a message about a form, or returns undefined to refuse it. */
export function readNote(message: unknown, sender: Sender, at: number): Note | undefined {
  let edit = readEdit(message, sender, at)
  if (edit) return { type: 'edit', ...edit }
  let submit = readSubmit(message, sender, at)
  if (submit) return { type: 'submit', ...submit }
  let finish = readFinish(message, sender, at)
  if (finish) return { type: 'finish', ...finish }
  let arrival = readArrival(message, sender, at)
  if (arrival) return { type: 'arrive', ...arrival }
  return partsOf(message).type === 'payment' ? { type: 'payment' } : undefined
}

/** Checks a message that crossed over from a web page, or returns undefined to refuse it. */
export function readEdit(message: unknown, sender: Sender, at: number): Edit | undefined {
  let { type, title, filled } = partsOf(message)
  let page = readPage(message, sender)
  if (type !== 'edit' || !page || typeof title !== 'string') return undefined
  if (typeof filled !== 'number' || !Number.isInteger(filled) || filled < 0) return undefined
  return { ...page, title: tidy(title), filled, at }
}

/** Checks a message about a submitted form, or returns undefined if it isn't one. */
export function readSubmit(message: unknown, sender: Sender, at: number): Submit | undefined {
  let { type, visit, canReopen } = partsOf(message)
  let page = readPage(message, sender)
  if (type !== 'submit' || !page) return undefined
  return { ...page, visit: isVisit(visit) ? visit : undefined, canReopen: canReopen === true, at }
}

/** Checks a message about a form its page sent, or returns undefined if it isn't one. */
export function readFinish(message: unknown, sender: Sender, at: number): Finish | undefined {
  let page = readPage(message, sender)
  return partsOf(message).type === 'finish' && page ? { ...page, at } : undefined
}

/** Checks a message about a page that has loaded, or returns undefined if it isn't one. */
export function readArrival(message: unknown, sender: Sender, at: number): Arrival | undefined {
  let { type, from, visit, isEnd, hasForm, canReopen } = partsOf(message)
  let page = readPage(message, sender)
  if (type !== 'arrive' || !page || typeof from !== 'string') return undefined
  if (typeof isEnd !== 'boolean' || typeof hasForm !== 'boolean') return undefined
  if (typeof canReopen !== 'boolean') return undefined
  let known = isVisit(visit) ? visit : undefined
  return { ...page, from, visit: known, isEnd, hasForm, canReopen, at }
}

/** Gives the page a message is about, unless Chrome says that it came from another site. */
function readPage(message: unknown, sender: Sender): { url: string; tab: number } | undefined {
  let { url } = partsOf(message)
  let tab = sender.tab?.id
  let link = typeof url === 'string' ? cleanUrl(url) : undefined
  if (tab === undefined || !link || link.length > maxUrl) return undefined
  return new URL(link).origin === sender.origin ? { url: link, tab } : undefined
}

/** Gives the tab whose page has gone, or undefined if this isn't a leave message. */
export function readLeave(message: unknown, sender: Sender): number | undefined {
  return partsOf(message).type === 'leave' ? sender.tab?.id : undefined
}

/**
 * Checks a command, or returns undefined to refuse it. Only the extension's own pages may send one.
 * Chrome fills in the origin, so a web page can't pass for the panel.
 */
export function readCommand(
  message: unknown,
  sender: Sender,
  extensionId: string,
): Command | undefined {
  if (sender.origin !== `chrome-extension://${extensionId}`) return undefined
  let { type, url, as, site } = partsOf(message)
  if (type === 'start-again' || type === 'undo') return { type }
  if (type === 'remove' && typeof url === 'string' && isEnding(as)) return { type, url, as }
  if (type === 'unmute' && typeof site === 'string') return { type, site }
  return undefined
}

type Part = keyof EditMessage | keyof ArriveMessage | 'as' | 'site'

function partsOf(message: unknown): Partial<Record<Part, unknown>> {
  return typeof message === 'object' && message !== null ? message : {}
}

function tidy(title: string): string {
  return title.trim().replace(/\s+/g, ' ').slice(0, maxTitle)
}
