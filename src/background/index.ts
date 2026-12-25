import { leaveAllTabs, leaveTab, recordEdit, type Entries } from '../shared/entries'
import { readEdit, readLeave, type Sender } from '../shared/messages'
import { lockStorage, updateEntries } from './store'

chrome.runtime.onMessage.addListener((message: unknown, sender) => {
  let change = toChange(message, sender)
  // The message itself is not logged, because it could hold something private.
  if (change) save(change)
  else console.error('Ignored a message that did not look right')
})

// A closing page can't always send its last message, so the tab closing is checked too.
chrome.tabs.onRemoved.addListener((tab) => {
  save((entries) => leaveTab(entries, tab))
})

chrome.runtime.onStartup.addListener(() => {
  save(leaveAllTabs)
})

lockStorage().catch(report('Could not lock the saved list away from web pages'))

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(report('Could not make the toolbar icon open the side panel'))

function toChange(message: unknown, sender: Sender) {
  let edit = readEdit(message, sender, Date.now())
  if (edit) return (entries: Entries) => recordEdit(entries, edit)
  let tab = readLeave(message, sender)
  if (tab !== undefined) return (entries: Entries) => leaveTab(entries, tab)
  return undefined
}

function save(change: (entries: Entries) => Entries) {
  updateEntries(change).catch(report('Could not save the list'))
}

function report(problem: string) {
  return (error: unknown) => {
    console.error(problem, error)
  }
}
