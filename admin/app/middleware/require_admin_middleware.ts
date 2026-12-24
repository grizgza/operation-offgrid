import { adminSessions } from '#services/admin_sessions'
import { trackAccessStream } from '#services/access_streams'
import { readAccessSettings } from '#services/local_credentials'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export default class RequireAdminMiddleware {
  async handle({ request, response, session, route }: HttpContext, next: NextFn) {
    const path = request.url()
    if (route?.pattern === '/login' || (route?.pattern === '/api/health' && request.method() === 'GET')) return next()
    response.header('Cache-Control', 'no-store')
    const settings = await readAccessSettings()
    if (!settings.authEnabled || (session.get('administrator') === settings.revision && adminSessions().valid(session.get('adminSession'), settings.revision))) {
      if (route?.pattern === '/__transmit/events') {
        const token = session.get('adminSession')
        trackAccessStream(response.response, settings.authEnabled ? () => adminSessions().deadline(token, settings.revision) : undefined)
      }
      return next()
    }
    if (path.startsWith('/api/') || path.startsWith('/__transmit/')) {
      return response.unauthorized({ error: 'Administrator authentication required' })
    }
    return response.redirect('/login')
  }
}
