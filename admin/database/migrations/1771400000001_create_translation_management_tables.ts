import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected engineTable = 'translation_engine_installations'
  protected packsTable = 'translation_language_packs'

  async up() {
    // IF NOT EXISTS makes this additive migration safe if an early development
    // build initialized the same tables before its migration record was written.
    await this.db.rawQuery(`CREATE TABLE IF NOT EXISTS ${this.engineTable} (
      engine_id varchar(32) PRIMARY KEY,
      version varchar(32) NOT NULL,
      location_id varchar(128) NOT NULL,
      relative_path varchar(512) NOT NULL,
      manifest_sha256 varchar(64) NOT NULL,
      installed_at datetime NOT NULL
    )`)
    await this.db.rawQuery(`CREATE TABLE IF NOT EXISTS ${this.packsTable} (
      direction varchar(8) PRIMARY KEY,
      version varchar(32) NOT NULL,
      engine_version varchar(32) NOT NULL,
      location_id varchar(128) NOT NULL,
      relative_path varchar(512) NOT NULL,
      size_bytes bigint NOT NULL,
      manifest_sha256 varchar(64) NOT NULL,
      installed_at datetime NOT NULL
    )`)
    await this.db.rawQuery(`CREATE INDEX IF NOT EXISTS translation_language_packs_location_id_index ON ${this.packsTable} (location_id)`)
  }

  async down() {
    await this.schema.dropTableIfExists(this.packsTable)
    await this.schema.dropTableIfExists(this.engineTable)
  }
}
