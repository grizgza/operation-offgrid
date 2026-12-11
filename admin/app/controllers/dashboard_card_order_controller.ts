import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { customServiceCards } from '#services/custom_service_cards'
import { dashboardCardOrder, visibleDashboardCards } from '#services/dashboard_card_order_service'
import { SystemService } from '#services/system_service'

@inject()
export default class DashboardCardOrderController {
  constructor(private systemService: SystemService) {}

  private async visibleCards() {
    const [services, customCards] = await Promise.all([
      this.systemService.getServices({ installedOnly: true }),
      customServiceCards.list(),
    ])
    return visibleDashboardCards(services, customCards)
  }

  async index() {
    const cards = await this.visibleCards()
    return { keys: await dashboardCardOrder.synchronize(cards) }
  }

  async reorder({ request, response }: HttpContext) {
    const { keys } = request.only(['keys'])
    if (!Array.isArray(keys) || keys.some((key) => typeof key !== 'string')) {
      return response.badRequest({ error: 'Provide the ordered list of dashboard card keys.' })
    }
    const cards = await this.visibleCards()
    await dashboardCardOrder.synchronize(cards)
    try {
      return { keys: await dashboardCardOrder.reorder(cards.map((card) => card.key), keys) }
    } catch (error) {
      return response.badRequest({ error: error instanceof Error ? error.message : 'The dashboard order could not be saved.' })
    }
  }

  async reset({ response }: HttpContext) {
    const cards = await this.visibleCards()
    try {
      return { keys: await dashboardCardOrder.reset(cards) }
    } catch {
      return response.badRequest({ error: 'The default dashboard order could not be restored.' })
    }
  }
}
