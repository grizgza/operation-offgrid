import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { isDocker } from '#config/runtime'
import { nativeServiceMessage } from '#services/service_manager'
import { SERVICE_NAMES } from '../../constants/service_names.js'

export default class NativeServiceMiddleware {
  async handle({ request, route, response }: HttpContext, next: NextFn) {
    const pattern = route?.pattern ?? ''
    const copypartyInstall = pattern === '/api/system/services/install' && request.input('service_name') === SERVICE_NAMES.FILE_SHARING
    if (!isDocker && (
      (pattern.startsWith('/api/system/services/') && pattern !== '/api/system/services/affect' && !copypartyInstall) ||
      pattern === '/api/system/update' || pattern.startsWith('/api/system/update/') ||
      (pattern.startsWith('/api/ollama/') && !['/api/ollama/chat', '/api/ollama/embeddings', '/api/ollama/models', '/api/ollama/installed-models', '/api/ollama/configure-remote', '/api/ollama/remote-status', '/api/ollama/runtime-status', '/api/ollama/native-models', '/api/ollama/native-models/import', '/api/ollama/native-models/verify'].includes(pattern) && !pattern.startsWith('/api/ollama/native-models/jobs/')) || pattern.startsWith('/api/rag/') ||
      pattern.startsWith('/api/benchmark/run')
    )) {
      return response.status(503).send({ success: false, message: nativeServiceMessage })
    }
    return next()
  }
}
