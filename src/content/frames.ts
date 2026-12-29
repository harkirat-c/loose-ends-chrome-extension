import {
  recordArrival,
  recordEdit,
  recordFinish,
  recordSubmit,
  type Entries,
  type Entry,
} from '../shared/entries'
import type { Note } from '../shared/messages'

/** Follows the forms in a page's frames by the same rules as the list, with each frame as a tab. */
export function createFrames() {
  // Only ever in memory. The list knows the page around a frame, not the frame.
  let entries: Entries = []
  let elements = new Map<number, Element>()
  let withForm = new Set<number>()
  let takesCards = false

  /** Takes in what a frame has said. Gives back whether that finished its form. */
  function heard(note: Note): boolean {
    if (note.type === 'edit') findElement(note.tab)
    if (note.type === 'arrive') {
      if (note.hasForm) withForm.add(note.tab)
      else withForm.delete(note.tab)
    }
    if (note.type === 'payment') takesCards = true
    let next = record(entries, note)
    entries = next.filter(({ removed }) => !removed)
    return entries.length < next.length
  }

  /** While you type in a frame, the page around it sees the frame itself as focused. */
  function findElement(frame: number) {
    let { activeElement, body } = document
    if (activeElement && activeElement !== body) elements.set(frame, activeElement)
  }

  /** Counts the answers in the form that is furthest along. */
  function filled(): number {
    return Math.max(0, ...entries.filter(isOpen).map((entry) => entry.filled))
  }

  /** Whether a form you filled in is still on screen. */
  function isShown(): boolean {
    return entries.some(isOpen)
  }

  function isOpen({ tabs }: Entry): boolean {
    return tabs.some((frame) => elements.get(frame)?.checkVisibility() ?? true)
  }

  function hasForm(): boolean {
    let frames = [...document.querySelectorAll('iframe')]
    return withForm.size > 0 && frames.some((frame) => frame.checkVisibility())
  }

  /** Whether any frame has asked for a card. Checkouts often put only the card in one. */
  function hasPayment(): boolean {
    return takesCards
  }

  /** Forgets every answer, once an app shows another page around its frames. */
  function forget() {
    entries = []
  }

  return { heard, filled, isShown, hasForm, hasPayment, forget }
}

function record(entries: Entries, note: Note): Entries {
  switch (note.type) {
    case 'edit':
      return recordEdit(entries, note)
    case 'submit':
      return recordSubmit(entries, note)
    case 'finish':
      return recordFinish(entries, note)
    case 'arrive':
      return recordArrival(entries, note)
    case 'payment':
      return entries
  }
}
