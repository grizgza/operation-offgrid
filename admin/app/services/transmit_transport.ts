import { Redis } from 'ioredis'
import { redisConnection } from '#config/queue'
import logger from '@adonisjs/core/services/logger'

type Message = string | number | boolean | null | Message[] | { [key: string]: Message }

export class TransmitTransport {
  private id = ''
  private publisher = this.client()
  private subscriber = this.client()

  private client() {
    const client = new Redis({
      ...redisConnection,
      maxRetriesPerRequest: 1,
      commandTimeout: 3000,
    })
    client.on('error', (error) => logger.warn({ err: error }, 'Redis event delivery unavailable'))
    return client
  }

  setId(id: string) {
    this.id = id
    return this
  }

  onReconnect(callback: () => void) {
    this.subscriber.on('ready', callback)
  }

  async publish(channel: string, payload: Message) {
    await this.publisher.publish(channel, JSON.stringify({ busId: this.id, payload }))
  }

  async subscribe<T extends Message>(channel: string, handler: (event: T) => void | Promise<void>) {
    this.subscriber.on('message', async (name, message) => {
      if (name !== channel) return
      try {
        const { busId, payload } = JSON.parse(message) as { busId: string; payload: T }
        if (busId !== this.id) await handler(payload)
      } catch (error) {
        logger.warn({ err: error }, 'Failed to process a Redis event')
      }
    })

    const subscribe = () => {
      this.subscriber.subscribe(channel).catch((error) => {
        logger.warn({ err: error }, 'Failed to subscribe to Redis events')
      })
    }
    if (this.subscriber.status === 'ready') subscribe()
    this.subscriber.on('ready', subscribe)
  }

  async unsubscribe(channel: string) {
    await this.subscriber.unsubscribe(channel)
  }

  async disconnect() {
    this.publisher.disconnect()
    this.subscriber.disconnect()
  }
}
