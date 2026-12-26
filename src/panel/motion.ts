import type { Ending } from '../shared/entries'

/** Ties a form's loose end in a knot if it is done, or snips it off if it is dismissed. Finishes once that has been seen, or at once if motion is off. */
export async function playEnding(row: Element, ending: Ending): Promise<void> {
  row.classList.add(ending)
  let motions = row.getAnimations({ subtree: true })
  // One is cut short if its row goes away early, which is fine.
  await Promise.allSettled(motions.map(({ finished }) => finished))
}
