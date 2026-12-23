import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { readSecret } from '../../scripts/backup-prompt.mjs'

test('reads a passphrase and confirmation from the same interactive stream', async () => {
  const input = new PassThrough()
  input.isTTY = true
  input.isRaw = false
  const rawModes = []
  input.setRawMode = (enabled) => { rawModes.push(enabled); input.isRaw = enabled }
  const output = { value: '', write(text) { this.value += text } }

  const firstRead = readSecret('Backup passphrase (12+ bytes)', input, output)
  input.write('long-enough-secret\n')
  assert.equal(await firstRead, 'long-enough-secret')
  assert.equal(input.destroyed, false)

  const confirmationRead = readSecret('Confirm backup passphrase', input, output)
  input.write('long-enough-secret\n')
  assert.equal(await confirmationRead, 'long-enough-secret')
  assert.equal(input.destroyed, false)
  assert.deepEqual(rawModes, [true, false, true, false])
  assert.match(output.value, /Confirm backup passphrase: /)

  input.destroy()
})
