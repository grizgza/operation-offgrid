import env from '#start/env'

export const redisConnection = {
  host: env.get('REDIS_HOST', '127.0.0.1'),
  port: env.get('REDIS_PORT', 6379),
  connectTimeout: 3000,
  retryStrategy: (attempt: number) => attempt <= 5 ? Math.min(attempt * 200, 1000) : null,
}

export default {
  connection: { ...redisConnection, maxRetriesPerRequest: null },
}
