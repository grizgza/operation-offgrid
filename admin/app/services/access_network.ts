import { isIP } from 'node:net'
import env from '#start/env'

export function isLoopbackHost(host: string) {
  return ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host)
}

export function isLocalPeer(address?: string) {
  return Boolean(address && (address === '::1' || address.startsWith('127.') || address.startsWith('::ffff:127.')))
}

export function configuredLan(saved: boolean | null) {
  return saved ?? (env.get('NOMAD_ALLOW_LAN', false) && !isLoopbackHost(env.get('HOST', '127.0.0.1')))
}

export function listenerHost(saved: boolean | null, authEnabled: boolean, confirmed: boolean) {
  const host = env.get('HOST', '127.0.0.1')
  if (saved === null && !isLoopbackHost(host) && !env.get('NOMAD_ALLOW_LAN', false)) {
    throw new Error('Non-loopback binding requires NOMAD_ALLOW_LAN=true or explicit LAN access in Settings.')
  }
  if (!configuredLan(saved)) return isLoopbackHost(host) ? host : '127.0.0.1'
  if (!authEnabled && !confirmed) {
    throw new Error('Confirm unauthenticated LAN access in Settings before binding to the network.')
  }
  return isLoopbackHost(host) ? '0.0.0.0' : host
}

export function boundToLan() {
  return !isLoopbackHost(process.env.HOST ?? '127.0.0.1')
}

export function validLanHost(hostname: string) {
  const address = hostname.replace(/^\[|\]$/g, '')
  return isIP(address) !== 0 || hostname === process.env.HOST
}
