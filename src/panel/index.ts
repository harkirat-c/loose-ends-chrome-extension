import type { StartAgainMessage } from '../shared/messages'
import { DamagedListError, readEntries, readSaveFailed } from '../shared/storage'
import { damaged, render, renderProblem, renderSaveFailed, unavailable } from './render'
import { toItems } from './view'

void load()

async function load() {
  try {
    let [entries, saveFailed] = await Promise.all([readEntries(), readSaveFailed()])
    let list = render(toItems(entries, Date.now()))
    show(saveFailed ? [renderSaveFailed(), ...list] : list)
  } catch (error) {
    console.error('Could not show the list', error)
    let isDamaged = error instanceof DamagedListError
    show(renderProblem(isDamaged ? damaged : unavailable, isDamaged ? startAgain : retry))
  }
}

function show(contents: Element[]) {
  let main = document.querySelector('main')
  if (!main) return
  main.replaceChildren(...contents)
  main.ariaBusy = 'false'
}

function retry() {
  void load().then(focusHeading)
}

function startAgain() {
  let message: StartAgainMessage = { type: 'start-again' }
  // If this fails, loading again shows the problem and the button once more.
  chrome.runtime
    .sendMessage(message)
    .catch((error: unknown) => {
      console.error('Could not start a new list', error)
    })
    .finally(retry)
}

/** The button that was pressed is gone, so keyboard and screen reader users need a new place. */
function focusHeading() {
  let heading = document.querySelector('h1')
  if (!heading) return
  heading.tabIndex = -1
  heading.focus()
}
