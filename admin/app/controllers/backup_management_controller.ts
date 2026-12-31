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

// Authorization depends on the backup workspace module. A broken installation
// must fail closed without exposing exception details or admitting an operation.
async function accessFailure(ctx: HttpContext, page = false) {
  try {
    if (await permitted(ctx)) return null
    return page ? ctx.response.forbidden('Administrator authentication is required for remote backup access.') : ctx.response.forbidden()
  } catch {
    return ctx.response.status(503).send({ error: 'Backup workspace unavailable. Ask the administrator to check the installation.' })
  }
}

function failure({ response }: HttpContext) {
  return response.status(400).send({ error: 'Backup operation could not be completed. Check the destination, runtime configuration and operation status.' })
}

export default class BackupManagementController {
  async page(ctx: HttpContext) {
    const denied = await accessFailure(ctx, true)
    if (denied) return denied
    return ctx.inertia.render('settings/backup-recovery', await backupManagement.destinationStorageOptions())
  }

  async status(ctx: HttpContext) {
    const denied = await accessFailure(ctx)
    if (denied) return denied
    try { return await backupManagement.overview() } catch {
      return ctx.response.status(503).send({ error: 'Backup workspace unavailable. Ask the administrator to check the installation.' })
    }
  }

  async configureDestination(ctx: HttpContext) {
    const denied = await accessFailure(ctx)
    if (denied) return denied
    const body = ctx.request.only(['locationId', 'relativePath', 'area', 'confirmed'])
    if (body.confirmed !== true || typeof body.locationId !== 'string' ||
      typeof body.relativePath !== 'string' || !['volume', 'managed'].includes(body.area)) {
      return ctx.response.badRequest({ error: 'Choose and confirm a supported backup folder.' })
    }
    try {
      return await backupManagement.configureDestination({
        locationId: body.locationId, relativePath: body.relativePath, area: body.area,
      })
    } catch {
      return ctx.response.badRequest({ error: 'Folder could not be authorized. Choose a writable folder outside OFFGRID and Termux private storage. Check Termux file access for shared storage.' })
    }
  }

  async start(ctx: HttpContext) {
    const denied = await accessFailure(ctx)
    if (denied) return denied
    const body = ctx.request.only(['action', 'destinationId', 'name', 'passphrase', 'acknowledgePartial'])
    if (!['create', 'verify', 'plan'].includes(body.action) || typeof body.destinationId !== 'string' ||
      body.destinationId.length > 64 || (body.name !== undefined && (typeof body.name !== 'string' || body.name.length > 100)) ||
      typeof body.passphrase !== 'string') return ctx.response.badRequest({ error: 'Invalid backup request.' })
    try {
      return await backupManagement.start(body as Parameters<typeof backupManagement.start>[0])
    } catch { return failure(ctx) }
  }

  async cancel(ctx: HttpContext) {
    const denied = await accessFailure(ctx)
    if (denied) return denied
    try { return await backupManagement.cancel(ctx.params.id) } catch { return failure(ctx) }
  }

  async import(ctx: HttpContext) {
    const denied = await accessFailure(ctx)
    if (denied) return denied
    if (ctx.request.header('content-type')?.split(';')[0].trim() !== 'application/octet-stream') return ctx.response.badRequest({ error: 'An encrypted archive is required.' })
    try { return await backupManagement.import(ctx.request.request) } catch { return failure(ctx) }
  }

  async export(ctx: HttpContext) {
    const denied = await accessFailure(ctx)
    if (denied) return denied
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
