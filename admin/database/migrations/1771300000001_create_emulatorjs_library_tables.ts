import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected games = 'emulatorjs_library_games'
  protected preferences = 'emulatorjs_library_preferences'

  async up() {
    if (!(await this.schema.hasTable(this.games))) await this.schema.createTable(this.games, (table) => {
      table.string('id', 64).primary()
      table.string('location_id', 100).notNullable()
      table.string('relative_path', 2048).notNullable()
      table.string('filename', 255).notNullable()
      table.string('title', 255).notNullable()
      table.string('console', 32).notNullable()
      table.string('core', 32).notNullable()
      table.string('extension', 16).notNullable()
      table.bigInteger('size_bytes').notNullable()
      table.bigInteger('mtime_ms').notNullable()
      table.string('artwork_path', 2048).nullable()
      table.boolean('favorite').notNullable().defaultTo(false)
      table.bigInteger('last_played_at').nullable()
      table.boolean('available').notNullable().defaultTo(true)
      table.bigInteger('updated_at').notNullable()
      table.unique(['location_id', 'relative_path'])
      table.index(['console', 'available'])
      table.index(['title'])
      table.index(['last_played_at'])
    })
    if (!(await this.schema.hasTable(this.preferences))) await this.schema.createTable(this.preferences, (table) => {
      table.integer('id').primary().defaultTo(1)
      table.text('value').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.preferences)
    this.schema.dropTable(this.games)
  }
}
