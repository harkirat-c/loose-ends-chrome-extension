import type { Ending } from '../shared/entries'
import type { Command } from '../shared/messages'
import { DamagedListError, readEntries, readSaveFailed } from '../shared/storage'
import { jumpBack } from './jump'
import { playEnding } from './motion'
import {
  damaged,
  jumpFailed,
  removeFailed,
  render,
  renderNotice,
  renderProblem,
  saveFailed,
  unavailable,
  undoFailed,
  type Actions,
} from './render'
import { updateChildren } from './update'
import { toItems, toUndo } from './view'

// Often enough that "1 minute ago" and the ten minute wait stay about right.
let refreshEvery = 30_000

let actions: Actions = {
  jumpBack: (url) => {
    attempt(jumpBack(url), jumpFailed)
  },
  done: (url, row) => {
    remove(url, row, 'done')
  },
  dismiss: (url, row) => {
    remove(url, row, 'dismissed')
  },
  undo: () => {
    attempt(send({ type: 'undo' }), undoFailed)
  },
}

let lastLoad = 0
// What went wrong with the last button pressed, if anything.
let failure: string | undefined
// The list isn't changed while a form's thread is being tied or snipped, so there is time to see it.
let motion: Promise<unknown> = Promise.resolve()

chrome.storage.onChanged.addListener(() => void load())
setInterval(() => void load(), refreshEvery)
void load()

async function load() {
  let thisLoad = ++lastLoad
  await motion
  try {
    let [entries, didSaveFail] = await Promise.all([readEntries(), readSaveFailed()])
    // A newer load has started, and this one may hold an older list.
    if (thisLoad !== lastLoad) return
    let notices = [...(didSaveFail ? [saveFailed] : []), ...(failure ? [failure] : [])]
    let now = Date.now()
    let list = render(toItems(entries, now), toUndo(entries, now), actions)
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

function remove(url: string, row: Element, ending: Ending) {
  motion = Promise.all([motion, playEnding(row, ending)])
  attempt(send({ type: 'remove', url, as: ending }), removeFailed)
}

function attempt(action: Promise<void>, problem: string) {
  action
    .then(
      () => (failure = undefined),
      (error: unknown) => {
        console.error(problem, error)
        failure = problem
      },
    )
    .finally(() => void load())
}

async function send(command: Command): Promise<void> {
  let worked = await chrome.runtime.sendMessage<Command, boolean>(command)
  if (!worked) throw new Error('The change was not saved')
}

function retry() {
  void load().then(focusHeading)
}

function startAgain() {
  // If this fails, loading again shows the problem and the button once more.
  send({ type: 'start-again' })
    .catch((error: unknown) => {
      console.error('Could not start a new list', error)
    })
    .finally(retry)
}

/** Gives keyboard and screen reader users a new place when the button they were on has done its job. */
function focusHeading() {
  // Scrolling there would lose the user's place in a long list.
  document.querySelector('h1')?.focus({ preventScroll: true })
}
