import { lockStorage } from './store'

lockStorage().catch(report('Could not lock the saved list away from web pages'))

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(report('Could not make the toolbar icon open the side panel'))

function report(problem: string) {
  return (error: unknown) => {
    console.error(problem, error)
  }
}
