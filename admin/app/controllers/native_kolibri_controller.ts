import type { HttpContext } from '@adonisjs/core/http'
import { nativeKolibri } from '#services/native_kolibri_service'

export default class NativeKolibriController {
  async authorize({ response }: HttpContext) {
    // The normal administrator middleware validates the current OFFGRID session.
    return response.status(204).send('')
  }

  async page({ inertia }: HttpContext) {
    return inertia.render('education', { kolibri: await nativeKolibri.status() })
  }

  async settings({ inertia }: HttpContext) {
    return inertia.render('settings/education', { kolibri: await nativeKolibri.status() })
  }

  async status() { return nativeKolibri.status() }

  async action({ request, response }: HttpContext) {
    try {
      switch (request.input('action')) {
        case 'install': case 'update': return await nativeKolibri.install(request.input('confirmed') === true)
        case 'remove': return await nativeKolibri.remove(request.input('confirmed') === true)
        case 'start': return await nativeKolibri.start()
        case 'stop': return await nativeKolibri.stop()
        case 'restart': return await nativeKolibri.restart()
        case 'cancel': nativeKolibri.cancel(); return await nativeKolibri.status()
        case 'location': {
          const location = request.input('locationId')
          if (location !== null && typeof location !== 'string') throw new Error('Invalid storage location.')
          return await nativeKolibri.setLocation(location, request.input('confirmed') === true)
        }
        default: throw new Error('Unknown Kolibri action.')
      }
    } catch (error) {
      return response.badRequest({ error: error instanceof Error ? error.message : 'Kolibri action failed.' })
    }
  }
}
