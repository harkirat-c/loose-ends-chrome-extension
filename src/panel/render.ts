import type { Item } from './view'

/** Builds the panel's contents. Titles come from web pages, so they only ever go in as text. */
export function render(items: Item[]): HTMLElement[] {
  let list = document.createElement('ul')
  list.append(...items.map(renderItem))
  return [text('h1', headline(items.length)), list]
}

function renderItem({ title, site, detail, isOpen }: Item): HTMLElement {
  let heading = text('h2', title)
  // Lets the title's own language set its reading direction.
  heading.dir = 'auto'
  let row = document.createElement('li')
  row.append(heading, text('p', site), text('p', detail))
  if (isOpen) {
    let open = text('p', 'Still open in a tab')
    open.className = 'open'
    row.append(open)
  }
  return row
}

function headline(count: number): string {
  if (count === 0) return 'No forms left hanging'
  return count === 1 ? '1 form left hanging' : `${count.toString()} forms left hanging`
}

function text(tag: 'h1' | 'h2' | 'p', content: string): HTMLElement {
  let element = document.createElement(tag)
  element.textContent = content
  return element
}
