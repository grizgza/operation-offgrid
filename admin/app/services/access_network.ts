import type { Server } from 'node:http'
import { BlockList, isIP } from 'node:net'
import env from '#start/env'

const loopback = new BlockList()
loopback.addSubnet('127.0.0.0', 8, 'ipv4')
loopback.addAddress('::1', 'ipv6')
let listener: Server | undefined

export function isLoopbackHost(host: string) {
  return host.toLowerCase() === 'localhost' || isLocalPeer(unbracket(host))
}

export function isLocalPeer(address?: string) {
  if (!address) return false
  const family = isIP(address)
  return family !== 0 && loopback.check(address, family === 4 ? 'ipv4' : 'ipv6')
}

function unbracket(host: string) {
  return host.replace(/^\[|\]$/g, '')
}

export function configuredLan(saved: boolean | null) {
  return saved ?? (env.get('NOMAD_ALLOW_LAN', false) && !isLoopbackHost(env.get('HOST', '127.0.0.1')))
}

export function listenerHost(saved: boolean | null, authEnabled: boolean, confirmed: boolean) {
  const host = env.get('HOST', '127.0.0.1')
  if (saved === null && !isLoopbackHost(host) && !env.get('NOMAD_ALLOW_LAN', false)) {
    throw new Error('Non-loopback binding requires NOMAD_ALLOW_LAN=true or explicit LAN access in Settings.')
  }
  if (configuredLan(saved) && !authEnabled && !confirmed) {
    throw new Error('Confirm unauthenticated LAN access in Settings before binding to the network.')
  }
  if (saved !== null) return saved ? '0.0.0.0' : '127.0.0.1'
  return host.toLowerCase() === 'localhost' ? '127.0.0.1' : unbracket(host)
}

export function trackHttpListener(server: Server) {
  listener = server
}

export function currentListenerAddress() {
  return listener?.address() ?? null
}

export function boundToLan() {
  const address = listener?.address()
  return Boolean(address && typeof address !== 'string' && !isLocalPeer(address.address))
}

export function validLanHost(hostname: string) {
  return isIP(unbracket(hostname)) !== 0 || hostname === process.env.HOST
}
