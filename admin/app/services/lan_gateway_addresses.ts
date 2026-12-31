import { isIPv4 } from 'node:net'
import type { NetworkInterfaceInfo } from 'node:os'

/** Limit gateway binds to physical private LAN interfaces, never cellular or VPN. */
export function lanGatewayAddresses(interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>) {
  const addresses = new Set<string>()
  for (const [name, entries] of Object.entries(interfaces)) {
    if (!/^(?:wlan|wifi|eth|en)\d+$/i.test(name)) continue
    for (const entry of entries ?? []) {
      if (entry.internal || entry.family !== 'IPv4' || !isIPv4(entry.address)) continue
      const [a, b] = entry.address.split('.').map(Number)
      if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
        addresses.add(entry.address)
      }
    }
  }
  return [...addresses].sort()
}

/** Use local interface addresses and the actual listener, never the request Host. */
export function connectionUrls(enabled: boolean, listener: { address: string; port: number } | null,
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>) {
  if (!enabled || !listener || !Number.isInteger(listener.port) || listener.port < 1024 || listener.port > 65535) return []
  const wildcard = listener.address === '0.0.0.0' || listener.address === '::'
  return lanGatewayAddresses(interfaces)
    .filter((ip) => isIPv4(ip) && (wildcard || ip === listener.address))
    .map((ip) => `http://${ip}:${listener.port}/`)
}
