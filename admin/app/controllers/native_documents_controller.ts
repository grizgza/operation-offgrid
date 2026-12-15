import type { HttpContext } from '@adonisjs/core/http'
import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { extname, isAbsolute, join, relative, sep } from 'node:path'
import { applicationRoot } from '#config/runtime'
import { nativeDocuments } from '#services/native_documents_service'

export const documentPolicy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "connect-src 'self' blob:",
  "img-src 'self' blob: data:",
  "font-src 'self' blob: data:",
  "media-src 'self' blob:",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')
const pdfPolicy = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: data:",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "frame-src blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ')
const foliatePolicy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' blob:",
  "img-src 'self' blob: data:",
  "font-src 'self' blob: data:",
  "media-src 'self' blob:",
  "frame-src blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ')

function contained(parent: string, child: string) {
  const path = relative(parent, child)
  return path === '' || (path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path))
}

function safeAssetPath(parts: unknown) {
  if (!Array.isArray(parts) || !parts.length || parts.some((part) => typeof part !== 'string' || !part || part === '.' || part === '..' || part.includes('\\') || part.includes('\0'))) return null
  return parts.join('/')
}

export function parseByteRange(value: string | undefined, size: number) {
  if (!value) return { status: 200 as const, start: 0, end: Math.max(0, size - 1) }
  const match = /^bytes=(\d*)-(\d*)$/.exec(value)
  if (!match || (!match[1] && !match[2]) || value.includes(',') || size <= 0) return null
  let start = 0
  let end = size - 1
  if (match[1]) {
    start = Number(match[1])
    if (match[2]) end = Math.min(end, Number(match[2]))
  } else {
    const suffix = Number(match[2])
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null
    start = Math.max(0, size - suffix)
  }
  if (!Number.isSafeInteger(start) || start < 0 || start > end || start >= size) return null
  return { status: 206 as const, start, end }
}

function assetType(filename: string) {
  return ({
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.ttf': 'font/ttf', '.otf': 'font/otf', '.pfb': 'application/x-font-type1', '.bcmap': 'application/octet-stream',
    '.ftl': 'text/plain; charset=utf-8', '.properties': 'text/plain; charset=utf-8', '.icc': 'application/vnd.iccprofile',
  } as Record<string, string>)[extname(filename).toLowerCase()] ?? 'application/octet-stream'
}

export default class NativeDocumentsController {
  async page({ inertia, response }: HttpContext) {
    response.header('Content-Security-Policy', documentPolicy)
      .header('Cache-Control', 'private, no-store, max-age=0')
      .header('Referrer-Policy', 'no-referrer')
      .header('X-Content-Type-Options', 'nosniff')
    const [library, recent] = await Promise.all([nativeDocuments.library(), nativeDocuments.recent(6)])
    return inertia.render('documents', { ...library, recent })
  }

  async status() {
    return nativeDocuments.status()
  }

  async library({ request }: HttpContext) {
    const query = request.qs()
    return nativeDocuments.library({ id: typeof query.id === 'string' ? query.id : undefined, search: typeof query.search === 'string' ? query.search : '', format: typeof query.format === 'string' ? query.format : '', category: typeof query.category === 'string' ? query.category : '', locationKey: typeof query.locationKey === 'string' ? query.locationKey : '', sort: typeof query.sort === 'string' ? query.sort : 'title', offset: Number(query.offset) || 0, limit: Number(query.limit) || 100 })
  }

  async recent() {
    return { items: await nativeDocuments.recent(6) }
  }

  async openDocument({ request, response }: HttpContext) {
    const state = await nativeDocuments.recordOpened(request.param('id'))
    if (!state) return response.notFound({ error: 'This document is unavailable. Refresh the library and check its configured storage.' })
    return state
  }

  async savePosition({ request, response }: HttpContext) {
    const body = request.body() as { pdfPage?: unknown; pdfPageCount?: unknown; epubLocator?: unknown; progress?: unknown }
    if (typeof body.progress !== 'number') return response.badRequest({ error: 'Reading progress must be a number between zero and one.' })
    const accepted = await nativeDocuments.savePosition(request.param('id'), {
      pdfPage: typeof body.pdfPage === 'number' ? body.pdfPage : undefined,
      pdfPageCount: typeof body.pdfPageCount === 'number' ? body.pdfPageCount : undefined,
      epubLocator: typeof body.epubLocator === 'string' ? body.epubLocator : null,
      progress: body.progress,
    })
    if (!accepted) return response.status(409).send({ error: 'Reading position was not saved. The document may have changed or its storage is unavailable.' })
    return { saved: true }
  }

  async clearPosition({ request, response }: HttpContext) {
    if (!await nativeDocuments.clearPosition(request.param('id'))) return response.notFound({ error: 'Document was not found.' })
    return { cleared: true }
  }

