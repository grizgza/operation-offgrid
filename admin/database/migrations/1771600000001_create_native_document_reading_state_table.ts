import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'native_document_reading_state'

  async up() {
    await this.db.rawQuery(`CREATE TABLE IF NOT EXISTS ${this.tableName} (
      document_id varchar(40) PRIMARY KEY,
      source_size_bytes bigint NOT NULL,
      source_mtime_ms bigint NOT NULL,
      pdf_page integer,
      pdf_page_count integer,
      epub_locator varchar(2048),
      progress real NOT NULL DEFAULT 0,
      last_opened_ms bigint NOT NULL DEFAULT 0,
      thumbnail_type varchar(32),
      thumbnail_blob blob
    )`)
    await this.db.rawQuery(`CREATE INDEX IF NOT EXISTS native_document_recent_idx ON ${this.tableName} (last_opened_ms DESC)`)
  }

  async down() {
    await this.schema.dropTableIfExists(this.tableName)
  }
}
