import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import type { LookupFunction } from 'node:net'
import http from 'node:http'
import https from 'node:https'

export type PlexAvailability = {
  status: 'online' | 'offline' | 'authentication_required'
  message: string
}

export function classifyPlexIdentityResponse(statusCode: number, body: string): PlexAvailability {
  if (statusCode === 401 || statusCode === 403) {
    return { status: 'authentication_required', message: 'The Plex identity endpoint requires authentication. Check the server or reverse-proxy access policy.' }
  }
  if (statusCode >= 300 && statusCode < 400) {
    return { status: 'offline', message: 'Plex redirected its identity request. Use the direct local Plex server address rather than a redirecting proxy URL.' }
  }
  if (statusCode !== 200) {
    return { status: 'offline', message: `Plex returned HTTP ${statusCode} from /identity. Check that the server is running on port 32400.` }
  }
  if (/<MediaContainer\b[^>]*\bmachineIdentifier\s*=/i.test(body)) {
    return { status: 'online', message: 'Plex Media Server responded to its local identity check.' }
  }
  return { status: 'offline', message: 'The host responded, but it did not return a Plex server identity. Check the Plex address and port.' }
}

export function isAllowedPlexAddress(address: string) {
  const family = isIP(address)
  if (family === 4) {
    const octets = address.split('.').map(Number)
    const [a, b] = octets
    return a === 10 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168
  }
  if (family === 6) {
    const normalized = address.toLowerCase()
    return normalized.startsWith('fc') || normalized.startsWith('fd')
  }
  return false
}

async function resolvePrivateHost(hostname: string) {
  const cleanHost = hostname.replace(/^\[|\]$/g, '')
  if (isIP(cleanHost)) {
    if (!isAllowedPlexAddress(cleanHost)) throw new Error('Plex checks are limited to private LAN addresses; loopback, link-local, and public addresses are blocked.')
    return [cleanHost]
  }
  let lookupTimer: ReturnType<typeof setTimeout> | undefined
  let addresses: string[]
  try {
    addresses = await Promise.race([
      lookup(cleanHost, { all: true, verbatim: true }).then((values) => values.map((value) => value.address)),
      new Promise<never>((_, reject) => { lookupTimer = setTimeout(() => reject(new Error('Plex hostname lookup timed out. Check the address and local DNS.')), 1500) }),
    ])
  } finally {
    if (lookupTimer) clearTimeout(lookupTimer)
  }
  if (!addresses.length || addresses.some((address) => !isAllowedPlexAddress(address))) {
    throw new Error('Plex hostname must resolve only to a private LAN address. Public, loopback, and link-local targets are blocked.')
  }
  return addresses
}

export async function checkPlexIdentity(rawUrl: string): Promise<PlexAvailability> {
  const checkStartedAt = Date.now()
  const checkTimeoutMs = 3000
  let configured: URL
  try { configured = new URL(rawUrl) } catch {
    return { status: 'offline', message: 'The saved Plex address is invalid. Edit the Plex card and enter its local web address.' }
  }
  if (!['http:', 'https:'].includes(configured.protocol) || configured.username || configured.password || configured.hash) {
    return { status: 'offline', message: 'Use an HTTP or HTTPS Plex address without credentials or a URL fragment.' }
  }
  const port = Number(configured.port || (configured.protocol === 'https:' ? 443 : 80))
  if (port !== 32400) {
    return { status: 'offline', message: 'Plex availability checks use the server identity endpoint on TCP port 32400. The saved launch address is unchanged.' }
  }

  let addresses: string[]
  try {
    addresses = await resolvePrivateHost(configured.hostname)
  } catch (error) {
    return { status: 'offline', message: error instanceof Error ? error.message : 'The Plex host could not be resolved safely.' }
  }

  const requestBudgetMs = checkTimeoutMs - (Date.now() - checkStartedAt)
  if (requestBudgetMs <= 0) {
    return { status: 'offline', message: 'Plex address resolution exceeded the 3-second availability check limit. Check the local address and DNS.' }
  }

  const target = new URL(configured.origin)
  target.pathname = '/identity'
  target.search = ''
  target.hash = ''
  const transport = target.protocol === 'https:' ? https : http
  const pinnedLookup: LookupFunction = ((_hostname, options, callback) => {
    if (options.all) {
      callback(null, addresses.map((address) => ({ address, family: isIP(address) })))
      return
    }
    const address = addresses.find((value) => isIP(value) === 4) ?? addresses[0]
    callback(null, address, isIP(address))
  }) as LookupFunction

  return new Promise((resolve) => {
    let timedOut = false
    let completed = false
    let totalTimer: ReturnType<typeof setTimeout>
    const finish = (result: PlexAvailability) => {
      if (completed) return
      completed = true
      clearTimeout(totalTimer)
      resolve(result)
    }
    const request = transport.request(target, {
      method: 'GET', path: '/identity',
      headers: { Accept: 'application/xml,text/xml;q=0.9', 'Cache-Control': 'no-cache' },
      lookup: pinnedLookup,
      timeout: Math.min(2500, requestBudgetMs),
    }, (response) => {
      const status = response.statusCode ?? 0
      if (status !== 200) {
        response.resume()
        finish(classifyPlexIdentityResponse(status, ''))
        return
      }
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => {
        body += chunk
        if (body.length > 8192) request.destroy(new Error('Plex identity response exceeded the size limit.'))
      })
      response.on('end', () => {
        finish(classifyPlexIdentityResponse(status, body))
      })
    })
    request.on('timeout', () => { timedOut = true; request.destroy(new Error('timeout')) })
    request.on('error', () => finish({
      status: 'offline',
      message: timedOut
        ? 'Plex did not respond within the 3-second check limit. Check that the server is awake and reachable on the local network.'
        : 'Could not connect to Plex on the local network. Check the server address, port 32400, and Wi-Fi connection.',
    }))
    totalTimer = setTimeout(() => { timedOut = true; request.destroy(new Error('timeout')) }, requestBudgetMs)
    request.end()
  })
}
