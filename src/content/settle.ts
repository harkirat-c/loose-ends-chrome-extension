import type { Look } from './outcome'

let checkEvery = 1000
// Three seconds without a form, so one that loads late isn't missed.
let enoughLooks = 3
// Some pages keep a spinner for ever, so after this long they count as they are.
let maxChecks = 15

/** Calls `onSettled` once a new page has finished loading, as far as anyone can tell. */
export function waitToSettle(look: () => Look, onSettled: () => void) {
  let checks = 0
  let finishedLooks = 0
  let stop = () => {
    clearInterval(timer)
  }
  let settle = () => {
    stop()
    onSettled()
  }
  let timer = setInterval(() => {
    let now = look()
    checks += 1
    finishedLooks = now === 'finished' ? finishedLooks + 1 : 0
    if (now === 'unfinished' || finishedLooks === enoughLooks || checks === maxChecks) settle()
  }, checkEvery)

  /** Decides early, because the page is going. One that has barely loaded says nothing yet. */
  let leave = () => {
    let now = look()
    if (now === 'unfinished' || (now === 'finished' && finishedLooks > 0)) settle()
  }
  return { stop, leave }
}
