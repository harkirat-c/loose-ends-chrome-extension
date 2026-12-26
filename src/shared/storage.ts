import { isEntries, type Entries } from './entries'

export let entriesKey = 'entries'

export async function readEntries(): Promise<Entries> {
  let { [entriesKey]: entries = [] } = await chrome.storage.local.get(entriesKey)
  if (!isEntries(entries)) throw new Error('The saved list could not be read')
  return entries
}
