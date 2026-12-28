import { fieldKind, isField } from '../src/content/fields'
import { formKind } from '../src/content/forms'
import { formFor } from '../src/content/groups'
import { cleanUrl } from '../src/shared/url'

// Shown with CSS rather than text, so the extension doesn't read it as part of the label.
for (let label of document.querySelectorAll('label')) {
  if (isField(label.control)) label.dataset['kind'] = fieldKind(label.control)
}

for (let heading of document.querySelectorAll<HTMLElement>('main h2')) {
  let form = heading.parentElement?.querySelector('form') ?? formFor(heading)
  if (form) heading.dataset['kind'] = formKind(form)
}

function showLinks() {
  document.querySelector('#address')?.replaceChildren(location.href)
  document.querySelector('#saved')?.replaceChildren(cleanUrl(location.href) ?? 'Not saved')
}

showLinks()
addEventListener('hashchange', showLinks)

let scripted = document.querySelector<HTMLFormElement>('#scripted')
let note = document.createElement('p')

// What different sites do once their own code has sent a form.
let answers: Record<string, (form: HTMLElement) => void> = {
  thanks: (form) => {
    tell('Thanks, your form was sent.')
    form.replaceWith(note)
  },
  empty: (form) => {
    for (let field of form.querySelectorAll('input')) field.value = ''
    tell('Thanks, your form was sent.')
    form.append(note)
  },
  slow: (form) => {
    tell('Sending…', 'spinner')
    form.replaceWith(note)
    setTimeout(() => {
      note.replaceWith(form)
      tell('That didn’t work.', 'error')
      form.append(note)
    }, slowTime)
  },
  refuse: (form) => {
    tell('That email is already used.', 'error')
    form.append(note)
  },
  move: () => {
    location.href = '/thanks.html'
  },
  close: (form) => {
    form.remove()
  },
}

let answerTime = 500
let slowTime = 4000

function tell(words: string, look = '') {
  note.textContent = words
  note.className = look
}

scripted?.addEventListener('submit', (event) => {
  event.preventDefault()
  let choice = event.submitter?.getAttribute('value') ?? ''
  setTimeout(() => answers[choice]?.(scripted), answerTime)
})

document.querySelector('#direct')?.addEventListener('click', () => {
  scripted?.submit()
})

let loose = document.querySelector<HTMLElement>('#loose')
loose?.addEventListener('click', (event) => {
  if (!(event.target instanceof HTMLButtonElement)) return
  let choice = event.target.value
  setTimeout(() => answers[choice]?.(loose), answerTime)
})

// Swaps each step for the next, the way many apps do. A step you go back to is drawn again.
let stepped = document.querySelector<HTMLElement>('#stepped')
let steps = [...(stepped?.children ?? [])].slice(1)
let answered = steps.map((step) => step.cloneNode(true))
let current = 0

function showStep(next: number) {
  answered[current] = steps[current]?.cloneNode(true) ?? document.createElement('p')
  let shown = answered[next]?.cloneNode(true)
  if (!stepped || !(shown instanceof Element)) return
  steps[next] = shown
  stepped.lastElementChild?.replaceWith(shown)
  current = next
}

for (let step of steps.slice(1)) step.remove()
stepped?.addEventListener('submit', (event) => {
  event.preventDefault()
  showStep(current + 1)
})
stepped?.addEventListener('click', (event) => {
  if (event.target instanceof HTMLButtonElement && event.target.type === 'button') {
    showStep(current - 1)
  }
})
