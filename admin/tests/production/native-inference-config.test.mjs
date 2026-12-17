import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boundedRuntimeInteger } from '../../build/app/utils/native_inference_config.js'

test('missing persisted idle timeout uses the managed 300-second default', () => {
  assert.equal(boundedRuntimeInteger(null, 300, 0, 86400), 300)
  assert.equal(boundedRuntimeInteger(undefined, 300, 0, 86400), 300)
  assert.equal(boundedRuntimeInteger('', 300, 0, 86400), 300)
})

test('explicit zero remains valid to disable idle unloading', () => {
  assert.equal(boundedRuntimeInteger(0, 300, 0, 86400), 0)
  assert.equal(boundedRuntimeInteger('0', 300, 0, 86400), 0)
})

test('valid settings are parsed while malformed or out-of-range values fall back', () => {
  assert.equal(boundedRuntimeInteger('120', 300, 0, 86400), 120)
  assert.equal(boundedRuntimeInteger('nope', 300, 0, 86400), 300)
  assert.equal(boundedRuntimeInteger(-1, 300, 0, 86400), 300)
})
