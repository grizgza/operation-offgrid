import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { applicationRoot } from '#config/runtime'
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import { pipeline } from 'node:stream'
import { boundToLan, configuredLan, currentListenerAddress, isLocalPeer } from '#services/access_network'
import { readAccessSettings } from '#services/local_credentials'
import { ManagedListenerSet } from '#services/managed_listener_set'
import { lanGatewayAddresses } from '#services/lan_gateway_addresses'
import {
  KOLIBRI_PORT, KOLIBRI_ZIP_PORT, KOLIBRI_BACKEND_PORT, KOLIBRI_ZIP_BACKEND_PORT,
  kolibriAuthority, kolibriContentStoragePath, kolibriContentStorageRequestPath,
  kolibriFrameAncestors, kolibriUpstreamCookies, permittedBrowserRequest, scopedKolibriCookie, selectedCookies,
} from '#services/kolibri_gateway_policy'

function addresses() {
  return Object.values(networkInterfaces()).flatMap((items) => items ?? [])
    .filter((item) => item.family === 'IPv4' && !item.internal).map((item) => item.address)
}

function checkOffgridSession(cookie: string, port: number) {
  return new Promise<boolean>((resolve) => {
    const check = request({
      host: '127.0.0.1', port, path: '/api/kolibri/authorize', method: 'GET',
      headers: { host: '127.0.0.1:' + port, ...(cookie ? { cookie } : {}) }, timeout: 4000,
    }, (res) => { res.resume(); resolve(res.statusCode === 204) })
    check.on('timeout', () => check.destroy())
    check.on('error', () => resolve(false))
    check.end()
  })
}

function reject(res: ServerResponse, status: number, message: string) {
  if (!res.headersSent) res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
  res.end(message)
}

async function handle(req: IncomingMessage, res: ServerResponse, zip: boolean) {
  try {
    const port = zip ? KOLIBRI_ZIP_PORT : KOLIBRI_PORT
    const host = kolibriAuthority(req.headers.host, port, addresses())
    const listener = currentListenerAddress()
    if (!host || !listener || typeof listener === 'string') return reject(res, 403, 'Invalid gateway host')
    const peer = req.socket.remoteAddress
    const access = await readAccessSettings()
    if (!isLocalPeer(peer) && (!boundToLan() || !configuredLan(access.lanEnabled) ||
      (!access.authEnabled && !access.unauthenticatedLanConfirmed))) return reject(res, 403, 'LAN access is disabled')
    const mainPort = listener.port
    const own = 'http://' + host + ':' + port
    const parent = 'http://' + host + ':' + mainPort
    const app = 'http://' + host + ':' + KOLIBRI_PORT
    const rawPath = req.url ?? ''
    const path = rawPath.split('?')[0]
    const contentStoragePath = kolibriContentStoragePath(path, zip)
    const contentStorage = contentStoragePath !== null
    if (!permittedBrowserRequest({
      method: req.method ?? '', origin: req.headers.origin, referer: req.headers.referer,
      fetchSite: req.headers['sec-fetch-site'] as string | undefined,
      fetchDest: req.headers['sec-fetch-dest'] as string | undefined,
      own, parent, other: app, zip, path,
    })) return reject(res, 403, 'Cross-origin gateway request rejected')
    // Only the OFFGRID authenticator receives the OFFGRID session. It never reaches Kolibri.
    const offgridCookie = selectedCookies(req.headers.cookie, ['nomad-session'])
    if (!(await checkOffgridSession(offgridCookie, mainPort))) return reject(res, 401, 'Sign in to OFFGRID to continue')
    if (!zip && ['/kolibri/offgrid-bridge.js', '/kolibri/offgrid-theme.css'].includes(path)) {
      const file = path.endsWith('.js') ? 'offgrid-bridge.js' : 'offgrid-theme.css'
      const body = await readFile(join(applicationRoot, 'resources/native/kolibri', file))
      res.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'text/css',
        'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
      return res.end(body)
    }
    // Browsers send longer-path cookies first. An older assessment may have
    // left a root-path CSRF cookie. Session cookies remain strictly unique.
    const cookies = kolibriUpstreamCookies(zip, req.headers.cookie)
    const headers: Record<string, string> = { host: host + ':' + port, 'accept-encoding': 'identity' }
    for (const key of ['accept', 'accept-language', 'content-type', 'content-length', 'range', 'if-range',
      'if-none-match', 'if-modified-since', 'origin', 'referer', 'x-csrftoken', 'x-requested-with', 'user-agent']) {
      const value = req.headers[key]
      if (typeof value === 'string') headers[key] = value
    }
    if (cookies) headers.cookie = cookies
    const upstream = request({
      host: '127.0.0.2', port: zip && !contentStorage ? KOLIBRI_ZIP_BACKEND_PORT : KOLIBRI_BACKEND_PORT,
      method: req.method,
      path: contentStorage ? kolibriContentStorageRequestPath(rawPath, zip) : rawPath,
      headers, timeout: 30000,
    }, (reply) => {
      const output: Record<string, string | string[]> = { 'referrer-policy': 'strict-origin', 'x-content-type-options': 'nosniff' }
      for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag',
        'last-modified', 'cache-control', 'content-disposition', 'vary', 'content-security-policy']) {
        const value = reply.headers[key]
        if (value !== undefined) output[key] = value
      }
      const location = reply.headers.location
      if (location) {
        try {
          const target = new URL(location, own + rawPath)
          const allowedRedirect = contentStorage
            ? kolibriContentStoragePath(target.pathname, zip) !== null
            : zip
              ? target.pathname.startsWith('/zip-lab/')
              : target.pathname.startsWith('/kolibri/')
          if (target.origin !== own || !allowedRedirect) throw new Error()
          output.location = target.pathname + target.search + target.hash
        } catch {
          reply.resume()
          return reject(res, 502, 'Unexpected Kolibri redirect')
        }
      }
      if (!zip && !contentStorage) {
        const cookies = (reply.headers['set-cookie'] ?? []).map(scopedKolibriCookie).filter((value): value is string => Boolean(value))
        if (cookies.length) output['set-cookie'] = cookies
      }
      if (!contentStorage && (reply.headers['content-type'] ?? '').includes('text/html')) {
        output['cache-control'] = 'no-store'
        // ZIP documents contain nested same-origin frames. Permit the ZIP
        // origin as an ancestor while keeping the application origins separate.
        const ancestors = kolibriFrameAncestors(parent, app, zip)
        const existing = output['content-security-policy']
        output['content-security-policy'] = [
          ...(Array.isArray(existing) ? existing : existing ? [existing] : []),
          'frame-ancestors ' + ancestors,
          ...(!zip ? ["frame-src 'self' blob: data: http://" + host + ':' + KOLIBRI_ZIP_PORT] : []),
          ...(zip ? ["connect-src 'self'; form-action 'none'; base-uri 'self'"] : []),
        ]
      }
      if (!zip && !contentStorage && path.startsWith('/kolibri/') && reply.statusCode === 200 && (reply.headers['content-type'] ?? '').includes('text/html')) {
        // Inject only into trusted Kolibri HTML, never educational ZIP content.
        const chunks: Buffer[] = []
        let size = 0
        reply.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size > 4 * 1024 * 1024) { reply.destroy(); reject(res, 502, 'Kolibri HTML exceeded the gateway limit'); return }
          chunks.push(chunk)
        })
        reply.on('error', () => reject(res, 502, 'Kolibri response failed'))
        reply.on('end', () => {
          if (res.writableEnded) return
          const html = Buffer.concat(chunks).toString('utf8').replace('</head>',
            '<link rel="stylesheet" href="/kolibri/offgrid-theme.css"><script defer src="/kolibri/offgrid-bridge.js" data-parent-origin="' + parent + '"></script></head>')
          delete output['content-length']
          delete output.etag
          res.writeHead(reply.statusCode ?? 502, output)
          res.end(html)
        })
        return
      }
      res.writeHead(reply.statusCode ?? 502, output)
      pipeline(reply, res, () => {})
    })
    upstream.on('timeout', () => upstream.destroy())
    upstream.on('error', () => reject(res, 502, 'Kolibri is unavailable'))
    res.once('close', () => upstream.destroy())
    req.pipe(upstream)
  } catch {
    reject(res, 403, 'Gateway request rejected')
  }
}

