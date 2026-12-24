import type { HttpContext } from '@adonisjs/core/http'
import { backupManagement } from '#services/backup_management_service'
import { readAccessSettings } from '#services/local_credentials'
import { isLocalPeer } from '#services/access_network'

async function permitted(ctx: HttpContext) {
  // The global administrator middleware validates sessions when authentication is enabled.
  // Passwordless LAN access must not grant access to encrypted private backups.
  const settings = await readAccessSettings()
  return backupManagement.canAccess({
    authEnabled: settings.authEnabled, expectedRevision: settings.revision,
    sessionRevision: ctx.session.get('administrator'),
    localPeer: isLocalPeer(ctx.request.request.socket.remoteAddress),
  })
}

function failure({ response }: HttpContext) {
  return response.status(400).send({ error: 'Backup operation could not be completed. Check the destination, runtime configuration and operation status.' })
}

export default class BackupManagementController {
  async page(ctx: HttpContext) {
    if (!await permitted(ctx)) return ctx.response.forbidden('Administrator authentication is required for remote backup access.')
    return ctx.inertia.render('settings/backup-recovery')
  }

  async status(ctx: HttpContext) {
    if (!await permitted(ctx)) return ctx.response.forbidden()
    try { return await backupManagement.overview() } catch { return failure(ctx) }
  }

  async start(ctx: HttpContext) {
    if (!await permitted(ctx)) return ctx.response.forbidden()
    const body = ctx.request.only(['action', 'destinationId', 'name', 'passphrase', 'acknowledgePartial'])
    if (!['create', 'verify', 'plan'].includes(body.action) || typeof body.destinationId !== 'string' ||
      body.destinationId.length > 64 || (body.name !== undefined && (typeof body.name !== 'string' || body.name.length > 100)) ||
      typeof body.passphrase !== 'string') return ctx.response.badRequest({ error: 'Invalid backup request.' })
    try {
      return await backupManagement.start(body as Parameters<typeof backupManagement.start>[0])
    } catch { return failure(ctx) }
  }

  async cancel(ctx: HttpContext) {
    if (!await permitted(ctx)) return ctx.response.forbidden()
    try { return await backupManagement.cancel(ctx.params.id) } catch { return failure(ctx) }
  }

  async import(ctx: HttpContext) {
    if (!await permitted(ctx)) return ctx.response.forbidden()
    if (ctx.request.header('content-type')?.split(';')[0].trim() !== 'application/octet-stream') return ctx.response.badRequest({ error: 'An encrypted archive is required.' })
    try { return await backupManagement.import(ctx.request.request) } catch { return failure(ctx) }
  }

  async export(ctx: HttpContext) {
    if (!await permitted(ctx)) return ctx.response.forbidden()
    try {
      const name = String(ctx.params.name)
      const handle = await backupManagement.openVerifiedArchive(String(ctx.params.destination), name)
      ctx.response.header('Content-Type', 'application/octet-stream')
      ctx.response.header('Content-Disposition', 'attachment; filename="' + name + '"')
      ctx.response.header('Cache-Control', 'no-store')
      return ctx.response.stream(handle.createReadStream())
    } catch { return failure(ctx) }
  }
}
