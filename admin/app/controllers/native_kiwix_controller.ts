import { kiwixLanAllowed, kiwixLanPort } from '#services/kiwix_lan'
import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import { isDocker } from '#config/runtime'
import {
  importKiwixArchive, kiwixContent, kiwixPort, kiwixStatus, removeKiwixArchive,
  runKiwix, supportsNativeKiwix,
} from '#services/native_kiwix'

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
