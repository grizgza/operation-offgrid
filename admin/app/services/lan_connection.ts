import { networkInterfaces } from 'node:os'
import { boundToLan, configuredLan, currentListenerAddress } from '#services/access_network'
import { connectionUrls } from '#services/lan_gateway_addresses'

export function lanConnectionInfo(saved: boolean | null) {
  const enabled = configuredLan(saved)
  const active = boundToLan()
  const address = currentListenerAddress()
  const listener = address && typeof address !== 'string' ? address : null
  return { enabled, active, urls: connectionUrls(enabled && active, listener, networkInterfaces()) }
}
