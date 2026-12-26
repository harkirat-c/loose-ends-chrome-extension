import { readEntries } from '../shared/storage'
import { render } from './render'
import { toItems } from './view'

readEntries()
  .then((entries) => {
    show(render(toItems(entries, Date.now())))
  })
  .catch((error: unknown) => {
    console.error('Could not show the list', error)
  })

function show(contents: Element[]) {
  let main = document.querySelector('main')
  if (!main) return
  main.replaceChildren(...contents)
  main.ariaBusy = 'false'
}
