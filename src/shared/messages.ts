import type { Edit } from './entries'
import { cleanUrl } from './url'

/** What a content script sends when a form is edited. It never includes what was typed. */
export type EditMessage = {
  type: 'edit'
  url: string
  title: string
  filled: number
}

/** What a content script sends when its page goes away. */
export type LeaveMessage = { type: 'leave' }

/** What the panel can ask for: replace a damaged list, or take one form off the list. */
export type Command = { type: 'start-again' } | { type: 'remove'; url: string }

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
  let { type, url, title, filled } = partsOf(message)
  if (type !== 'edit' || typeof url !== 'string' || typeof title !== 'string') return undefined
  if (typeof filled !== 'number' || !Number.isInteger(filled) || filled < 0) return undefined

  let tab = sender.tab?.id
  let link = cleanUrl(url)
  if (tab === undefined || !link || link.length > maxUrl) return undefined
  if (new URL(link).origin !== sender.origin) return undefined
  return { url: link, title: tidy(title), filled, tab, at }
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
  let { type, url } = partsOf(message)
  if (type === 'start-again') return { type }
  if (type === 'remove' && typeof url === 'string') return { type, url }
  return undefined
}

function partsOf(message: unknown): Partial<Record<keyof EditMessage, unknown>> {
  return typeof message === 'object' && message !== null ? message : {}
}

function tidy(title: string): string {
  return title.trim().replace(/\s+/g, ' ').slice(0, maxTitle)
}