  async saveThumbnail({ request, response }: HttpContext) {
    const body = request.body() as { type?: unknown; data?: unknown }
    if (typeof body.type !== 'string' || !['image/webp', 'image/jpeg'].includes(body.type) || typeof body.data !== 'string' || body.data.length > 350_000 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(body.data)) return response.badRequest({ error: 'Thumbnail must be a small JPEG or WebP image.' })
    const bytes = Buffer.from(body.data, 'base64')
    if (!await nativeDocuments.savePdfThumbnail(request.param('id'), body.type, bytes)) return response.badRequest({ error: 'The PDF thumbnail could not be saved or exceeds the 256 KiB limit.' })
    return { saved: true }
  }

  async thumbnail({ request, response }: HttpContext) {
    const result = await nativeDocuments.pdfThumbnail(request.param('id'))
    if (!result?.bytes || !['image/webp', 'image/jpeg'].includes(result.type)) return response.notFound()
    return response.header('Content-Type', result.type).header('Content-Length', String(result.bytes.length))
      .header('Cache-Control', 'private, max-age=86400').header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('X-Content-Type-Options', 'nosniff').header('Cross-Origin-Resource-Policy', 'same-origin').send(result.bytes)
  }

  async rescan({ response }: HttpContext) {
    try { return await nativeDocuments.scan() }
    catch (cause) { return response.badRequest({ error: cause instanceof Error ? cause.message : 'The document library scan failed.' }) }
  }

  async file({ request, response }: HttpContext) {
    const located = await nativeDocuments.file(request.param('id'))
    if (!located) return response.notFound({ error: 'This document is not in the current library. Refresh the library and try again.' })
    if ('unavailable' in located) return response.status(410).send({ error: 'The configured storage location is unavailable. Reconnect it in Settings → Storage; Operation OFFGRID did not use another storage location.' })
    if ('changed' in located) return response.status(409).send({ error: 'This document changed after the last scan. Refresh the library before opening it.' })
    const { record, file } = located
    const size = record.size_bytes
    const parsedRange = parseByteRange(request.header('range'), size)
    if (!parsedRange) return response.status(416).header('Content-Range', `bytes */${size}`).send('Range Not Satisfiable')
    const { start, end } = parsedRange
    if (parsedRange.status === 206) response.status(206).header('Content-Range', `bytes ${start}-${end}/${size}`)
    response.header('Accept-Ranges', 'bytes')
      .header('Content-Length', String(end - start + 1))
      .header('Content-Type', record.format === 'pdf' ? 'application/pdf' : 'application/epub+zip')
      .header('Content-Disposition', `inline; filename="${record.filename.replace(/["\\\r\n]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(record.filename)}`)
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cross-Origin-Resource-Policy', 'same-origin')
    if (record.format === 'pdf') response.header('Content-Security-Policy', pdfPolicy)
    if (request.method() === 'HEAD') return response.send('')
    return response.stream(createReadStream(file, { start, end }))
  }

  async cover({ request, response }: HttpContext) {
    const cover = await nativeDocuments.cover(request.param('id'))
    if (!cover || !cover.bytes || !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'].includes(cover.type)) return response.notFound()
    response.header('Content-Type', cover.type).header('Content-Length', String(cover.bytes.length))
      .header('Cache-Control', 'private, no-store').header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('X-Content-Type-Options', 'nosniff').header('Cross-Origin-Resource-Policy', 'same-origin')
    return response.send(cover.bytes)
  }

  async pdfAsset({ params, response }: HttpContext) {
    const path = safeAssetPath(params['*'])
    if (!path) return response.notFound()
    return this.serveAsset(join(applicationRoot, 'resources/native/documents/pdfjs'), path, pdfPolicy, response)
  }

  async foliateAsset({ params, response }: HttpContext) {
    const path = safeAssetPath(params['*'])
    const allowed = new Set(['view.js', 'epub.js', 'epubcfi.js', 'progress.js', 'overlayer.js', 'text-walker.js', 'paginator.js', 'fixed-layout.js', 'vendor/zip.js', 'vendor/fflate.js'])
    if (!path || !allowed.has(path)) return response.notFound()
    return this.serveAsset(join(applicationRoot, 'resources/native/documents/foliate'), path, foliatePolicy, response)
  }

  private async serveAsset(root: string, requested: string, policy: string, response: HttpContext['response']) {
    const candidate = join(root, requested)
    try {
      const [safeRoot, safeFile] = await Promise.all([realpath(root), realpath(candidate)])
      if (!contained(safeRoot, safeFile) || !(await stat(safeFile)).isFile()) return response.notFound()
      const info = await stat(safeFile)
      return response.header('Content-Type', assetType(safeFile)).header('Content-Length', String(info.size))
        .header('Cache-Control', requested.endsWith('.html') ? 'private, no-store' : 'private, max-age=31536000, immutable')
        .header('Content-Security-Policy', policy).header('X-Content-Type-Options', 'nosniff')
        .header('Cross-Origin-Resource-Policy', 'same-origin').stream(createReadStream(safeFile))
    } catch { return response.notFound() }
  }
}
