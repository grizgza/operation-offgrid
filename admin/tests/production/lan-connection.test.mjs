import test from 'node:test'
import assert from 'node:assert/strict'
import { connectionUrls } from '../../app/services/lan_gateway_addresses.ts'
import qrcode from '../../inertia/vendor/qrcode.mjs'

const iface = (address, internal = false) => ({ address, family: 'IPv4', internal, netmask: '', mac: '', cidr: null })
const interfaces = {
  wlan0: [iface('192.168.1.66')],
  eth0: [iface('10.1.2.3')],
  tun0: [iface('10.0.0.2')],
  rmnet0: [iface('10.2.3.4')],
  lo: [iface('127.0.0.1', true)],
  wlan1: [iface('8.8.8.8')],
}
test('only shares actual private LAN interfaces with an active enabled listener', () => {
  const listener = { address: '0.0.0.0', port: 8080 }
  assert.deepEqual(connectionUrls(false, listener, interfaces), [])
  assert.deepEqual(connectionUrls(true, null, interfaces), [])
  assert.deepEqual(connectionUrls(true, { ...listener, address: '127.0.0.1' }, interfaces), [])
  assert.deepEqual(connectionUrls(true, { ...listener, port: 0 }, interfaces), [])
  assert.deepEqual(connectionUrls(true, listener, interfaces), ['http://10.1.2.3:8080/', 'http://192.168.1.66:8080/'])
  assert.deepEqual(connectionUrls(true, { ...listener, address: '192.168.1.66' }, interfaces), ['http://192.168.1.66:8080/'])
})
test('offline QR encoder accepts the displayed credential-free URL', () => {
  const qr = qrcode(0, 'M')
  qr.addData('http://192.168.1.66:8080/', 'Byte')
  qr.make()
  assert.ok(qr.getModuleCount() >= 21)
  assert.equal(qr.isDark(0, 0), true)
})
