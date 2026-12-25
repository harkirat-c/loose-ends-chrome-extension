import { expect, test } from 'vitest'
import { cleanUrl, siteOf } from './url'

let page = 'https://example.com/apply'
let uuid = '3f2b8c1e-9d4a-4e7b-8a6f-1c2d3e4f5a6b'

test('keeps a plain address as it is', () => {
  expect(cleanUrl(page)).toBe(page)
  expect(cleanUrl('http://localhost:5173/')).toBe('http://localhost:5173/')
})

test.each([
  'id=42',
  `jobId=${uuid}`,
  'job_id=42',
  'job-id=42',
  'gh_jid=4567',
  'JobID=R-1024',
  'form=contact-us',
  'step=2',
])('keeps an ID the page needs: %s', (query) => {
  expect(cleanUrl(`${page}?${query}`)).toBe(`${page}?${query}`)
})

test.each([
  'email=jane@example.com',
  'name=Jane',
  'token=abc123',
  'userId=42',
  'session_id=42',
  'utm_source=mail',
  'paid=1',
  'id',
  'id=',
  'id=jane@example.com',
  'id=Jane%20Smith',
  'id=janesmith',
  'id=%2B16045550123',
  `id=${'a1'.repeat(20)}`,
])('drops what it cannot trust: %s', (query) => {
  expect(cleanUrl(`${page}?${query}`)).toBe(page)
})

test('keeps only the safe part of a mixed query', () => {
  expect(cleanUrl(`${page}?email=jane@example.com&jobId=42&utm_source=x`)).toBe(`${page}?jobId=42`)
})

test('gives the same link whatever order the query is in', () => {
  expect(cleanUrl(`${page}?step=2&id=1`)).toBe(cleanUrl(`${page}?id=1&step=2`))
})

test.each(['#/apply/step-2', '#!/apply', '#/', '#/apply/'])('keeps an app route: %s', (hash) => {
  expect(cleanUrl(page + hash)).toBe(page + hash)
})

test.each([
  '#section',
  '#access_token=abc123',
  '#/access_token=abc123',
  '#/users/jane@example.com',
  '#/users/Jane%20Smith',
  `#/reset/${'a1'.repeat(20)}`,
])('drops any other hash: %s', (hash) => {
  expect(cleanUrl(page + hash)).toBe(page)
})

test('cleans a query inside an app route too', () => {
  expect(cleanUrl(`${page}#/form?id=7&email=jane@example.com`)).toBe(`${page}#/form?id=7`)
})

test('cleaning a clean link changes nothing', () => {
  let link = `${page}?id=7&step=2#/form?id=8`
  expect(cleanUrl(link)).toBe(link)
})

test('drops a username, password and session ID', () => {
  expect(cleanUrl('https://jane:secret@example.com/apply;jsessionid=A1B2')).toBe(page)
})

test.each(['', 'not a link', 'javascript:alert(1)', 'file:///Users/jane/form.html', 'about:blank'])(
  'refuses anything that is not a web page: %s',
  (href) => {
    expect(cleanUrl(href)).toBeUndefined()
  },
)

test.each([
  ['https://www.example.com/apply', 'example.com'],
  ['https://jobs.example.com/', 'jobs.example.com'],
  ['http://localhost:5173/', 'localhost'],
  // Lookalike letters stay in their encoded form, so they can't pass for another site.
  ['https://exаmple.com/', 'xn--exmple-4nf.com'],
])('the site of %s is %s', (url, site) => {
  expect(siteOf(url)).toBe(site)
})
