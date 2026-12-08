import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { isDocker } from '#config/runtime'
import { nativeServiceMessage } from '#services/service_manager'

export default class NativeServiceMiddleware {
  async handle({ route, response }: HttpContext, next: NextFn) {
    const pattern = route?.pattern ?? ''
    if (!isDocker && (
      pattern.startsWith('/api/system/services/') ||
      pattern === '/api/system/update' || pattern.startsWith('/api/system/update/') ||
      pattern.startsWith('/api/ollama/') || pattern.startsWith('/api/rag/') ||
      pattern.startsWith('/api/benchmark/run')
    )) {
      return response.status(503).send({ success: false, message: nativeServiceMessage })
    }
    return next()
  }
}
