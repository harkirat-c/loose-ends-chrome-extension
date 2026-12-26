import { expect, test } from 'vitest'
import { colors, toThread } from './thread'

function countStitches(filled: number) {
  return toThread(filled, 'example.com').stitches.match(/M/g)?.length
}

test('there is one stitch for each filled field', () => {
  expect(countStitches(2)).toBe(2)
  expect(countStitches(7)).toBe(7)
})

test('a very long form still fits in the panel', () => {
  expect(countStitches(12)).toBe(12)
  expect(countStitches(500)).toBe(12)
  // Chrome's side panel is at least this wide.
  expect(toThread(500, 'example.com').width).toBeLessThan(320)
})

test('the loose end starts where the stitches stop', () => {
  expect(toThread(2, 'example.com').tail).toMatch(/^M36 /)
  expect(toThread(3, 'example.com').tail).toMatch(/^M54 /)
})

test('a site always gets the same thread', () => {
  let { color, tail } = toThread(3, 'example.com')
  expect(toThread(3, 'example.com')).toMatchObject({ color, tail })
})

test('colours are shared out fairly between sites', () => {
  let sites = Array.from({ length: 500 }, (_, n) => `site${n}.example`)
  let used = sites.map((site) => toThread(2, site).color)
  for (let color of colors) {
    // An even share would be 100 each.
    expect(used.filter((other) => other === color).length).toBeGreaterThan(70)
  }
})
