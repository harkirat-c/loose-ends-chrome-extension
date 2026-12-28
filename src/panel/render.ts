import { holes, seam, toThread } from './thread'
import { idleMinutes, type Item, type Undo } from './view'

export type Problem = { title: string; detail: string; fix: string }

export type Actions = {
  jumpBack: (url: string) => void
  done: (url: string, row: Element) => void
  dismiss: (url: string, row: Element) => void
  mute: (url: string) => void
  undo: () => void
  unmute: (site: string) => void
}

export let saveFailed =
  'The last change couldn’t be saved, so this list may be out of date. It will be tried again the next time you edit a form.'

export let jumpFailed = 'That form couldn’t be opened. Try again, or open the site yourself.'

export let removeFailed = 'That form couldn’t be taken off the list. Try again.'

export let muteFailed = 'That site couldn’t be muted. Try again.'

export let unmuteFailed = 'That site couldn’t be unmuted. Try again.'

export let undoFailed = 'That couldn’t be undone. Try again.'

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
  return [renderHeading(title), text('p', detail), renderButton(fix, onFix)]
}

export function renderNotice(words: string): Element {
  let notice = text('p', words)
  notice.className = 'notice'
  notice.dataset.key = words
  // Read out by screen readers as soon as it appears.
  notice.role = 'alert'
  return notice
}

/** Builds the list. Titles come from web pages, so they only ever go in as text. */
export function render(
  items: Item[],
  undo: Undo | undefined,
  muted: readonly string[],
  actions: Actions,
): Element[] {
  return [
    renderHeading(headline(items.length)),
    ...(undo ? [renderUndo(undo, actions)] : []),
    ...(items.length > 0 ? [renderList(items, actions)] : renderEmpty()),
    ...(muted.length > 0 ? [renderMuted(muted, actions)] : []),
  ]
}

let undoWords = { done: 'Done with', dismissed: 'Dismissed', muted: 'Muted' }

function renderUndo({ url, name, as }: Undo, actions: Actions): Element {
  let words = text('p', `${undoWords[as]} ${name}`)
  words.role = 'status'
  let button = renderButton('Undo', actions.undo)
  button.ariaLabel = `Undo, bring back ${name}`
  let bar = document.createElement('div')
  bar.className = 'undo'
  bar.dataset.key = `${as} ${url}`
  bar.append(words, button)
  return bar
}

function renderList(items: Item[], actions: Actions): Element {
  let list = document.createElement('ul')
  list.append(...items.map((item) => renderItem(item, actions)))
  return list
}

function renderHeading(content: string): HTMLElement {
  let heading = text('h1', content)
  // Lets the panel move focus here when a button goes away. The Tab key still skips it.
  heading.tabIndex = -1
  return heading
}

function renderEmpty(): Element[] {
  return [
    renderSeam('moss', seam.dashes),
    text('p', 'Forms you start and leave unfinished show up here.'),
    text('p', `One that is still open in a tab shows up after ${idleMinutes} minutes without edits.`),
  ]
}

function renderSeam(look: string, dashes: string): SVGElement {
  let drawing = svg('svg', { class: `thread seam ${look}`, 'aria-hidden': 'true' })
  drawing.append(svg('line', { x2: '100%', y1: seam.y, y2: seam.y, 'stroke-dasharray': dashes }))
  return drawing
}

function renderMuted(muted: readonly string[], { unmute }: Actions): Element {
  let list = document.createElement('ul')
  // In order of name, so a site is easy to find.
  for (let site of muted.toSorted()) {
    let button = renderButton('Unmute', () => {
      unmute(site)
    })
    button.ariaLabel = `Unmute ${site}`
    let row = document.createElement('li')
    row.dataset.key = site
    row.append(text('p', site), button)
    list.append(row)
  }
  let section = document.createElement('section')
  section.className = 'sites'
  section.append(renderSeam('holes', holes), text('h2', 'Muted sites'), list)
  return section
}

function renderItem(item: Item, { jumpBack, done, dismiss, mute }: Actions): HTMLElement {
  let { url, title, site, filled, detail, isOpen } = item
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
  let jump = renderButton('Jump back', () => {
    jumpBack(url)
  })
  let finish = renderButton('Done', () => {
    done(url, row)
  })
  let drop = renderButton('Dismiss', () => {
    dismiss(url, row)
  })
  let silence = renderButton('Mute site', () => {
    mute(url)
  })
  // Tells the buttons apart when they are read out without the rest of the row.
  jump.ariaLabel = `Jump back to ${title}`
  finish.ariaLabel = `Done with ${title}`
  drop.ariaLabel = `Dismiss ${title}`
  silence.ariaLabel = `Mute site ${site}`
  row.append(jump, finish, drop, silence)
  return row
}

function renderButton(label: string, act: () => void): HTMLElement {
  let button = document.createElement('button')
  button.type = 'button'
  button.dataset.key = label
  button.textContent = label
  button.addEventListener('click', act)
  return button
}

function renderThread(filled: number, site: string): SVGElement {
  let { color, stitches, tail, knot, width } = toThread(filled, site)
  // The number of fields is also given in words, so screen readers can skip the drawing.
  let drawing = svg('svg', { class: `thread ${color}`, width, 'aria-hidden': 'true' })
  drawing.append(svg('path', { d: stitches }), svg('path', { class: 'tail', d: tail, style: `--knot: path('${knot}')` }))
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
