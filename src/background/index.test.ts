import { beforeEach, expect, test, vi } from 'vitest'

let setPanelBehavior = vi.fn<typeof chrome.sidePanel.setPanelBehavior>()
let setAccessLevel = vi.fn<(options: { accessLevel: string }) => Promise<void>>()

beforeEach(() => {
  vi.resetModules()
  setPanelBehavior.mockReset().mockResolvedValue()
  setAccessLevel.mockReset().mockResolvedValue()
  vi.stubGlobal('chrome', {
    sidePanel: { setPanelBehavior },
    storage: { local: { setAccessLevel } },
  })
})

test('the toolbar icon opens the side panel', async () => {
  await import('./index')
  expect(setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true })
})

test('the saved list is locked away from web pages at startup', async () => {
  await import('./index')
  expect(setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' })
})

test.each([
  ['the side panel', setPanelBehavior],
  ['the storage lock', setAccessLevel],
])('a failure to set up %s is reported', async (_, setUp) => {
  let error = new Error('not available')
  let report = vi.spyOn(console, 'error').mockReturnValue()
  setUp.mockRejectedValue(error)
  await import('./index')
  await vi.waitFor(() => {
    expect(report).toHaveBeenCalledWith(expect.any(String), error)
  })
})
