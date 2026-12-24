import { test } from '@japa/runner'
import { ManagedListenerSet } from '../../app/services/managed_listener_set.js'
import { lanGatewayAddresses } from '../../app/services/lan_gateway_addresses.js'
import type { NetworkInterfaceInfo } from 'node:os'
import { createServer, type Server } from 'node:http'

function address(value: string, internal = false): NetworkInterfaceInfo {
  return { address: value, family: 'IPv4', internal, netmask: '255.255.255.0',
    mac: '00:00:00:00:00:00', cidr: value + '/24' }
}

test('gateway addresses exclude cellular, VPN, public, loopback and link-local interfaces', ({ assert }) => {
  assert.deepEqual(lanGatewayAddresses({
    wlan0: [address('192.168.1.4'), address('169.254.1.1')],
    eth0: [address('10.1.2.3'), address('8.8.8.8')],
    rmnet0: [address('10.2.2.2')], tun0: [address('172.16.1.1')],
    lo: [address('127.0.0.1', true)], wifi0: [address('192.168.1.4')],
  }), ['10.1.2.3', '192.168.1.4'])
})

test('listeners follow LAN loss, return and address changes without reopening loopback', async ({ assert }) => {
  let hosts = ['192.168.1.4']
  const opened: string[] = []
  const closed: string[] = []
  const set = new ManagedListenerSet(() => hosts, async (host) => {
    opened.push(host)
    return host
  }, (host) => { closed.push(host) })
  await set.start()
  hosts = []
  await set.reconcile()
  hosts = ['192.168.1.5']
  await set.reconcile()
  await set.reconcile()
  assert.deepEqual(opened, ['127.0.0.1', '192.168.1.4', '192.168.1.5'])
  assert.deepEqual(closed, ['192.168.1.4'])
  set.stop()
  assert.deepEqual(closed, ['192.168.1.4', '127.0.0.1', '192.168.1.5'])
})

test('a transient LAN bind failure retries while a loopback bind failure fails startup', async ({ assert }) => {
  let failing = true
  const opened: string[] = []
  const failures: string[] = []
  const set = new ManagedListenerSet(() => ['192.168.1.4'], async (host) => {
    if (host === '192.168.1.4' && failing) throw new Error('interface unavailable')
    opened.push(host)
    return host
  }, () => {}, '127.0.0.1', (host) => { failures.push(host) })
  await set.start()
  await set.reconcile()
  failing = false
  await set.reconcile()
  assert.deepEqual(opened, ['127.0.0.1', '192.168.1.4'])
  assert.deepEqual(failures, ['192.168.1.4'])
  set.stop()
  const broken = new ManagedListenerSet(() => [], async () => { throw new Error('loopback unavailable') }, () => {})
  await assert.rejects(() => broken.start(), 'loopback unavailable')
  broken.stop()
})

test('stopping during an in-flight bind closes the late listener', async ({ assert }) => {
  let finish!: (value: string) => void
  let entered!: () => void
  const started = new Promise<void>((resolve) => { entered = resolve })
  const closed: string[] = []
  const set = new ManagedListenerSet(() => [], async () => {
    entered()
    return new Promise<string>((resolve) => { finish = resolve })
  }, (host) => { closed.push(host) })
  const opening = set.start()
  await started
  set.stop()
  finish('127.0.0.1')
  await opening
  assert.deepEqual(closed, ['127.0.0.1'])
})

test('real isolated loopback listeners close and return after a simulated LAN change', async ({ assert }) => {
  let hosts: string[] = []
  const opened = new Map<string, Server>()
  const set = new ManagedListenerSet(() => hosts, async (label) => {
    const server = createServer((_request, response) => response.end('isolated'))
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => { server.removeListener('error', reject); resolve() })
    })
    opened.set(label, server)
    return server
  }, (server) => { server.close(); server.closeAllConnections() })
  try {
    await set.start()
    hosts = ['simulated-lan']
    await set.reconcile()
    const first = opened.get('simulated-lan')!
    const address = first.address()
    assert.isTrue(Boolean(address && typeof address !== 'string'))
    if (!address || typeof address === 'string') throw new Error('Missing isolated address')
    const response = await fetch('http://127.0.0.1:' + address.port, { headers: { connection: 'close' } })
    assert.equal(await response.text(), 'isolated')
    hosts = []
    await set.reconcile()
    assert.isFalse(first.listening)
    hosts = ['simulated-lan']
    await set.reconcile()
    assert.isTrue(opened.get('simulated-lan')!.listening)
    assert.notEqual(opened.get('simulated-lan'), first)
  } finally { set.stop() }
})
