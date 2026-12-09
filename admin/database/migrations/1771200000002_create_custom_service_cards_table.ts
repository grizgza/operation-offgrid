import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'custom_service_cards'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('name', 64).notNullable()
      table.string('description', 240).notNullable().defaultTo('')
      table.string('url', 2048).notNullable()
      table.integer('port').nullable()
      table.string('icon', 48).notNullable().defaultTo('IconWorld')
      table.string('custom_icon_filename', 80).nullable()
      table.string('accent_color', 7).notNullable().defaultTo('#4D5530')
      table.boolean('open_in_new_tab').notNullable().defaultTo(true)
      table.boolean('availability_indicator').notNullable().defaultTo(false)
      table.integer('display_order').notNullable().defaultTo(0)
      table.timestamp('created_at')
      table.timestamp('updated_at')
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
