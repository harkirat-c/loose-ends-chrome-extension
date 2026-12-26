import { expect, test } from 'vitest'
import html from './index.html?raw'
import css from './panel.css?raw'
import { colors } from './thread'

// WCAG AA, for normal text and for drawings.
let minTextContrast = 4.5
let minDrawingContrast = 3

function color(name: string, mode: 'light' | 'dark'): string {
  let match = new RegExp(`--${name}: light-dark\\((#\\w{6}), (#\\w{6})\\)`).exec(css)
  let hex = match?.[mode === 'light' ? 1 : 2]
  if (!hex) throw new Error(`No ${mode} colour called ${name}`)
  return hex
}

/** How bright a colour looks, from 0 to 1, as WCAG defines it. */
function luminance(hex: string): number {
  let [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    let part = parseInt(hex.slice(start, start + 2), 16) / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  let [dark = 0, light = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

test.each([
  ['ink', 'light'],
  ['ink', 'dark'],
  ['faded', 'light'],
  ['faded', 'dark'],
] as const)('%s text is readable in %s mode', (name, mode) => {
  expect(contrast(color(name, mode), color('cloth', mode))).toBeGreaterThanOrEqual(minTextContrast)
})

test.each(colors)('%s thread stands out in both modes', (name) => {
  for (let mode of ['light', 'dark'] as const) {
    let ratio = contrast(color(name, mode), color('cloth', mode))
    expect(ratio).toBeGreaterThanOrEqual(minDrawingContrast)
  }
})

test('the panel loads nothing from the web', () => {
  expect(html + css).not.toMatch(/https?:|\/\//)
})

// Chrome gives `body` its own font and size in extension pages, which beats anything inherited.
test('the font is set on the body itself', () => {
  expect(css).toMatch(/\nbody {[^}]*font: 1rem\/[\d.]+ 'Familjen Grotesk'/)
})
