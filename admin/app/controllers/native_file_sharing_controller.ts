import type { HttpContext } from '@adonisjs/core/http'
import { request as upstreamRequest } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { applicationRoot, isDocker } from '#config/runtime'
import { nativeCopyparty, SHARED_FOLDERS } from '#services/native_copyparty_service'

const hopByHop = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade'])

export default class NativeFileSharingController {
  async page({ inertia, response }: HttpContext) {
    if (isDocker) return response.redirect('/settings/apps')
    return inertia.render('settings/file-sharing', { fileSharing: await nativeCopyparty.status(), folders: SHARED_FOLDERS })
  }

  async info({ response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native file sharing is unavailable in Docker mode.' })
    return nativeCopyparty.status()
  }

  async change({ request, response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native file sharing is unavailable in Docker mode.' })
    try {
      const action = request.input('action')
      let status
      switch (action) {
        case 'install': status = await nativeCopyparty.install(); break
        case 'update': status = await nativeCopyparty.update(); break
        case 'start': status = await nativeCopyparty.start(); break
        case 'stop': status = await nativeCopyparty.stop(); break
        case 'restart': status = await nativeCopyparty.restart(); break
        case 'remove':
          if (request.input('confirmed') !== true) return response.badRequest({ error: 'Confirm File Sharing removal first.' })
          status = await nativeCopyparty.remove(); break
        case 'storage': {
          const path = request.input('storagePath')
          if (typeof path !== 'string' || !path.trim()) return response.badRequest({ error: 'Enter an absolute shared storage directory.' })
          const storagePath = await nativeCopyparty.configureStorage(path.trim())
          status = await nativeCopyparty.status()
          return { ...status, storagePath }
        }
        default: return response.badRequest({ error: 'Unknown File Sharing action.' })
      }
      return status
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : 'File Sharing could not be changed.'
      return response.badRequest({ error })
    }
  }

  async open({ response }: HttpContext) {
    if (isDocker || (await nativeCopyparty.status()).status !== 'running') return response.redirect('/settings/apps')
    return response.redirect('/file-manager/')
  }

  async proxy({ request, response }: HttpContext) {
    try {
      await nativeCopyparty.assertProxyAllowed(
        request.request.socket.remoteAddress,
        request.header('origin'),
        request.header('host') || '',
        request.method()
      )
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'File Sharing access denied.'
      const status = message.includes('authentication') ? 403 : message.includes('origin') || message.includes('same-origin') ? 403 : 503
      return response.status(status).send(message)
    }

    // This reserved asset is loaded by Copyparty's supported --css-browser
    // hook. It shares the normal gateway access checks above and is never
    // served from a user-managed volume.
    const requestedPath = new URL(request.request.url || '/file-manager/', 'http://nomad.invalid').pathname
    const skinAssets: Record<string, { file: string; contentType: string }> = {
      '/file-manager/.nomad-offgrid.css': { file: 'offgrid.css', contentType: 'text/css; charset=utf-8' },
      '/file-manager/.nomad-offgrid.js': { file: 'offgrid-theme.js', contentType: 'text/javascript; charset=utf-8' },
    }
    const skinAsset = skinAssets[requestedPath]
    if (skinAsset) {
      if (!['GET', 'HEAD'].includes(request.method())) return response.status(405).send('Method Not Allowed')
      const asset = await readFile(join(applicationRoot, 'resources/native/copyparty', skinAsset.file))
      response.header('Content-Type', skinAsset.contentType)
        .header('Cache-Control', 'private, no-store, max-age=0')
        .header('X-Content-Type-Options', 'nosniff')
        .header('Content-Security-Policy', "default-src 'none'; style-src 'self'; script-src 'self'; base-uri 'none'")
      return response.send(request.method() === 'HEAD' ? '' : asset)
    }

    const incoming = request.request
    const outgoing = response.response
    const parsedBody = ['application/json', 'application/x-www-form-urlencoded'].some((type) => request.header('content-type')?.toLowerCase().startsWith(type))
    const url = incoming.url || '/file-manager/'
    const headers: Record<string, string | string[] | undefined> = {}
    for (const [name, value] of Object.entries(incoming.headers)) {
      const lower = name.toLowerCase()
      if (hopByHop.has(lower) || lower === 'host' || lower === 'cookie' || lower === 'authorization' || lower.startsWith('x-forwarded-')) continue
      if (value !== undefined) headers[lower] = value
    }
    headers.host = request.header('host')
    headers['x-forwarded-host'] = request.header('host')
    headers['x-forwarded-proto'] = request.protocol()
    headers['x-forwarded-for'] = incoming.socket.remoteAddress || ''

    let body: Buffer | null = null
    if (parsedBody && !['GET', 'HEAD'].includes(request.method())) {
      const value = request.body()
      const formPairs: Array<[string, string]> = Object.entries(value || {}).flatMap(([key, entry]) =>
        Array.isArray(entry) ? entry.map((item) => [key, String(item)] as [string, string]) : [[key, String(entry ?? '')] as [string, string]]
      )
      body = Buffer.from(request.header('content-type')?.toLowerCase().startsWith('application/json')
        ? JSON.stringify(value ?? {})
        : new URLSearchParams(formPairs).toString())
      headers['content-length'] = String(body.length)
    }

    const proxyStatus = await nativeCopyparty.status()
    await new Promise<void>((resolveProxy) => {
      const upstream = upstreamRequest({
        host: '127.0.0.1', port: proxyStatus.port,
        method: incoming.method, path: url, headers,
      }, (upstreamResponse) => {
        outgoing.statusCode = upstreamResponse.statusCode || 502
        for (const [name, value] of Object.entries(upstreamResponse.headers)) {
          if (value !== undefined && !hopByHop.has(name.toLowerCase())) outgoing.setHeader(name, value)
        }
        upstreamResponse.on('error', () => outgoing.destroy())
        upstreamResponse.pipe(outgoing)
      })
      let done = false
      const finish = () => { if (!done) { done = true; resolveProxy() } }
      outgoing.once('finish', finish)
      outgoing.once('close', finish)
      upstream.setTimeout(0)
      upstream.on('error', (error) => {
        if (!outgoing.headersSent) {
          outgoing.statusCode = 503
          outgoing.setHeader('Content-Type', 'text/plain; charset=utf-8')
          outgoing.end(`File Sharing is unavailable: ${error.message}`)
        } else outgoing.destroy(error)
        finish()
      })
      incoming.on('aborted', () => upstream.destroy())
      outgoing.on('close', () => { if (!outgoing.writableEnded) upstream.destroy() })
      if (body) upstream.end(body)
      else incoming.pipe(upstream)
    })
  }
}
