import assert from 'node:assert/strict'
import test from 'node:test'
import { kiwixLibraryState } from '../../build/app/services/kiwix_library_state.js'

test('Kiwix library guidance distinguishes availability and archive count', () => {
  assert.equal(kiwixLibraryState('running', 1), 'ready')
  assert.equal(kiwixLibraryState('running', 0), 'empty')
  assert.equal(kiwixLibraryState('running'), 'unavailable')
  assert.equal(kiwixLibraryState('stopped'), 'stopped')
  assert.equal(kiwixLibraryState('not-installed'), 'not-installed')
  assert.equal(kiwixLibraryState('failed'), 'unavailable')
})
