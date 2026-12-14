import type { HttpContext } from '@adonisjs/core/http'
import { nativeFileManager, FileManagerError } from '#services/native_file_manager_service'
import { storageLocations } from '#services/storage_locations'

const managerPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')
function asMessage(cause: unknown) {
  return cause instanceof FileManagerError
    ? cause.message
    : 'The file operation could not be completed. Retry, or check storage access in Settings → Storage.'
}

export default class NativeFileManagerController {
  async page({ inertia, response }: HttpContext) {
    response
      .header('Content-Security-Policy', managerPolicy)
      .header('Cache-Control', 'private, no-store, max-age=0')
      .header('Referrer-Policy', 'no-referrer')
      .header('X-Content-Type-Options', 'nosniff')
    const [roots, snapshot] = await Promise.all([nativeFileManager.roots(), storageLocations.snapshot()])
    return inertia.render('file-manager', {
      roots,
      volumes: snapshot.volumes,
      locations: snapshot.locations.map(({ path: _path, ...location }) => location),
    })
  }

  async roots() {
    return { roots: await nativeFileManager.roots() }
  }

  async list({ request, response }: HttpContext) {
    try {
      return await nativeFileManager.list({
        rootId: request.input('rootId'),
        path: request.input('path', ''),
        search: request.input('search', ''),
        sort: request.input('sort', 'name'),
        direction: request.input('direction', 'asc'),
        page: request.input('page', 1),
      })
    } catch (cause) {
      return this.fail(response, cause)
    }
  }

  async createFolder({ request, response }: HttpContext) {
    try {
      const body = request.body()
      return await nativeFileManager.createFolder(body.rootId, body.path, body.name)
    } catch (cause) {
      return this.fail(response, cause)
    }
  }

  async rename({ request, response }: HttpContext) {
    try {
      const body = request.body()
      return await nativeFileManager.rename(body.rootId, body.path, body.name)
    } catch (cause) {
      return this.fail(response, cause)
    }
  }

  async remove({ request, response }: HttpContext) {
    try {
      const body = request.body()
      return await nativeFileManager.remove(body.rootId, body.path, body.confirmed)
    } catch (cause) {
      return this.fail(response, cause)
    }
  }

  async transfer({ request, response }: HttpContext) {
    try {
      return await nativeFileManager.transfer(
        request.body() as {
          rootId: unknown
          sourcePath: unknown
          destinationRootId: unknown
          destinationPath: unknown
          mode: unknown
        }
      )
    } catch (cause) {
      return this.fail(response, cause)
    }
  }

  async upload({ request, response }: HttpContext) {
    const raw = request.request
    try {
      await nativeFileManager.upload(
        request.input('rootId'),
        request.input('path', ''),
        request.input('name'),
        raw,
        raw.headers['content-length'] ? Number(raw.headers['content-length']) : undefined
      )
      return response.created({ success: true })
    } catch (cause) {
      return this.fail(response, cause)
    }
  }

  async download({ request, response }: HttpContext) {
    try {
      const file = await nativeFileManager.download(request.input('rootId'), request.input('path'))
      const encoded = encodeURIComponent(file.name).replace(
        /[!'()*]/g,
        (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`
      )
      response
        .header('Content-Type', 'application/octet-stream')
        .header('Content-Length', String(file.size))
        .header(
          'Content-Disposition',
          `attachment; filename="download"; filename*=UTF-8''${encoded}`
        )
        .header('Cache-Control', 'private, no-store, max-age=0')
        .header('X-Content-Type-Options', 'nosniff')
        .header('X-Download-Options', 'noopen')
      return response.stream(file.stream)
    } catch (cause) {
      if (!response.response.headersSent) return this.fail(response, cause)
      response.response.destroy()
    }
  }

  private fail(response: HttpContext['response'], cause: unknown) {
    if (!(cause instanceof FileManagerError)) console.error('Native File Manager operation failed', cause)
    const status = cause instanceof FileManagerError ? cause.status : 500
    return response.status(status).send({ error: asMessage(cause) })
  }
}
