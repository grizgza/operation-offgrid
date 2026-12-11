import { SystemService } from '#services/system_service'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { customServiceCards } from '#services/custom_service_cards'
import { dashboardCardOrder, visibleDashboardCards } from '#services/dashboard_card_order_service'

@inject()
export default class HomeController {
    constructor(
        private systemService: SystemService,
    ) { }

    async index({ response }: HttpContext) {
        // Redirect / to /home
        return response.redirect().toPath('/home');
    }

    async home({ inertia }: HttpContext) {
        const services = await this.systemService.getServices({ installedOnly: true });
        const cards = await customServiceCards.list()
        const orderedKeys = await dashboardCardOrder.synchronize(visibleDashboardCards(services, cards))
        return inertia.render('home', {
            system: {
                services,
                customCards: cards.map((card) => customServiceCards.publicCard(card)),
                dashboardOrder: orderedKeys,
            },
        })
    }
}
