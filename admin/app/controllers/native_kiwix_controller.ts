import { kiwixLanAllowed, kiwixLanPort } from '#services/kiwix_lan'
import type { HttpContext } from '@adonisjs/core/http'
import { request as upstreamRequest } from 'node:http'
import { trackAccessStream } from '#services/access_streams'
import logger from '@adonisjs/core/services/logger'
import { isDocker } from '#config/runtime'
import {
  importKiwixArchive, kiwixContent, kiwixPort, kiwixStatus, removeKiwixArchive,
  runKiwix, supportsNativeKiwix,
} from '#services/native_kiwix'

const serviceRoot = '/information-library'
const hopByHopHeaders = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade'])
const allowedRequestHeaders = new Set(['accept', 'accept-encoding', 'accept-language', 'if-modified-since', 'if-none-match', 'range', 'if-range'])

export default class NativeKiwixController {
  async page({ inertia, response }: HttpContext) {
    if (isDocker) return response.redirect('/settings/apps')
    return inertia.render('settings/kiwix')
  }

  async info({ response }: HttpContext) {
    if (isDocker || !supportsNativeKiwix) return response.status(503).send({ status: 'unsupported' })
    const status = await kiwixStatus()
    const installed = status === 'stopped' || status === 'running'
    const [content, version, resources, logs] = await Promise.all([
      kiwixContent(),
      installed ? runKiwix('version').catch(() => null) : null,
      installed ? runKiwix('resources').catch(() => null) : null,
      runKiwix('logs').catch(() => null),
    ])
    return { status, port: kiwixPort, lanPort: await kiwixLanAllowed() ? kiwixLanPort : null, content, version, resources, logs }
  }

  async open({ request, response }: HttpContext) {
    const incomingUrl = new URL(request.request.url || serviceRoot, 'http://nomad.invalid')
    if (incomingUrl.pathname === serviceRoot) {
      return response.redirect(`${serviceRoot}/${incomingUrl.search}`)
    }
    if (isDocker || !supportsNativeKiwix) return response.redirect('/settings/kiwix?reason=unavailable')
    const status = await kiwixStatus()
    if (status !== 'running') return response.redirect('/settings/kiwix?reason=unavailable')
    try {
      if ((await kiwixContent()).files.length === 0) return response.redirect('/settings/kiwix?reason=no-archives')
    } catch {
      return response.redirect('/settings/kiwix?reason=unavailable')
    }
    return this.proxy({ request, response })
  }

  async proxy({ request, response }: Pick<HttpContext, 'request' | 'response'>) {
    if (isDocker || !supportsNativeKiwix) return response.status(503).send('Native Kiwix is unavailable.')
    const method = request.method()
    if (method !== 'GET' && method !== 'HEAD') return response.status(405).header('Allow', 'GET, HEAD').send('Method not allowed.')

    const incoming = request.request
    const rawUrl = incoming.url || `${serviceRoot}/`
    let target: URL
    try {
      target = new URL(rawUrl, 'http://nomad.invalid')
    } catch {
      return response.badRequest('Invalid Information Library path.')
    }
    if (target.origin !== 'http://nomad.invalid' ||
      (target.pathname !== `${serviceRoot}/` && !target.pathname.startsWith(`${serviceRoot}/`)) ||
      target.pathname.includes('\\')) {
      return response.badRequest('Invalid Information Library path.')
    }

    if (target.pathname === `${serviceRoot}/`) {
      const status = await kiwixStatus()
      if (status !== 'running') return response.redirect('/settings/kiwix?reason=unavailable')
      try {
        if ((await kiwixContent()).files.length === 0) return response.redirect('/settings/kiwix?reason=no-archives')
      } catch {
        return response.redirect('/settings/kiwix?reason=unavailable')
      }
    }

    const headers: Record<string, string | string[] | undefined> = {}
    for (const [name, value] of Object.entries(incoming.headers)) {
      const lower = name.toLowerCase()
      if (!hopByHopHeaders.has(lower) && allowedRequestHeaders.has(lower) && value !== undefined) headers[lower] = value
    }
    const outgoing = response.response
    const path = `${target.pathname}${target.search}`
    await new Promise<void>((resolveProxy) => {
      const upstream = upstreamRequest({ host: '127.0.0.1', port: kiwixPort, method, path, headers }, (reply) => {
        outgoing.statusCode = reply.statusCode || 502
        for (const [name, value] of Object.entries(reply.headers)) {
          const lower = name.toLowerCase()
          if (value === undefined || hopByHopHeaders.has(lower) || lower === 'set-cookie') continue
          if (lower === 'location') {
            try {
              const location = new URL(value, `http://127.0.0.1:${kiwixPort}`)
              if (location.origin !== `http://127.0.0.1:${kiwixPort}` || !location.pathname.startsWith(`${serviceRoot}/`)) continue
              outgoing.setHeader(name, `${location.pathname}${location.search}${location.hash}`)
              continue
            } catch { continue }
          }
          outgoing.setHeader(name, value)
        }
        outgoing.setHeader('X-Content-Type-Options', 'nosniff')
        reply.on('error', () => outgoing.destroy())
        reply.pipe(outgoing)
      })
      let done = false
      const finish = () => { if (!done) { done = true; resolveProxy() } }
      outgoing.once('finish', finish)
      outgoing.once('close', finish)
      trackAccessStream(outgoing)
      upstream.setTimeout(0)
      upstream.on('error', (error) => {
        if (!outgoing.headersSent) {
          outgoing.statusCode = 503
          outgoing.setHeader('Content-Type', 'text/plain; charset=utf-8')
          outgoing.end(`Information Library is unavailable: ${error.message}`)
        } else outgoing.destroy(error)
        finish()
      })
      incoming.on('aborted', () => upstream.destroy())
      outgoing.on('close', () => { if (!outgoing.writableEnded) upstream.destroy() })
      upstream.end()
    })
  }

  async change({ request, response }: HttpContext) {
    if (isDocker || !supportsNativeKiwix) return response.status(503).send({ error: 'Native Kiwix unavailable' })
    const action: unknown = request.input('action')
    try {
      switch (action) {
        case 'install': case 'update': case 'start': case 'stop': case 'restart': case 'refresh':
          await runKiwix(action)
          break
        case 'import': {
          const upload = request.file('archive', { extnames: ['zim'], size: '100mb' })
          if (!upload?.isValid || !upload.tmpPath) throw new Error('Choose a ZIM file up to 100 MiB')
          await importKiwixArchive(upload.tmpPath, upload.clientName)
          break
        }
        case 'remove': {
          const filename: unknown = request.input('filename')
          if (typeof filename !== 'string' || request.input('confirmed') !== true) {
            return response.badRequest({ error: 'Confirm archive removal first' })
          }
          await removeKiwixArchive(filename)
          break
        }
        default: return response.badRequest({ error: 'Unknown Kiwix action' })
      }
      return { status: await kiwixStatus() }
    } catch (error) {
      logger.warn({ err: error }, 'Native Kiwix action failed')
      return response.badRequest({ error: error instanceof Error ? error.message.slice(0, 1500) : 'Kiwix action failed' })
    }
  }
}
