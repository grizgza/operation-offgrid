import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    await this.db.rawQuery('CREATE INDEX IF NOT EXISTS emulatorjs_library_browse_idx ON emulatorjs_library_games(available, title COLLATE NOCASE, location_id, relative_path)')
    await this.db.rawQuery('CREATE INDEX IF NOT EXISTS emulatorjs_library_console_browse_idx ON emulatorjs_library_games(available, console, title COLLATE NOCASE, location_id, relative_path)')
    await this.db.rawQuery('CREATE INDEX IF NOT EXISTS emulatorjs_library_favorite_browse_idx ON emulatorjs_library_games(favorite, available, title COLLATE NOCASE, location_id, relative_path)')
    await this.db.rawQuery('CREATE INDEX IF NOT EXISTS emulatorjs_library_recent_browse_idx ON emulatorjs_library_games(available, COALESCE(last_played_at,-1) DESC, id DESC)')
  }

  async down() {
    for (const name of ['browse', 'console_browse', 'favorite_browse', 'recent_browse']) {
      await this.db.rawQuery(`DROP INDEX IF EXISTS emulatorjs_library_${name}_idx`)
    }
  }
}
