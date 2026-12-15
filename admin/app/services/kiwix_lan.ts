import { createServer, request, type Server } from 'node:http'
import { isIP } from 'node:net'
import { pipeline } from 'node:stream'
import { boundToLan, configuredLan } from '#services/access_network'
import { trackAccessStream } from '#services/access_streams'
import { readAccessSettings } from '#services/local_credentials'
import { kiwixPort, supportsNativeKiwix } from '#services/native_kiwix'

const selected = Number(process.env.NOMAD_KIWIX_LAN_PORT ?? 0)
export const kiwixLanPort = Number.isInteger(selected) && selected >= 1024 && selected <= 65535 &&
  selected !== kiwixPort ? selected : null
let server: Server | undefined

export async function kiwixLanAllowed() {
  if (!supportsNativeKiwix || !kiwixLanPort || !boundToLan()) return false
  const access = await readAccessSettings()
  return configuredLan(access.lanEnabled) && !access.authEnabled && access.unauthenticatedLanConfirmed
}

export function startKiwixLan(onError: (error: Error) => void) {
  if (!supportsNativeKiwix || !kiwixLanPort || !boundToLan() || server) return
  server = createServer(async (incoming, outgoing) => {
    try {
      if (!(await kiwixLanAllowed())) {
        outgoing.writeHead(403).end('Kiwix LAN access is disabled')
        return
      }
      if (incoming.method !== 'GET' && incoming.method !== 'HEAD') {
        outgoing.writeHead(405, { Allow: 'GET, HEAD' }).end()
        return
      }
      const url = incoming.url
      const host = incoming.headers.host?.match(/^([\d.]+)(?::\d+)?$/)?.[1]
      if (!host || isIP(host) !== 4 || !url?.startsWith('/') || url.startsWith('//')) {
        outgoing.writeHead(400).end()
        return
      }
      const headers = Object.fromEntries(Object.entries(incoming.headers).filter(([name]) =>
        ['range', 'if-range', 'if-none-match', 'if-modified-since', 'accept', 'accept-encoding', 'accept-language'].includes(name)
      ))
      trackAccessStream(outgoing)
      // A prefixed Kiwix listener needs its welcome page at the configured root.
      // Older running listeners still serve the original root.
      const forward = (path: string, allowLegacy: boolean) => {
        const upstream = request({
          host: '127.0.0.1', port: kiwixPort, method: incoming.method, path, headers,
          timeout: 15_000,
        }, (reply) => {
          if (allowLegacy && (reply.statusCode === 302 || reply.statusCode === 404)) {
            reply.resume()
            forward('/', false)
            return
          }
          const forwarded = { ...reply.headers }
          for (const name of ['connection', 'keep-alive', 'set-cookie', 'transfer-encoding', 'upgrade']) delete forwarded[name]
          if (forwarded.location && (!forwarded.location.startsWith('/') || forwarded.location.startsWith('//'))) delete forwarded.location
          outgoing.writeHead(reply.statusCode ?? 502, forwarded)
          pipeline(reply, outgoing, () => {})
        })
        outgoing.once('close', () => upstream.destroy())
        upstream.on('timeout', () => upstream.destroy())
        upstream.on('error', () => {
          if (!outgoing.headersSent) outgoing.writeHead(502)
          outgoing.end()
        })
        upstream.end()
      }
      forward(url === '/' ? '/kiwix-content/' : url, url === '/')
    } catch {
      outgoing.writeHead(503).end('Kiwix LAN is unavailable')
    }
  })
  server.on('error', onError)
  server.listen(kiwixLanPort, '0.0.0.0')
}

export function stopKiwixLan() {
  server?.close()
  server?.closeAllConnections()
  server = undefined
}
