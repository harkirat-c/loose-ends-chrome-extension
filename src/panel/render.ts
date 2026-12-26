import { seam, toThread } from './thread'
import { idleMinutes, type Item } from './view'

export type Problem = { title: string; detail: string; fix: string }

export let damaged: Problem = {
  title: 'Your list can’t be read',
  detail: 'The saved data is damaged, so new forms can’t be saved either.',
  fix: 'Delete it and start a new list',
}

export let unavailable: Problem = {
  title: 'Your list didn’t load',
  detail: 'Chrome couldn’t open the storage where it is kept.',
  fix: 'Try again',
}

export function renderProblem({ title, detail, fix }: Problem, onFix: () => void): Element[] {
  let button = document.createElement('button')
  button.type = 'button'
  button.dataset.key = fix
  button.textContent = fix
  button.addEventListener('click', onFix)
  return [renderHeading(title), text('p', detail), button]
}

export function renderSaveFailed(): Element {
  let notice = text(
    'p',
    'The last change couldn’t be saved, so this list may be out of date. It will be tried again the next time you edit a form.',
  )
  notice.className = 'notice'
  notice.dataset.key = 'notice'
  return notice
}

/** Builds the list. Titles come from web pages, so they only ever go in as text. */
export function render(items: Item[]): Element[] {
  if (items.length === 0) return renderEmpty()
  let list = document.createElement('ul')
  list.append(...items.map(renderItem))
  return [renderHeading(headline(items.length)), list]
}

function renderHeading(content: string): HTMLElement {
  let heading = text('h1', content)
  // Lets the panel move focus here when a button goes away. The Tab key still skips it.
  heading.tabIndex = -1
  return heading
}

function renderEmpty(): Element[] {
  let drawing = svg('svg', { class: 'thread seam moss', 'aria-hidden': 'true' })
  let { y, dashes } = seam
  drawing.append(svg('line', { x2: '100%', y1: y, y2: y, 'stroke-dasharray': dashes }))
  return [
    renderHeading(headline(0)),
    drawing,
    text('p', 'Forms you start and leave unfinished show up here.'),
    text('p', `One that is still open in a tab shows up after ${idleMinutes} minutes without edits.`),
  ]
}

function renderItem({ url, title, site, filled, detail, isOpen }: Item): HTMLElement {
  let heading = text('h2', title)
  // Lets the title's own language set its reading direction.
  heading.dir = 'auto'
  let row = document.createElement('li')
  row.dataset.key = url
  row.append(renderThread(filled, site), heading, text('p', site), text('p', detail))
  if (isOpen) {
    let open = text('p', 'Still open in a tab')
    open.className = 'open'
    row.append(open)
  }
  return row
}

function renderThread(filled: number, site: string): SVGElement {
  let { color, stitches, tail, width } = toThread(filled, site)
  // The number of fields is also given in words, so screen readers can skip the drawing.
  let drawing = svg('svg', { class: `thread ${color}`, width, 'aria-hidden': 'true' })
  drawing.append(svg('path', { d: stitches }), svg('path', { class: 'tail', d: tail }))
  return drawing
}

function svg(tag: 'svg' | 'path' | 'line', attributes: Record<string, string | number>): SVGElement {
  let element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (let [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value))
  return element
}

function headline(count: number): string {
  if (count === 0) return 'No forms left hanging'
  return count === 1 ? '1 form left hanging' : `${count} forms left hanging`
}

function text(tag: 'h1' | 'h2' | 'p', content: string): HTMLElement {
  let element = document.createElement(tag)
  element.textContent = content
  return element
}
