import db from '@adonisjs/lucid/services/db'
import DashboardCardOrder from '#models/dashboard_card_order'
import { STATIC_DASHBOARD_CARDS } from '../../inertia/lib/dashboard_card_registry.js'

type ServiceRecord = { service_name: string; display_order: number | null; ui_location: string | null }
type CustomRecord = { id: number; display_order: number }
type VisibleCard = { key: string; displayOrder: number }

export function visibleDashboardCards(services: ServiceRecord[], customCards: CustomRecord[]): VisibleCard[] {
  return [
    ...services.filter((service) => service.ui_location).map((service) => ({
      key: `service:${service.service_name}`,
      displayOrder: service.display_order ?? 100,
    })),
    ...STATIC_DASHBOARD_CARDS.map((card) => ({ key: card.key, displayOrder: card.displayOrder })),
    ...customCards.map((card) => ({ key: `custom:${card.id}`, displayOrder: 60 + card.display_order })),
  ]
}

export function isValidDashboardKey(key: string) {
  return /^service:[a-zA-Z0-9._-]{1,96}$/.test(key) ||
    /^custom:[1-9][0-9]{0,9}$/.test(key) ||
    STATIC_DASHBOARD_CARDS.some((card) => card.key === key)
}

export function mergeDashboardCardOrder(storedKeys: string[], visibleKeys: string[], requestedKeys: string[]) {
  if (requestedKeys.length !== visibleKeys.length || new Set(requestedKeys).size !== requestedKeys.length ||
    requestedKeys.some((key) => !visibleKeys.includes(key) || !isValidDashboardKey(key))) {
    throw new Error('Reload this page and reorder every available dashboard card together.')
  }
  const visible = new Set(visibleKeys)
  let index = 0
  const merged = storedKeys.map((key) => visible.has(key) ? requestedKeys[index++] : key)
  for (const key of requestedKeys) if (!merged.includes(key)) merged.push(key)
  return merged
}

export class DashboardCardOrderService {
  async synchronize(cards: VisibleCard[]) {
    await db.transaction(async (trx) => {
      const query = DashboardCardOrder.query({ client: trx })
      const existing = await query.orderBy('display_order', 'asc')
      const keys = new Set(existing.map((row) => row.card_key))
      let nextOrder = existing.reduce((max, row) => Math.max(max, row.display_order), -1) + 1
      const defaults = [...cards].sort((a, b) => a.displayOrder - b.displayOrder)

      if (existing.length === 0) {
        for (const [index, card] of defaults.entries()) {
          await DashboardCardOrder.create({ card_key: card.key, display_order: index }, { client: trx })
        }
      } else {
        for (const card of defaults) {
          if (keys.has(card.key)) continue
          await DashboardCardOrder.create({ card_key: card.key, display_order: nextOrder++ }, { client: trx })
        }
      }
    })
    return this.orderedVisibleKeys(cards.map((card) => card.key))
  }

  async orderedVisibleKeys(visibleKeys: string[]) {
    const rows = await DashboardCardOrder.query().orderBy('display_order', 'asc')
    const positions = new Map(rows.map((row) => [row.card_key, row.display_order]))
    return [...visibleKeys].sort((a, b) =>
      (positions.get(a) ?? Number.MAX_SAFE_INTEGER) - (positions.get(b) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b))
  }

  async reorder(visibleKeys: string[], requestedKeys: string[]) {
    const visible = new Set(visibleKeys)
    await db.transaction(async (trx) => {
      const rows = await DashboardCardOrder.query({ client: trx }).orderBy('display_order', 'asc')
      const merged = mergeDashboardCardOrder(rows.map((row) => row.card_key), [...visible], requestedKeys)
      for (const [display_order, card_key] of merged.entries()) {
        await DashboardCardOrder.query({ client: trx }).where('card_key', card_key).update({ display_order })
      }
    })
    return this.orderedVisibleKeys(visibleKeys)
  }

  async reset(cards: VisibleCard[]) {
    await db.transaction(async (trx) => {
      await DashboardCardOrder.query({ client: trx }).delete()
      const defaults = [...cards].sort((a, b) => a.displayOrder - b.displayOrder)
      for (const [display_order, card] of defaults.entries()) {
        await DashboardCardOrder.create({ card_key: card.key, display_order }, { client: trx })
      }
    })
    return this.orderedVisibleKeys(cards.map((card) => card.key))
  }

  async removeCustomCard(id: number) {
    await DashboardCardOrder.query().where('card_key', `custom:${id}`).delete()
  }
}

export const dashboardCardOrder = new DashboardCardOrderService()
