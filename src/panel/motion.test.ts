import { expect, test, vi } from 'vitest'
import { tieKnot } from './motion'

function rowWith(...finished: Promise<unknown>[]) {
  let getAnimations = vi.fn(() => finished.map((finished) => ({ finished })))
  return Object.assign(document.createElement('li'), { getAnimations }) as unknown as HTMLElement
}

test('waits until every movement in the row has ended', async () => {
  let end: (value?: unknown) => void = () => undefined
  let row = rowWith(Promise.resolve(), new Promise((resolve) => (end = resolve)))
  let ended = vi.fn()
  let tying = tieKnot(row).then(ended)
  expect(row.className).toBe('done')
  await new Promise((resolve) => setTimeout(resolve))
  expect(ended).not.toHaveBeenCalled()
  end()
  await tying
})

test('ends at once when motion is off', async () => {
  await tieKnot(rowWith())
})

test('a movement that is cut short is not an error', async () => {
  await tieKnot(rowWith(Promise.reject(new Error('cancelled'))))
})
