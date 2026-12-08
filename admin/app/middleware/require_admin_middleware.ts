import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export default class RequireAdminMiddleware {
  async handle({ request, response, session, route }: HttpContext, next: NextFn) {
    const path = request.url()
    if (route?.pattern === '/login' || (route?.pattern === '/api/health' && request.method() === 'GET')) return next()
    response.header('Cache-Control', 'no-store')
    if (session.get('administrator') === true) return next()
    if (path.startsWith('/api/') || path.startsWith('/__transmit/')) {
      return response.unauthorized({ error: 'Administrator authentication required' })
    }
    return response.redirect('/login')
  }
}
