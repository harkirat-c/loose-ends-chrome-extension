import { recordEdit } from '../shared/entries'
import { readEdit } from '../shared/messages'
import { lockStorage, updateEntries } from './store'

chrome.runtime.onMessage.addListener((message: unknown, sender) => {
  let edit = readEdit(message, sender, Date.now())
  if (!edit) {
    // The message itself is not logged, because it could hold something private.
    console.error('Ignored a message that did not look right')
    return
  }
  updateEntries((entries) => recordEdit(entries, edit)).catch(report('Could not save a form'))
})

lockStorage().catch(report('Could not lock the saved list away from web pages'))

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(report('Could not make the toolbar icon open the side panel'))

function report(problem: string) {
  return (error: unknown) => {
    console.error(problem, error)
  }
}
