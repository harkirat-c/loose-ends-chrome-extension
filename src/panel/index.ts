import type { Command } from '../shared/messages'
import { DamagedListError, readEntries, readSaveFailed } from '../shared/storage'
import { jumpBack } from './jump'
import {
  damaged,
  jumpFailed,
  render,
  renderNotice,
  renderProblem,
  saveFailed,
  unavailable,
} from './render'
import { updateChildren } from './update'
import { toItems } from './view'

// Often enough that "1 minute ago" and the ten minute wait stay about right.
let refreshEvery = 30_000

let lastLoad = 0
let didJumpFail = false

chrome.storage.onChanged.addListener(() => void load())
setInterval(() => void load(), refreshEvery)
void load()

async function load() {
  let thisLoad = ++lastLoad
  try {
    let [entries, didSaveFail] = await Promise.all([readEntries(), readSaveFailed()])
    // A newer load has started, and this one may hold an older list.
    if (thisLoad !== lastLoad) return
    let notices = [...(didSaveFail ? [saveFailed] : []), ...(didJumpFail ? [jumpFailed] : [])]
    let list = render(toItems(entries, Date.now()), { jumpBack: jump })
    show([...notices.map(renderNotice), ...list])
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

function jump(url: string) {
  jumpBack(url)
    .then(
      () => (didJumpFail = false),
      (error: unknown) => {
        console.error('Could not open the form', error)
        didJumpFail = true
      },
    )
    .finally(() => void load())
}

function retry() {
  void load().then(focusHeading)
}

function startAgain() {
  let command: Command = { type: 'start-again' }
  // If this fails, loading again shows the problem and the button once more.
  chrome.runtime
    .sendMessage(command)
    .catch((error: unknown) => {
      console.error('Could not start a new list', error)
    })
    .finally(retry)
}

/** Gives keyboard and screen reader users a new place when the button they were on has done its job. */
function focusHeading() {
  document.querySelector('h1')?.focus()
}
