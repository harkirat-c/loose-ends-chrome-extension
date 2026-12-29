import { readCommand, readLeave, readNote, type Command, type Sender } from '../shared/messages'
import {
  applyArrival,
  applyEdit,
  applyFinish,
  applyLeave,
  applyRemoval,
  applyRestart,
  applySubmit,
  applyUndo,
  applyUnmute,
  type Saved,
} from '../shared/saved'
import { setSaveFailed } from '../shared/storage'
import { deleteDamagedList, lockStorage, updateSaved } from './store'

chrome.runtime.onMessage.addListener((message: unknown, sender, answer) => {
  let command = readCommand(message, sender, chrome.runtime.id)
  if (command) {
    void settle(run(command)).then(answer)
    // Tells Chrome that the answer will come later.
    return true
  }
  // The top page is frame 0.
  let isTaken = sender.frameId ? passOn(message, sender) : apply(message, sender)
  // The message itself is not logged, because it could hold something private.
  if (!isTaken) console.error('Ignored a message that did not look right')
  return false
})

// A closing page can't always send its last message, so the tab closing is checked too.
chrome.tabs.onRemoved.addListener((tab) => {
  void save((saved) => applyLeave(saved, tab))
})

chrome.runtime.onStartup.addListener(() => {
  void save(applyRestart)
})

lockStorage().catch(report('Could not lock the saved list away from web pages'))

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(report('Could not make the toolbar icon open the side panel'))

function apply(message: unknown, sender: Sender): boolean {
  let change = toChange(message, sender)
  if (change) void save(change)
  return change !== undefined
}

/**
 * Hands a message from a frame to the page around it. Only that page knows its own address, which
 * is the one to list, and Chrome would need the `tabs` permission to tell it here.
 */
function passOn(message: unknown, sender: chrome.runtime.MessageSender): boolean {
  let tab = sender.tab?.id
  let note = readNote(message, { ...sender, tab: { id: sender.frameId } }, Date.now())
  if (!note || tab === undefined) return false
  chrome.tabs
    .sendMessage(tab, note, { frameId: 0 })
    .catch(report('Could not tell a page about a form in one of its frames'))
  return true
}

function run(command: Command): Promise<boolean> {
  if (command.type === 'start-again') return deleteDamagedList()
  if (command.type === 'undo') return updateSaved(applyUndo)
  if (command.type === 'unmute') return updateSaved((saved) => applyUnmute(saved, command.site))
  let { url, as } = command
  return updateSaved((saved) => applyRemoval(saved, url, as, Date.now()))
}

function toChange(message: unknown, sender: Sender) {
  let note = readNote(message, sender, Date.now())
  switch (note?.type) {
    case 'edit':
      return (saved: Saved) => applyEdit(saved, note)
    case 'submit':
      return (saved: Saved) => applySubmit(saved, note)
    case 'finish':
      return (saved: Saved) => applyFinish(saved, note)
    case 'arrive':
      return (saved: Saved) => applyArrival(saved, note)
  }
  let tab = readLeave(message, sender)
  return tab === undefined ? undefined : (saved: Saved) => applyLeave(saved, tab)
}

/** Saves a change nobody is waiting for. If that fails, the panel says so when it is next open. */
async function save(change: (saved: Saved) => Saved) {
  if (!(await settle(updateSaved(change)))) await rememberFailed(true)
}

/** Waits for a save and returns whether it worked. */
async function settle(saving: Promise<boolean>): Promise<boolean> {
  try {
    // If nothing had to be written, an earlier failure still stands.
    if (await saving) await rememberFailed(false)
    return true
  } catch (error) {
    report('Could not save the list')(error)
    return false
  }
}

function rememberFailed(failed: boolean): Promise<void> {
  return setSaveFailed(failed).catch(report('Could not remember whether the last save worked'))
}

function report(problem: string) {
  return (error: unknown) => {
    console.error(problem, error)
  }
}
