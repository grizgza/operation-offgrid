import assert from 'node:assert/strict'
import test from 'node:test'
import {
  EASY_SETUP_PROFILES,
  easySetupAvailability,
  parseCatalogSize,
  sumKnownSizes,
} from '../../inertia/lib/easySetup.ts'

test('Easy Setup exposes editable profiles with valid unique capability identifiers', () => {
  assert.deepEqual(EASY_SETUP_PROFILES.map((profile) => profile.id), [
    'core', 'essential', 'basecamp', 'expedition', 'custom',
  ])
  assert.ok(EASY_SETUP_PROFILES.find((profile) => profile.id === 'core')?.capabilities.includes('maps'))
  assert.deepEqual(EASY_SETUP_PROFILES.find((profile) => profile.id === 'custom')?.capabilities, [])
  for (const profile of EASY_SETUP_PROFILES) {
    assert.ok(profile.contentGuidance.length > 0)
    assert.equal(new Set(profile.capabilities).size, profile.capabilities.length)
    assert.ok(profile.capabilities.every((capability) => typeof capability === 'string' && capability.length > 0))
  }
  assert.equal(new Set(EASY_SETUP_PROFILES.map((profile) => profile.contentGuidance)).size, EASY_SETUP_PROFILES.length)
})

test('capability state distinguishes ready, available, unavailable and unsupported', () => {
  assert.equal(easySetupAvailability({ installed: true, supported: true }), 'ready')
  assert.equal(easySetupAvailability({ installed: false, supported: true }), 'available')
  assert.equal(easySetupAvailability({ installed: false, supported: true, available: false }), 'unavailable')
  assert.equal(easySetupAvailability({ installed: false, supported: false }), 'unsupported')
  assert.equal(easySetupAvailability({ installed: true, supported: false }), 'ready')
})

test('catalog sizes are converted only when their units are explicit', () => {
  assert.equal(parseCatalogSize('1.5 GB'), 1.5 * 1000 ** 3)
  assert.equal(parseCatalogSize('2 MiB'), 2 * 1024 ** 2)
  assert.equal(parseCatalogSize(4096), 4096)
  assert.equal(parseCatalogSize('1200000'), null)
  assert.equal(parseCatalogSize('unknown'), null)
  assert.equal(parseCatalogSize(-2), null)
})

test('unknown catalog entries are excluded from known-byte totals rather than fabricated', () => {
  assert.equal(sumKnownSizes([100, null, undefined, Number.NaN, -5, 25]), 125)
})
