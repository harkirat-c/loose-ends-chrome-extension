import { beforeEach, expect, test, vi } from 'vitest'
import { watch } from './watch'

let onSent = vi.fn<() => void>()

beforeEach(() => {
  onSent.mockReset()
  vi.useFakeTimers()
})

test('a form must look sent twice in a row, in case it is only being redrawn', () => {
  let looks = [false, true, false, true, true, true]
  watch(() => looks.shift() ?? false, onSent)
  vi.advanceTimersByTime(4000)
  expect(onSent).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1000)
  expect(onSent).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(60_000)
  expect(onSent).toHaveBeenCalledOnce()
})

test('stops looking after a minute, or when told to', () => {
  let isSent = vi.fn(() => false)
  watch(isSent, onSent)
  vi.advanceTimersByTime(300_000)
  expect(isSent).toHaveBeenCalledTimes(60)

  isSent.mockClear()
  watch(isSent, onSent)()
  vi.advanceTimersByTime(5000)
  expect(isSent).not.toHaveBeenCalled()
})
