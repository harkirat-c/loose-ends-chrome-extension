// A page may need one of these to open. IDs of people and sessions are left out on purpose.
let pageThings = new Set([
  'form',
  'job',
  'position',
  'posting',
  'vacancy',
  'requisition',
  'application',
  'program',
  'course',
  'event',
  'survey',
  'listing',
  'page',
  'step',
])
let otherIds = new Set(['id', 'jid', 'ghjid'])

// Long enough for a UUID. Longer values are more likely to be secret tokens.
let plainText = /^[\w-]{1,36}$/

/** The part of a link that is safe to save, or undefined if it isn't a web page. */
export function cleanUrl(href: string): string | undefined {
  let url = URL.parse(href)
  if (!url || !['http:', 'https:'].includes(url.protocol)) return undefined
  // Some servers put a session ID in the path, as in `/apply;jsessionid=A1B2`.
  let path = url.pathname.replace(/;[^/]*/g, '')
  return url.origin + path + cleanQuery(url.search) + cleanHash(url.hash)
}

function cleanQuery(query: string): string {
  let kept = [...new URLSearchParams(query)].filter(([key, value]) => isPageId(key, value))
  // Sorted, so the same page always gives the same link.
  let params = new URLSearchParams(kept)
  params.sort()
  return kept.length > 0 ? `?${params.toString()}` : ''
}

function isPageId(key: string, value: string): boolean {
  if (!plainText.test(value)) return false
  let name = key.toLowerCase().replace(/[_-]/g, '')
  if (pageThings.has(name)) return true
  // An ID made only of letters could be someone's name.
  return /\d/.test(value) && (otherIds.has(name) || pageThings.has(name.replace(/id$/, '')))
}

/** Keeps hashes that some apps use as addresses, such as `#/apply/step-2`. */
function cleanHash(hash: string): string {
  let [route = '', query = ''] = hash.split('?')
  let [start, ...parts] = route.split('/')
  let isRoute = (start === '#' || start === '#!') && parts.length > 0
  if (!isRoute || !parts.every((part) => part === '' || plainText.test(part))) return ''
  return route + cleanQuery(query)
}

/** The site as people know it, such as `example.com`. */
export function siteOf(url: string): string {
  return new URL(url).hostname.replace(/^www\./, '')
}
