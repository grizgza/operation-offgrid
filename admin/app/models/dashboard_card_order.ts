import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class DashboardCardOrder extends BaseModel {
  static table = 'dashboard_card_orders'

  @column({ isPrimary: true })
  declare card_key: string

  @column()
  declare display_order: number
}
