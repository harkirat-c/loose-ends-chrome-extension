/** How a form leaves the list: its loose end is tied in a knot, or snipped off. */
export type Ending = 'done' | 'dismissed'

/** Shows how a form's thread ends. Finishes once that has been seen, or at once if motion is off. */
export async function playEnding(row: Element, ending: Ending): Promise<void> {
  row.classList.add(ending)
  let motions = row.getAnimations({ subtree: true })
  // One is cut short if its row goes away early, which is fine.
  await Promise.allSettled(motions.map(({ finished }) => finished))
}
