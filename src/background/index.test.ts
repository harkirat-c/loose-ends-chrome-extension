import { beforeEach, expect, test, vi } from 'vitest'

let setPanelBehavior = vi.fn<typeof chrome.sidePanel.setPanelBehavior>()

beforeEach(() => {
  vi.resetModules()
  setPanelBehavior.mockReset()
  vi.stubGlobal('chrome', { sidePanel: { setPanelBehavior } })
})

test('the toolbar icon opens the side panel', async () => {
  setPanelBehavior.mockResolvedValue()
  await import('./index')
  expect(setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true })
})

test('a failure to set that up is reported', async () => {
  let error = new Error('no side panel')
  let report = vi.spyOn(console, 'error').mockReturnValue()
  setPanelBehavior.mockRejectedValue(error)
  await import('./index')
  await vi.waitFor(() => {
    expect(report).toHaveBeenCalledWith(expect.any(String), error)
  })
})
