import env from '#start/env'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

import { boundToLan, configuredLan, isLocalPeer, isLoopbackHost, validLanHost } from '#services/access_network'
import { readAccessSettings } from '#services/local_credentials'
const readMethods = new Set(['GET', 'HEAD', 'OPTIONS'])
const transmitWrites = new Set(['/__transmit/subscribe', '/__transmit/unsubscribe'])

export default class ValidateOriginMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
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

    if (!localBinding && !isLocalPeer(request.request.socket.remoteAddress)) {
      const settings = await readAccessSettings()
      if (!configuredLan(settings.lanEnabled) || (!settings.authEnabled && !settings.unauthenticatedLanConfirmed)) {
        return response.forbidden('LAN access is disabled')
      }
    }

    if (!readMethods.has(request.method())) {
      const origin = request.header('origin')
      if ((origin && origin !== (trustedEndpoint ? external.origin : endpoint.origin)) || (!origin && transmitWrites.has(request.url()))) {
        return response.forbidden('Cross-origin request rejected')
      }
    }
    return next()
  }
}
