import type { HttpContext } from '@adonisjs/core/http'
import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { basename } from 'node:path'
import { NativeTranslationError, nativeTranslation } from '#services/native_translation_service'
import { storageLocations } from '#services/storage_locations'

const translatorPolicy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')

function errorResponse(response: HttpContext['response'], cause: unknown) {
  return response.badRequest({ error: cause instanceof Error ? cause.message : 'The translation operation could not be completed.' })
}

export default class NativeTranslationController {
  async page({ inertia }: HttpContext) {
    return inertia.render('settings/translation', await nativeTranslation.status())
  }

  async translator({ inertia, response }: HttpContext) {
    response.header('Content-Security-Policy', translatorPolicy)
      .header('Cache-Control', 'no-store')
      .header('X-Content-Type-Options', 'nosniff')
    const status = await nativeTranslation.status()
    return inertia.render('offline-translator', {
      engineInstalled: status.engine.installed,
      engineVersion: status.engine.version,
      directions: status.directions.map(({ id, from, to, label, version, installed, recorded, pack }) => ({ id, from, to, label, version, installed, recorded, locationLabel: pack?.locationLabel ?? null })),
    })
  }

  async status() {
    return nativeTranslation.status()
  }

  async engineAction({ request, response }: HttpContext) {
    try {
      const action = request.input('action')
      if (!['install', 'update', 'remove'].includes(action)) throw new NativeTranslationError('Choose install, update or remove.')
      return await nativeTranslation.installEngine(String(request.input('locationId') ?? ''), action, request.input('confirmed') === true)
    } catch (cause) { return errorResponse(response, cause) }
  }

  async downloadPack({ request, response }: HttpContext) {
    try {
      const { direction } = request.params()
      return await nativeTranslation.downloadPack(direction, String(request.input('locationId') ?? ''), request.input('replace') === true)
    } catch (cause) { return errorResponse(response, cause) }
  }

  async operation({ request, response }: HttpContext) {
    const operation = nativeTranslation.operation(request.param('id'))
    return operation ?? response.notFound({ error: 'Translation operation not found.' })
  }

  async cancel({ request, response }: HttpContext) {
    try { return await nativeTranslation.cancelOperation(request.param('id')) }
    catch (cause) { return errorResponse(response, cause) }
  }

  async removePack({ request, response }: HttpContext) {
    try { return await nativeTranslation.removePack(request.param('direction'), request.input('confirmed') === true) }
    catch (cause) { return errorResponse(response, cause) }
  }

  async importPack({ request, response }: HttpContext) {
    const locationId = String(request.input('locationId') ?? '')
    const uploaded = request.file('package', { size: '50mb', extnames: ['zip'] })
    if (!uploaded || uploaded.hasErrors) return response.badRequest({ error: uploaded?.errors?.map((item) => item.message).join(' ') || 'Choose a compatible translation ZIP package.' })
    const tempPath = uploaded.tmpPath
    if (!tempPath) return response.badRequest({ error: 'The uploaded package could not be staged safely.' })
    try { return await nativeTranslation.importPack(locationId, tempPath) }
    catch (cause) { return errorResponse(response, cause) }
  }

  async registry() {
    return nativeTranslation.registry()
  }

  async asset({ request, response }: HttpContext) {
    const version = request.param('version')
    const relativePath = Array.isArray(request.params()['*']) ? (request.params()['*'] as string[]).join('/') : ''
    if (version !== (await nativeTranslation.status()).engine.version) return response.notFound()
    const file = await nativeTranslation.asset('engine', relativePath).catch(() => null)
    if (!file) return response.notFound()
    return response.header('Content-Type', file.type).header('Content-Length', String(file.size)).header('Cache-Control', 'private, max-age=31536000, immutable')
      .header('X-Content-Type-Options', 'nosniff').header('Cross-Origin-Resource-Policy', 'same-origin').stream(createReadStream(file.path))
  }

  async packAsset({ request, response }: HttpContext) {
    const file = await nativeTranslation.asset('pack', request.param('type'), request.param('direction')).catch(() => null)
    if (!file) return response.notFound()
    return response.header('Content-Type', file.type).header('Content-Length', String(file.size)).header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff').header('Cross-Origin-Resource-Policy', 'same-origin').stream(createReadStream(file.path))
  }

  async exportPack({ request, response }: HttpContext) {
    try {
      const file = await nativeTranslation.exportPack(request.param('direction'))
      return response.header('Content-Type', 'application/zip').header('Content-Disposition', `attachment; filename="${basename(file.filename)}"`).stream(Readable.from(file.stream as unknown as AsyncIterable<Uint8Array>))
    } catch (cause) { return errorResponse(response, cause) }
  }

  async storage() {
    const snapshot = await storageLocations.snapshot()
    snapshot.authorizedRoots = []
    return snapshot
  }
}
