import { QueueService } from '#services/queue_service'

export default class QueueProvider {
  async shutdown() {
    await QueueService.close()
  }
}