function closeGateways(servers: Server[]) {
  for (const server of servers) { server.close(); server.closeAllConnections() }
}

async function openGateways(host: string) {
  // Bind both origins as a unit. Never use a wildcard that could occupy the private backend.
  const servers: Server[] = []
  try {
    for (const [port, zip] of [[KOLIBRI_PORT, false], [KOLIBRI_ZIP_PORT, true]] as const) {
      const server = createServer((req, res) => { void handle(req, res, zip) })
      servers.push(server)
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, host, () => { server.removeListener('error', reject); resolve() })
      })
    }
    return servers
  } catch (error) {
    closeGateways(servers)
    throw error
  }
}

const gateways = new ManagedListenerSet(
  () => boundToLan() ? lanGatewayAddresses(networkInterfaces()) : [],
  openGateways,
  closeGateways,
  '127.0.0.1',
  (host, error) => {
    const code = (error as NodeJS.ErrnoException)?.code ?? 'bind failed'
    console.error('Kolibri LAN gateway unavailable on ' + host + ' (' + code + '); retrying.')
  }
)
let networkCheck: NodeJS.Timeout | undefined
let gatewayGeneration = 0
let gatewayActive = false

export async function startKolibriGateways() {
  if (!gatewayActive) { gatewayActive = true; gatewayGeneration++ }
  const generation = gatewayGeneration
  try {
    await gateways.start()
    if (gatewayActive && generation === gatewayGeneration && !networkCheck) {
      networkCheck = setInterval(() => { void gateways.reconcile().catch(() => {}) }, 10000)
      networkCheck.unref()
    }
  } catch (error) {
    if (generation === gatewayGeneration) stopKolibriGateways()
    throw error
  }
}

export function stopKolibriGateways() {
  gatewayActive = false
  gatewayGeneration++
  if (networkCheck) clearInterval(networkCheck)
  networkCheck = undefined
  gateways.stop()
}
