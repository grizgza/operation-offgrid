import assert from 'node:assert/strict'
import test from 'node:test'
import { Packr } from 'msgpackr'
import protobuf from 'protobufjs'
import { Client } from 'ssh2'
import { createWorker } from 'tesseract.js'
import { isUnavailableOptionalLibzim } from '../../build/app/utils/optional_native.js'

test('libzim native loader failures are distinguished from corrupt archive errors', () => {
  for (const code of ['ERR_DLOPEN_FAILED', 'ERR_MODULE_NOT_FOUND', 'MODULE_NOT_FOUND']) {
    const error = Object.assign(new Error('native binding unavailable'), { code })
    assert.equal(isUnavailableOptionalLibzim(error), true)
  }
  assert.equal(isUnavailableOptionalLibzim(new Error('Could not locate the bindings file. Tried:')), true)
  assert.equal(isUnavailableOptionalLibzim(new Error('invalid archive')), false)
})

test('msgpackr JavaScript serialization works without depending on its optional extractor', () => {
  const packr = new Packr()
  const value = { title: 'offline', count: 3, nested: [true, null] }
  assert.deepEqual(packr.unpack(packr.pack(value)), value)
})

test('protobufjs runtime API is available without its advisory postinstall', () => {
  const parsed = protobuf.parse('syntax = "proto3"; message Offline { string value = 1; }')
  const Offline = parsed.root.lookupType('Offline')
  const encoded = Offline.encode(Offline.create({ value: 'ready' })).finish()
  assert.equal(Offline.decode(encoded).value, 'ready')
})

test('ssh2 remains importable when optional cpu-features acceleration is unavailable', () => {
  assert.equal(typeof Client, 'function')
  assert.doesNotThrow(() => new Client())
})

test('tesseract.js worker factory is available without executing its donation postinstall', () => {
  assert.equal(typeof createWorker, 'function')
})
