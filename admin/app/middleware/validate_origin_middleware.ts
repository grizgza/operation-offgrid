import env from '#start/env'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

import { boundToLan, configuredLan, isLocalPeer, isLoopbackHost, validLanHost } from '#services/access_network'
import { readAccessSettings } from '#services/local_credentials'
const readMethods = new Set(['GET', 'HEAD', 'OPTIONS'])
const transmitWrites = new Set(['/__transmit/subscribe', '/__transmit/unsubscribe'])

export default class ValidateOriginMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    // A different port is a different origin even when cookies share a host.
    // Never let browser requests from an embedded service read OFFGRID APIs.
    const fetchSite = request.header('sec-fetch-site')
    if (request.url().startsWith('/api/') && fetchSite && !['same-origin', 'none'].includes(fetchSite)) {
      return response.forbidden('Cross-origin API request rejected')
    }
    const cookies = (request.header('cookie') ?? '').split(';').map((part) => part.trim().split('=', 1)[0])
    if (cookies.filter((name) => name === 'nomad-session').length > 1) {
      return response.forbidden('Ambiguous session cookie')
    }
    const authority = request.header('host')
    if (!authority) return response.badRequest('Host header required')
    if (!/^(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::[0-9]{1,5})?$/i.test(authority)) {
      return response.badRequest('Invalid host')
    }
    let endpoint: URL
    try {
      endpoint = new URL(`${request.protocol()}://${authority}`)
    } catch {
      return response.badRequest('Invalid host')
    }
    const localBinding = !boundToLan()
    const publicUrl = env.get('URL')
    const external = publicUrl && /^https:\/\//i.test(publicUrl) ? URL.parse(publicUrl) : null
    const trustedEndpoint = external && external.hostname === endpoint.hostname && external.host === endpoint.host
    if (!(isLoopbackHost(endpoint.hostname) || trustedEndpoint ||
      (!localBinding && validLanHost(endpoint.hostname)))) {
      return response.forbidden('Invalid host')
    }

    const expectedOrigin = trustedEndpoint ? external.origin : endpoint.origin
    if (request.url().startsWith('/api/')) {
      response.header('Cross-Origin-Resource-Policy', 'same-origin')
      const origin = request.header('origin')
      const referer = request.header('referer')
      if (origin && origin !== expectedOrigin) return response.forbidden('Cross-origin API request rejected')
      if (!fetchSite && referer) {
        try {
          if (new URL(referer).origin !== expectedOrigin) return response.forbidden('Cross-origin API request rejected')
        } catch { return response.forbidden('Invalid request referrer') }
      }
    }

    if (!localBinding && !isLocalPeer(request.request.socket.remoteAddress)) {
      const settings = await readAccessSettings()
      if (!configuredLan(settings.lanEnabled) || (!settings.authEnabled && !settings.unauthenticatedLanConfirmed)) {
        return response.forbidden('LAN access is disabled')
      }
    }

    if (!readMethods.has(request.method())) {
      const origin = request.header('origin')
      if ((fetchSite && fetchSite !== 'same-origin') || (origin && origin !== expectedOrigin) || (!origin && transmitWrites.has(request.url()))) {
        return response.forbidden('Cross-origin request rejected')
      }
    }
    return next()
  }
}
