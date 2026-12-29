// Apps often change the address first, and draw the new page once its data has come.
let drawTime = 500

let main = document.querySelector('main')
// Kept, so a step you go back to still has your answers.
let drawn = new Map<string, Element>()

function draw() {
  let name = location.pathname.split('/')[2] ?? ''
  let template = document.querySelector<HTMLTemplateElement>(`template#${CSS.escape(name)}`)
  let page = drawn.get(name) ?? template?.content.firstElementChild?.cloneNode(true)
  if (!(page instanceof Element)) return
  drawn.set(name, page)
  main?.replaceChildren(page)
  document.title = page.querySelector('h1')?.textContent ?? 'App'
}

function go(path: string) {
  history.pushState(null, '', path)
  setTimeout(draw, drawTime)
}

document.addEventListener('click', (event) => {
  let { target } = event
  if (target instanceof HTMLAnchorElement && target.pathname.startsWith('/app/')) {
    event.preventDefault()
    go(target.pathname)
  }
  if (!(target instanceof HTMLButtonElement) || target.type !== 'button') return
  // The form stays where it is, and only gets an address of its own.
  if (target.value === 'draft') history.replaceState(null, '', '/app/details/draft-7')
  else go(`/app/${target.value}`)
})

document.addEventListener('submit', (event) => {
  event.preventDefault()
  go(`/app/${event.submitter?.getAttribute('value') ?? 'home'}`)
})

addEventListener('popstate', draw)
draw()
