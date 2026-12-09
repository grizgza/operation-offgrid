import { BaseModel, column, SnakeCaseNamingStrategy } from '@adonisjs/lucid/orm'
import { DateTime } from 'luxon'

export default class CustomServiceCard extends BaseModel {
  static table = 'custom_service_cards'
  static namingStrategy = new SnakeCaseNamingStrategy()

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare name: string

  @column()
  declare description: string

  @column()
  declare url: string

  @column()
  declare port: number | null

  @column()
  declare icon: string

  @column()
  declare custom_icon_filename: string | null

  @column()
  declare accent_color: string

  @column({ serialize: (value) => Boolean(value) })
  declare open_in_new_tab: boolean

  @column({ serialize: (value) => Boolean(value) })
  declare availability_indicator: boolean

  @column()
  declare display_order: number

  @column.dateTime({ autoCreate: true })
  declare created_at: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updated_at: DateTime
}
