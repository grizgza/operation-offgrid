import { Queue } from 'bullmq'
import { Redis } from 'ioredis'
import logger from '@adonisjs/core/services/logger'
import { redisConnection } from '#config/queue'

export class QueueService {
  private static connection?: Redis
  private static queues = new Map<string, Queue>()

  private static redis() {
    if (!this.connection || this.connection.status === 'end') {
      const connection = new Redis({
        ...redisConnection,
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        commandTimeout: 3000,
      })
      connection.on('error', (error) => {
        logger.error({ err: error }, `Redis unavailable at ${redisConnection.host}:${redisConnection.port}. Check the configured Redis listener.`)
      })
      this.connection = connection
    }
    return this.connection
  }

  static async ping() {
    return this.redis().ping()
  }

  getQueue(name: string): Queue {
    const existing = QueueService.queues.get(name)
    if (existing) return existing

    const queue = new Queue(name, { connection: QueueService.redis() })
    queue.on('error', (error) => logger.error({ err: error }, `Redis queue ${name} failed`))
    QueueService.queues.set(name, queue)
    return queue
  }

  static async close() {
    const queues = [...this.queues.values()]
    this.queues.clear()
    const connection = this.connection
    this.connection = undefined
    try {
      await Promise.all(queues.map((queue) => queue.close()))
    } finally {
      connection?.disconnect()
    }
  }
}
