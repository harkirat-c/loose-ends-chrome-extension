// Quick enough to feel prompt, slow enough for a page to finish redrawing.
let checkEvery = 1000
// After this long, whatever happens to the form is more likely about something else.
let maxChecks = 60

/** Calls `onSent` once a form has looked sent twice in a row. Gives back a function that stops it. */
export function watch(looksSent: () => boolean, onSent: () => void): () => void {
  let checks = 0
  let wasSent = false
  let stop = () => {
    clearInterval(timer)
  }
  let timer = setInterval(() => {
    let isSent = looksSent()
    checks += 1
    if (checks === maxChecks || (isSent && wasSent)) stop()
    if (isSent && wasSent) onSent()
    wasSent = isSent
  }, checkEvery)
  return stop
}
