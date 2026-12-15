import { nativeKolibri } from '#services/native_kolibri_service'
import { SystemService } from '#services/system_service'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { customServiceCards } from '#services/custom_service_cards'
import { dashboardCardOrder, visibleDashboardCards } from '#services/dashboard_card_order_service'
import { nativeTranslation } from '#services/native_translation_service'
import { nativeNotes } from '#services/native_notes_service'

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
        const [orderedKeys, translation, notes, kolibri] = await Promise.all([
            dashboardCardOrder.synchronize(visibleDashboardCards(services, cards)),
            nativeTranslation.status(),
            nativeNotes.status(),
            nativeKolibri.status(),
        ])
        return inertia.render('home', {
            system: {
                services,
                customCards: cards.map((card) => customServiceCards.publicCard(card)),
                dashboardOrder: orderedKeys,
                translation: { installed: translation.engine.installed, available: translation.directions.some((direction) => direction.installed) },
                kolibri: { installed: kolibri.installed, running: kolibri.running, healthy: kolibri.healthy },
                notes: { available: notes.available, writable: notes.writable },
            },
        })
    }
}
