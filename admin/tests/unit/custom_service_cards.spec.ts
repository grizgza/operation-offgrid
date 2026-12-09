import { test } from '@japa/runner'
import { CustomCardValidationError, parseCustomCardInput, validatePngIcon } from '../../app/services/custom_service_cards.js'

const validInput = {
  name: 'Plex', description: 'Local media server', url: 'http://plex.local', port: 32400,
  icon: 'IconDeviceTv', accentColor: '#E5A00D', openInNewTab: true, availabilityIndicator: true,
}

test('custom service URLs are HTTP(S), canonical, and credential-free', ({ assert }) => {
  const plex = parseCustomCardInput(validInput)
  assert.equal(plex.url, 'http://plex.local:32400/')
  assert.equal(plex.port, 32400)
  assert.equal(plex.accentColor, '#E5A00D')
  for (const url of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'http://user:pass@plex.local', 'http://plex.local/#token']) {
    assert.throws(() => parseCustomCardInput({ ...validInput, url }), CustomCardValidationError)
  }
  assert.throws(() => parseCustomCardInput({ ...validInput, port: 65536 }), /1 to 65535/)
  assert.throws(() => parseCustomCardInput({ ...validInput, icon: 'IconScript' }), /supported icons/)
  assert.throws(() => parseCustomCardInput({ ...validInput, accentColor: 'url(javascript:alert(1))' }), /accent color/)
})

test('custom icons must be bounded, complete PNGs with small dimensions', ({ assert }) => {
  const onePixelPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLZ8AAAAASUVORK5CYII=', 'base64')
  assert.doesNotThrow(() => validatePngIcon(onePixelPng))
  assert.throws(() => validatePngIcon(Buffer.from('<svg onload="alert(1)"></svg>')), /PNG icon/)
  const tooLarge = Buffer.from(onePixelPng)
  tooLarge.writeUInt32BE(513, 16)
  assert.throws(() => validatePngIcon(tooLarge), /512 by 512/)
})
