import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    await this.db.rawQuery(`CREATE TABLE IF NOT EXISTS native_notes (
      id TEXT PRIMARY KEY, location_id TEXT NOT NULL, relative_path TEXT NOT NULL, title TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
      revision TEXT NOT NULL, size_bytes INTEGER NOT NULL, mtime_ms REAL NOT NULL, ctime_ms REAL NOT NULL DEFAULT 0, available INTEGER NOT NULL DEFAULT 1,
      UNIQUE(location_id, relative_path)
    )`)
    await this.db.rawQuery('CREATE INDEX IF NOT EXISTS native_notes_title_idx ON native_notes(title COLLATE NOCASE)')
    await this.db.rawQuery('CREATE INDEX IF NOT EXISTS native_notes_location_idx ON native_notes(location_id, available)')
    await this.db.rawQuery('CREATE INDEX IF NOT EXISTS native_notes_updated_idx ON native_notes(updated_at DESC)')
    await this.db.rawQuery('CREATE TABLE IF NOT EXISTS native_notes_tags (note_id TEXT NOT NULL, tag TEXT NOT NULL COLLATE NOCASE, PRIMARY KEY(note_id, tag))')
    await this.db.rawQuery('CREATE INDEX IF NOT EXISTS native_notes_tag_idx ON native_notes_tags(tag COLLATE NOCASE)')
  }

  async down() {
    await this.db.rawQuery('DROP TABLE IF EXISTS native_notes_fts')
    await this.schema.dropTableIfExists('native_notes_tags')
    await this.schema.dropTableIfExists('native_notes')
  }
}
