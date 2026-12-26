/** Pulls a form's loose end into a knot. Ends once that has been seen, or at once if motion is off. */
export async function tieKnot(row: Element): Promise<void> {
  row.classList.add('done')
  let motions = row.getAnimations({ subtree: true })
  // One is cut short if its row goes away early, which is fine.
  await Promise.allSettled(motions.map(({ finished }) => finished))
}
