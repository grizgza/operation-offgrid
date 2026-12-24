import type { HttpContext } from '@adonisjs/core/http'
import { isLocalPeer } from '#services/access_network'
import { readAccessSettings } from '#services/local_credentials'
import { applicationUpdateBackend, UpdateApiError } from '#services/application_update_backend_service'

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new UpdateApiError(400, 'A JSON object is required.')
  return value as Record<string, unknown>
}
function text(value: unknown, label: string, max = 160): string {
  if (typeof value !== 'string' || !value || value.length > max) throw new UpdateApiError(400, `Invalid ${label}.`)
  return value
}
function sendError(response: HttpContext['response'], error: unknown) {
  const status = error instanceof UpdateApiError ? error.status : 500
  const message = error instanceof UpdateApiError ? error.message : 'The update operation could not be completed.'
  return response.status(status).send({ error: message })
}

export default class ApplicationUpdatesController {
  async status({ response }: HttpContext) {
    try { return await applicationUpdateBackend.status() } catch (error) { return sendError(response, error) }
  }

  async transaction({ params, response }: HttpContext) {
    try {
      const runtime = await applicationUpdateBackend.runtime()
      return await applicationUpdateBackend.transaction(runtime.id, text(params.id, 'transaction ID', 36))
    } catch (error) { return sendError(response, error) }
  }

  async recovery({ params, response }: HttpContext) {
    try { return await applicationUpdateBackend.recovery(text(params.id, 'transaction ID', 36)) }
    catch (error) { return sendError(response, error) }
  }

  async challenge({ request, response }: HttpContext) {
    try {
      const body = object(request.body())
      const operation = text(body.operation, 'operation', 32)
      const scope = {
        operation,
        ...(body.transactionId ? { transactionId: text(body.transactionId, 'transaction ID', 36) } : {}),
        ...(body.packageId ? { packageId: text(body.packageId, 'package ID', 36) } : {}),
        ...(body.digest ? { digest: text(body.digest, 'package digest', 64) } : {}),
      }
      return await applicationUpdateBackend.createChallenge(request, scope)
    } catch (error) { return sendError(response, error) }
  }

  async grant(ctx: HttpContext) {
    try {
      const body = object(ctx.request.body())
      return await applicationUpdateBackend.issueGrant(ctx, {
        challengeId: text(body.challengeId, 'challenge ID', 32),
        confirmation: text(body.confirmation, 'confirmation', 96),
        ...(typeof body.password === 'string' ? { password: body.password } : {}),
        ...(typeof body.ownerCode === 'string' ? { ownerCode: body.ownerCode } : {}),
      })
    } catch (error) { return sendError(ctx.response, error) }
  }

  async upload({ request, response }: HttpContext) {
    try {
      if (!/^application\/octet-stream(?:\s*;|$)/i.test(request.header('content-type') ?? '')) throw new UpdateApiError(415, 'Send the selected archive as application/octet-stream.')
      const length = Number(request.header('content-length'))
      return await applicationUpdateBackend.uploadPackage(request, request.request, length, request.header('x-offgrid-update-grant'))
    } catch (error) { return sendError(response, error) }
  }

  async reviewProduction({ request, response }: HttpContext) {
    try {
      // With password protection disabled, do not allow a LAN peer to trigger
      // privileged host-side verification. Authenticated requests pass the
      // existing administrator, origin and CSRF middleware.
      if (!(await readAccessSettings()).authEnabled && !isLocalPeer(request.request.socket.remoteAddress)) {
        throw new UpdateApiError(403, 'Local administrator access is required.')
      }
      return await applicationUpdateBackend.reviewProductionPackage()
    } catch (error) { return sendError(response, error) }
  }

  async validate({ params, response }: HttpContext) {
    try { return await applicationUpdateBackend.validatePackage(text(params.id, 'package ID', 36)) }
    catch (error) { return sendError(response, error) }
  }

  async prepare({ request, response }: HttpContext) {
    try {
      const body = object(request.body())
      return await applicationUpdateBackend.prepare(
        text(body.runtimeId, 'runtime ID', 80), text(body.packageId, 'package ID', 36), text(body.digest, 'package digest', 64),
        request, request.header('x-offgrid-update-grant'),
      )
    } catch (error) { return sendError(response, error) }
  }

  async activate({ params, request, response }: HttpContext) {
    try { return await applicationUpdateBackend.activate(text(request.input('runtimeId'), 'runtime ID', 80), text(params.id, 'transaction ID', 36), request, request.header('x-offgrid-update-grant')) }
    catch (error) { return sendError(response, error) }
  }

  async cancel({ params, request, response }: HttpContext) {
    try { return await applicationUpdateBackend.cancel(text(request.input('runtimeId'), 'runtime ID', 80), text(params.id, 'transaction ID', 36), request, request.header('x-offgrid-update-grant')) }
    catch (error) { return sendError(response, error) }
  }
}
