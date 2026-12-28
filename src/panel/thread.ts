export let colors = ['madder', 'ochre', 'moss', 'teal', 'plum'] as const

/** Drawing instructions for one form: a stitch per filled field, then a loose end or a knot. */
export type Thread = {
  color: (typeof colors)[number]
  stitches: string
  tail: string
  knot: string
  width: number
}

let stitch = 11
let step = 18
let top = 8
// More than this would run off a narrow panel. The exact number is given in words.
let maxStitches = 12

/** The same stitches as one dashed line, for a finished seam that runs all the way across. */
export let seam = { y: top, dashes: `${stitch} ${step - stitch}` }

/** The needle holes left where those stitches were pulled out. A dash of no length is a dot. */
export let holes = `0 ${stitch} 0 ${step - stitch}`

let tailWidth = 64
// These all have the same four curves, so that CSS can turn any tail into the knot.
let tails = [
  'c12 0 18 1 24 6s2 13-5 11 0-14 12-12 14 9 26 8',
  'c9 0 13 12 22 12s9-14 18-13 6 13 18 13 0 0 0 0',
  'c16 0 27 4 27 10s-13 6-12 0 14-5 22 1 12 7 21 3',
]
let knot = 'c3 0 4-2 6-2s3 4 0 4-3-4 0-4 3 2 8 2'

export function toThread(filled: number, site: string): Thread {
  let count = Math.min(filled, maxStitches)
  let start = count * step
  let from = `M${start} ${top}`
  let seed = toSeed(site)
  return {
    color: pick(colors, seed),
    stitches: Array.from({ length: count }, (_, n) => `M${n * step} ${top}h${stitch}`).join(''),
    tail: from + pick(tails, Math.floor(seed / colors.length)),
    knot: from + knot,
    width: start + tailWidth,
  }
}

/** The same site always gives the same number, so its thread can be recognised. */
function toSeed(site: string): number {
  // 31 is a common choice for spreading similar words apart.
  return Array.from(site).reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 0)
}

function pick<T>(choices: readonly T[], seed: number): T {
  return choices[seed % choices.length] as T
}
