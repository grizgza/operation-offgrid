import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'native_documents'

  async up() {
    await this.db.rawQuery(`CREATE TABLE IF NOT EXISTS ${this.tableName} (
      id varchar(40) PRIMARY KEY,
      category varchar(16) NOT NULL,
      location_id varchar(128) NOT NULL,
      relative_path varchar(2048) NOT NULL,
      filename varchar(512) NOT NULL,
      format varchar(8) NOT NULL,
      size_bytes bigint NOT NULL,
      mtime_ms bigint NOT NULL,
      title varchar(512) NOT NULL,
      author varchar(512),
      page_count integer,
      cover_type varchar(32),
      cover_blob blob,
      available integer NOT NULL DEFAULT 1,
      updated_at bigint NOT NULL,
      last_seen_scan bigint NOT NULL DEFAULT 0,
      UNIQUE(category, location_id, relative_path)
    )`)
    await this.db.rawQuery(`CREATE INDEX IF NOT EXISTS native_documents_title_idx ON ${this.tableName} (title COLLATE NOCASE)`)
    await this.db.rawQuery(`CREATE INDEX IF NOT EXISTS native_documents_location_idx ON ${this.tableName} (category, location_id, available)`)
    await this.db.rawQuery(`CREATE INDEX IF NOT EXISTS native_documents_format_idx ON ${this.tableName} (format)`)
  }

  async down() {
    await this.schema.dropTableIfExists(this.tableName)
  }
}
