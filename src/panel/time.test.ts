import { expect, test } from 'vitest'
import { ago } from './time'

let minute = 60_000
let hour = 60 * minute
let day = 24 * hour

test.each([
  [0, 'just now'],
  [minute - 1, 'just now'],
  [minute, '1 minute ago'],
  [hour - 1, '59 minutes ago'],
  [hour, '1 hour ago'],
  [day - 1, '23 hours ago'],
  [day, '1 day ago'],
  [2 * day, '2 days ago'],
  [7 * day - 1, '6 days ago'],
  [7 * day, '1 week ago'],
  [30 * day - 1, '4 weeks ago'],
  [30 * day, '1 month ago'],
  [365 * day - 1, '12 months ago'],
  [365 * day, '1 year ago'],
  [800 * day, '2 years ago'],
])('%i ms reads as "%s"', (elapsed, text) => {
  expect(ago(elapsed)).toBe(text)
})

test('a clock that was turned back does not give a time in the future', () => {
  expect(ago(-hour)).toBe('just now')
})
