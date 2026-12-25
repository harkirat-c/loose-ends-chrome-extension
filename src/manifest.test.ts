import { expect, test } from 'vitest'
import pkg from '../package.json'
import manifest from '../public/manifest.json'

test('asks for no more access than the README justifies', () => {
  expect(manifest.permissions).toEqual(['sidePanel', 'storage'])
  expect(manifest.content_scripts.map(({ matches }) => matches)).toEqual([
    ['http://*/*', 'https://*/*'],
  ])
  for (let key of ['host_permissions', 'optional_permissions', 'optional_host_permissions']) {
    expect(manifest).not.toHaveProperty(key)
  }
})

test('cannot run in incognito', () => {
  expect(manifest.incognito).toBe('not_allowed')
})

test('has the same version as the package', () => {
  expect(manifest.version).toBe(pkg.version)
})
