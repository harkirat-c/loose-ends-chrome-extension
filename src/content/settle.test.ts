import { beforeEach, expect, test, vi } from 'vitest'
import type { Look } from './outcome'
import { waitToSettle } from './settle'

let onSettled = vi.fn<() => void>()

beforeEach(() => {
  onSettled.mockReset()
  vi.useFakeTimers()
})

/** Goes through one look a second, and stays at the last one. */
function wait(...looks: Look[]) {
  let now = looks[0] ?? 'loading'
  let page = waitToSettle(() => (now = looks.shift() ?? now), onSettled)
  return { ...page, seconds: (count: number) => vi.advanceTimersByTime(count * 1000) }
}

test('a page that shows something to do has settled at once', () => {
  let { seconds } = wait('unfinished')
  seconds(1)
  expect(onSettled).toHaveBeenCalledOnce()
  seconds(60)
  expect(onSettled).toHaveBeenCalledOnce()
})

test('a page must look finished for three seconds, in case a form is still to come', () => {
  let { seconds } = wait('finished')
  seconds(2)
  expect(onSettled).not.toHaveBeenCalled()
  seconds(1)
  expect(onSettled).toHaveBeenCalledOnce()
})

test('a page that is still loading is waited for, but not for ever', () => {
  let slow = wait('loading', 'finished', 'loading', 'loading', 'unfinished')
  slow.seconds(4)
  expect(onSettled).not.toHaveBeenCalled()
  slow.seconds(1)
  expect(onSettled).toHaveBeenCalledOnce()

  let stuck = wait('loading')
  stuck.seconds(14)
  expect(onSettled).toHaveBeenCalledOnce()
  stuck.seconds(1)
  expect(onSettled).toHaveBeenCalledTimes(2)
})

test.each<[string, Look, number, boolean]>([
  ['with something to do', 'unfinished', 0, true],
  ['that looked finished for a second', 'finished', 1, true],
  ['that only just came', 'finished', 0, false],
  ['that was still loading', 'loading', 5, false],
])('leaving a page %s: %s after %i seconds settles it: %s', (_, look, after, expected) => {
  let { seconds, leave } = wait(look)
  seconds(after)
  leave()
  expect(onSettled).toHaveBeenCalledTimes(expected ? 1 : 0)
})

test('stops when told to', () => {
  let { seconds, stop } = wait('finished')
  stop()
  seconds(60)
  expect(onSettled).not.toHaveBeenCalled()
})
