import type { StartAgainMessage } from '../shared/messages'
import { DamagedListError, readEntries, readSaveFailed } from '../shared/storage'
import { damaged, render, renderProblem, renderSaveFailed, unavailable } from './render'
import { updateChildren } from './update'
import { toItems } from './view'

// Often enough that "1 minute ago" and the ten minute wait stay about right.
let refreshEvery = 30_000

let lastLoad = 0

chrome.storage.onChanged.addListener(() => void load())
setInterval(() => void load(), refreshEvery)
void load()

async function load() {
  let thisLoad = ++lastLoad
  try {
    let [entries, saveFailed] = await Promise.all([readEntries(), readSaveFailed()])
    // A newer load has started, and this one may hold an older list.
    if (thisLoad !== lastLoad) return
    let list = render(toItems(entries, Date.now()))
    show(saveFailed ? [renderSaveFailed(), ...list] : list)
  } catch (error) {
    if (thisLoad !== lastLoad) return
    console.error('Could not show the list', error)
    let isDamaged = error instanceof DamagedListError
    show(renderProblem(isDamaged ? damaged : unavailable, isDamaged ? startAgain : retry))
  }
}

function show(contents: Element[]) {
  let main = document.querySelector('main')
  if (!main) return
  let focused = document.hasFocus() ? document.activeElement : null
  updateChildren(main, contents)
  main.ariaBusy = 'false'
  if (focused && !focused.isConnected) focusHeading()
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

/** Gives keyboard and screen reader users a new place when the button they were on has done its job. */
function focusHeading() {
  document.querySelector('h1')?.focus()
}
