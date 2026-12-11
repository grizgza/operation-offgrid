import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'dashboard_card_orders'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('card_key', 128).primary()
      table.integer('display_order').notNullable()
      table.timestamp('created_at')
      table.timestamp('updated_at')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
