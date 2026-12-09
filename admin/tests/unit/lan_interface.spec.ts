import { test } from '@japa/runner'
import { chooseLanIpv4 } from '../../app/services/lan_interface.js'
import type { Systeminformation } from 'systeminformation'

type NetworkInterface = Systeminformation.NetworkInterfacesData

function networkInterface(overrides: Partial<NetworkInterface>): NetworkInterface {
  return {
    iface: 'wlan0', ifaceName: 'wlan0', default: false, ip4: '192.168.50.54', ip4subnet: '255.255.255.0',
    ip6: '', ip6subnet: '', mac: '00:00:00:00:00:00', internal: false, virtual: true, operstate: '',
    type: 'unknown', duplex: '', mtu: null, speed: null, dhcp: false, dnsSuffix: '', ieee8021xAuth: '',
    ieee8021xState: '', carrierChanges: 0, ...overrides,
  }
}

test('LAN address detection recognizes Android Wi-Fi even when systeminformation marks it virtual', ({ assert }) => {
  const candidates = [
    networkInterface({ iface: 'dummy0', ifaceName: 'dummy0', default: true, ip4: '', virtual: true }),
    networkInterface({ iface: 'rmnet_data0', ifaceName: 'rmnet_data0', ip4: '10.20.1.2', virtual: false }),
    networkInterface({ iface: 'tun0', ifaceName: 'tun0', ip4: '10.8.0.2', virtual: false }),
    networkInterface({ iface: 'lo', ifaceName: 'lo', ip4: '127.0.0.1', internal: true, virtual: false }),
    networkInterface({ iface: 'wlan0', ifaceName: 'wlan0', ip4: '192.168.50.54', virtual: true }),
  ]
  assert.equal(chooseLanIpv4(candidates), '192.168.50.54')
})

test('LAN address detection prefers the active default Wi-Fi or Ethernet interface', ({ assert }) => {
  const wifi = networkInterface({ iface: 'wlan0', ip4: '192.168.1.20', virtual: true })
  const ethernet = networkInterface({ iface: 'eth0', ifaceName: 'eth0', ip4: '10.0.0.8', default: true, virtual: false, type: 'wired' })
  assert.equal(chooseLanIpv4([wifi, ethernet]), '10.0.0.8')
})

test('LAN address detection rejects link-local, public, VPN, cellular and virtual interfaces', ({ assert }) => {
  const candidates = [
    networkInterface({ iface: 'wlan0', ip4: '169.254.1.1', virtual: false }),
    networkInterface({ iface: 'eth0', ip4: '8.8.8.8', virtual: false }),
    networkInterface({ iface: 'ppp0', ip4: '192.168.1.12', virtual: false }),
    networkInterface({ iface: 'docker0', ip4: '172.20.0.1', virtual: true }),
  ]
  assert.isNull(chooseLanIpv4(candidates))
})
