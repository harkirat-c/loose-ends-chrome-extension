import { readEntries } from '../shared/storage'

/** Switches to the tab a form is still open in, or opens the form in a new one. */
export async function jumpBack(url: string): Promise<void> {
  // Read now, because the tab may have changed since the list was drawn.
  let entry = (await readEntries()).find((entry) => entry.url === url)
  let tab = await activate(entry?.tabs.at(-1))
  if (tab) await chrome.windows.update(tab.windowId, { focused: true })
  else await chrome.tabs.create({ url })
}

async function activate(tab: number | undefined): Promise<chrome.tabs.Tab | undefined> {
  if (tab === undefined) return undefined
  // Fails if the tab has just closed. Opening the form again covers that.
  return chrome.tabs.update(tab, { active: true }).catch(() => undefined)
}
