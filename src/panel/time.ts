let minute = 60_000
let hour = 60 * minute
let day = 24 * hour

let units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * day],
  ['month', 30 * day],
  ['week', 7 * day],
  ['day', day],
  ['hour', hour],
  ['minute', minute],
]

let format = new Intl.RelativeTimeFormat('en')

/** Words an amount of time in milliseconds, such as "2 days ago". */
export function ago(elapsed: number): string {
  let [unit, length] = units.find(([, length]) => elapsed >= length) ?? []
  return unit && length ? format.format(-Math.floor(elapsed / length), unit) : 'just now'
}
