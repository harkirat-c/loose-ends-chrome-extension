import type { Ending, Entries } from '../shared/entries'
import type { Command } from '../shared/messages'
import { DamagedListError, readSaved, readSaveFailed } from '../shared/storage'
import { siteOf } from '../shared/url'
import { jumpBack } from './jump'
import { playEnding } from './motion'
import {
  damaged,
  jumpFailed,
  muteFailed,
  removeFailed,
  render,
  renderNotice,
  renderProblem,
  saveFailed,
  unavailable,
  undoFailed,
  unmuteFailed,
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
    remove(url, [row], 'done')
  },
  dismiss: (url, row) => {
    remove(url, [row], 'dismissed')
  },
  mute: (url) => {
    let rows = [...document.querySelectorAll<HTMLElement>('main > ul > li')]
    let isMuted = ({ dataset }: HTMLElement) => dataset.key && siteOf(dataset.key) === siteOf(url)
    remove(url, rows.filter(isMuted), 'muted')
  },
  undo: () => {
    attempt(send({ type: 'undo' }), undoFailed)
  },
  unmute: (site) => {
    attempt(send({ type: 'unmute', site }), unmuteFailed)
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
    let [{ entries, muted }, didSaveFail] = await Promise.all([readSaved(), readSaveFailed()])
    // A newer load has started, and this one may hold an older list.
    if (thisLoad !== lastLoad) return
    motion = Promise.all([motion, playNewEndings(entries)])
    await motion
    if (thisLoad !== lastLoad) return
    let notices = [...(didSaveFail ? [saveFailed] : []), ...(failure ? [failure] : [])]
    let now = Date.now()
    let list = render(toItems(entries, now), toUndo(entries, now), muted, actions)
    show([...notices.map(renderNotice), ...list])
  } catch (error) {
    if (thisLoad !== lastLoad) return
    console.error('Could not show the list', error)
    let isDamaged = error instanceof DamagedListError
    show(renderProblem(isDamaged ? damaged : unavailable, isDamaged ? startAgain : retry))
  }
}

/** Shows forms leaving that were not taken off here, such as one that was done by submitting it. */
function playNewEndings(entries: Entries): Promise<unknown> {
  // A row with a class has had its ending already.
  let rows = [...document.querySelectorAll<HTMLElement>('main > ul > li:not([class])')]
  return Promise.all(
    rows.flatMap((row) => {
      let ending = entries.find(({ url }) => url === row.dataset.key)?.removed?.as
      return ending ? [playEnding(row, ending)] : []
    }),
  )
}

function show(contents: Element[]) {
  let main = document.querySelector('main')
  if (!main) return
  let focused = document.hasFocus() ? document.activeElement : null
  updateChildren(main, contents)
  main.ariaBusy = 'false'
  if (focused && !focused.isConnected) focusHeading()
}

function remove(url: string, rows: Element[], as: Ending) {
  motion = Promise.all([motion, ...rows.map((row) => playEnding(row, as))])
  attempt(send({ type: 'remove', url, as }), as === 'muted' ? muteFailed : removeFailed)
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
