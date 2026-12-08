import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import StaticMiddleware from '@adonisjs/static/static_middleware'
import type { AssetsConfig } from '@adonisjs/static/types'
import { constants } from 'node:fs'
import { open, realpath, stat } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { isValidVectorPmtiles } from '../utils/pmtiles.js'

function byteRange(value: string, size: number): { start: number; end: number } | null {
  const parsed = /^bytes=(\d*)-(\d*)$/.exec(value)
  if (!parsed || (!parsed[1] && !parsed[2])) return null

  const start = parsed[1] ? Number(parsed[1]) : Math.max(0, size - Number(parsed[2]))
  const end = parsed[1] && parsed[2] ? Math.min(size - 1, Number(parsed[2])) : size - 1
  return Number.isSafeInteger(start) && start <= end ? { start, end } : null
}

export default class MapsStaticMiddleware {
  private staticMiddleware: StaticMiddleware

  constructor(private path: string, config: AssetsConfig) {
    const options = {
      ...config,
      index: false,
      redirect: false,
      cacheControl: false,
    }
    this.staticMiddleware = new StaticMiddleware(path, options)
  }

  async handle(ctx: HttpContext, next: NextFn) {
    let pathname: string
    try {
      pathname = decodeURIComponent(ctx.request.url())
    } catch {
      return next()
    }

    const parts = pathname.split('/').slice(1)
    if (parts.some((part) => !part || part.startsWith('.') || /[\\\x00-\x1f]/.test(part))) return next()
    const archive = parts[0] === 'pmtiles' && parts.length === 2 && pathname.endsWith('.pmtiles')
    const asset = parts[0] === 'basemaps-assets' && /\.(pbf|json|png|webp)$/.test(pathname)
    if (!archive && !asset) return next()
    const file = resolve(this.path, ...parts)
    try {
      const root = await realpath(this.path)
      if (await realpath(file) !== root + sep + parts.join(sep)) return next()
      if (!(await stat(file)).isFile()) return next()
      if (archive && !(await isValidVectorPmtiles(file))) return next()
    } catch {
      return next()
    }

    ctx.response.header('Cache-Control', 'private, no-store, no-transform')
    ctx.response.header('X-Content-Type-Options', 'nosniff')
    if (archive) return this.serveArchive(ctx, file)
    return this.staticMiddleware.handle(ctx, next)
  }

  private async serveArchive({ request, response }: HttpContext, path: string) {
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW)
    let streaming = false
    try {
      const info = await file.stat()
      const size = info.size
      const etag = `"${info.ino}-${size}-${info.mtimeMs}"`
      response.header('Accept-Ranges', 'bytes')
      response.header('ETag', etag)

      response.header('Content-Type', 'application/vnd.pmtiles')
      if (request.method() === 'HEAD') {
        response.header('Content-Length', size)
        return response
      }

      const ifRange = request.header('If-Range')
      const rangeHeader = ifRange && ifRange !== etag ? undefined : request.header('Range')
      const range = rangeHeader ? byteRange(rangeHeader, size) : { start: 0, end: size - 1 }
      if (!range) {
        response.header('Content-Range', `bytes */${size}`)
        return response.status(416).send('')
      }
      if (rangeHeader) {
        response.status(206)
        response.header('Content-Range', `bytes ${range.start}-${range.end}/${size}`)
      }

      response.header('Content-Length', range.end - range.start + 1)
      response.stream(file.createReadStream(range))
      streaming = true
    } finally {
      if (!streaming) await file.close()
    }
  }
}
