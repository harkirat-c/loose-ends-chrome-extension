import { isEnding, type Edit, type Ending, type Submit } from './entries'
import { cleanUrl } from './url'

/** What a content script sends when a form is edited. It never includes what was typed. */
export type EditMessage = {
  type: 'edit'
  url: string
  title: string
  filled: number
}

/** What a content script sends when the browser submits a form. */
export type SubmitMessage = { type: 'submit'; url: string }

/** What a content script sends when its page goes away. */
export type LeaveMessage = { type: 'leave' }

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
  let page = readPage(message, sender)
  return partsOf(message).type === 'submit' && page ? { ...page, at } : undefined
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

function partsOf(message: unknown): Partial<Record<keyof EditMessage | 'as' | 'site', unknown>> {
  return typeof message === 'object' && message !== null ? message : {}
}

function tidy(title: string): string {
  return title.trim().replace(/\s+/g, ' ').slice(0, maxTitle)
}
