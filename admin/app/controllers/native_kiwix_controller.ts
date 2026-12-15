import { request as upstreamRequest } from 'node:http'
import { kiwixLibraryState } from '#services/kiwix_library_state'
import { trackAccessStream } from '#services/access_streams'
import { kiwixLanAllowed, kiwixLanPort } from '#services/kiwix_lan'
import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import { isDocker } from '#config/runtime'
import {
  importKiwixArchive, kiwixContent, kiwixPort, kiwixStatus, removeKiwixArchive,
  runKiwix, supportsNativeKiwix,
} from '#services/native_kiwix'

export default class NativeKiwixController {
  async library({ inertia }: HttpContext) {
    if (isDocker || !supportsNativeKiwix) {
      return inertia.render('information-library', { state: 'not-installed' })
    }
    const status = await kiwixStatus()
    if (status !== 'running') {
      return inertia.render('information-library', { state: kiwixLibraryState(status) })
    }
    try {
      const content = await kiwixContent()
      const state = kiwixLibraryState(status, content.files.length)
      if (state !== 'ready') return inertia.render('information-library', { state })
      // Upgrade a legacy loopback listener to the supported URL prefix once.
      await runKiwix('start')
      return inertia.render('information-library', { state: 'ready' })
    } catch {
      return inertia.render('information-library', { state: 'unavailable' })
    }
  }

  async proxy({ request, response }: HttpContext) {
    if (isDocker || !supportsNativeKiwix) return response.status(503).send('Kiwix is unavailable.')
    const method = request.method()
    if (method !== 'GET' && method !== 'HEAD') return response.status(405).header('Allow', 'GET, HEAD').send('Method not allowed.')
    let target: URL
    try {
      target = new URL(request.request.url || '/kiwix-content/', 'http://nomad.invalid')
    } catch {
      return response.badRequest('Invalid library path.')
    }
    if (target.origin !== 'http://nomad.invalid' ||
      (target.pathname !== '/kiwix-content' && !target.pathname.startsWith('/kiwix-content/')) ||
      target.pathname.includes('\\')) return response.badRequest('Invalid library path.')
    const path = (target.pathname === '/kiwix-content' ? '/kiwix-content/' : target.pathname) + target.search
    const headers: Record<string, string> = {}
    for (const name of ['range', 'if-range', 'if-none-match', 'if-modified-since', 'accept', 'accept-encoding', 'accept-language']) {
      const value = request.header(name)
      if (value) headers[name] = value
    }
    const outgoing = response.response
    await new Promise<void>((resolve) => {
      const upstream = upstreamRequest({ host: '127.0.0.1', port: kiwixPort, method, path, headers }, (reply) => {
        outgoing.statusCode = reply.statusCode || 502
        const excluded = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'set-cookie', 'access-control-allow-origin'])
        for (const [name, value] of Object.entries(reply.headers)) {
          if (value === undefined || excluded.has(name)) continue
          if (name === 'location') {
            try {
              const location = new URL(value, `http://127.0.0.1:${kiwixPort}`)
              if (location.origin !== `http://127.0.0.1:${kiwixPort}` || !location.pathname.startsWith('/kiwix-content/')) continue
              outgoing.setHeader(name, location.pathname + location.search + location.hash)
            } catch { /* discard invalid redirects */ }
          } else outgoing.setHeader(name, value)
        }
        // Only the OFFGRID shell may embed this same-origin workspace.
        outgoing.setHeader('X-Frame-Options', 'SAMEORIGIN')
        outgoing.setHeader('X-Content-Type-Options', 'nosniff')
        reply.on('error', () => outgoing.destroy())
        reply.pipe(outgoing)
      })
      const finish = () => resolve()
      outgoing.once('finish', finish)
      outgoing.once('close', finish)
      trackAccessStream(outgoing)
      upstream.setTimeout(15000, () => upstream.destroy(new Error('Kiwix connection timed out')))
      upstream.on('error', () => {
        if (!outgoing.headersSent) {
          outgoing.statusCode = 503
          outgoing.setHeader('Content-Type', 'text/plain; charset=utf-8')
          outgoing.end('Information Library is unavailable. Check Kiwix in Settings.')
        } else outgoing.destroy()
        finish()
      })
      request.request.once('aborted', () => upstream.destroy())
      outgoing.once('close', () => { if (!outgoing.writableEnded) upstream.destroy() })
      upstream.end()
    })
  }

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
