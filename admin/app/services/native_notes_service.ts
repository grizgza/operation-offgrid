import { constants } from 'node:fs'
import { access, lstat, mkdir, open, readdir, realpath, rename, stat, unlink } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import Database from 'better-sqlite3'
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'
import { paths } from '#config/runtime'
import { storageLocations, type StorageSnapshot } from '#services/storage_locations'

const MAX_NOTE_BYTES = 1024 * 1024
const MAX_TITLE_LENGTH = 200
const MAX_TAGS = 30
const MAX_SCAN_FILES = 50_000
const UUID = /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i

type StorageLike = { snapshot: () => Promise<Pick<StorageSnapshot, 'locations' | 'directories'>> }
type Directory = StorageSnapshot['directories'][number] & { readOnly: boolean }
type NoteRow = {
  id: string; location_id: string; relative_path: string; title: string; tags_json: string; created_at: number;
  updated_at: number; revision: string; size_bytes: number; mtime_ms: number; ctime_ms: number; available: number
}
type NoteMetadata = { id: string; title: string; tags: string[]; created: string; updated: string }
export type NoteSummary = { id: string; title: string; tags: string[]; createdAt: number; updatedAt: number; revision: string; locationId: string; locationLabel: string; available: boolean; readOnly: boolean }
export type NotesScan = { discovered: number; added: number; updated: number; unchanged: number; skipped: number; inaccessible: Array<{ locationId: string; label: string; reason: string }>; completedAt: number }

function inside(parent: string, child: string) {
  const rel = relative(parent, child)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

export function safeNoteTitle(value: unknown) {
  if (typeof value !== 'string') throw new Error('Enter a note title.')
  const title = value.normalize('NFC').trim()
  if (!title || title.length > MAX_TITLE_LENGTH || /[\u0000-\u001f\u007f]/.test(title)) throw new Error(`Note titles must contain 1–${MAX_TITLE_LENGTH} visible characters.`)
  return title
}

export function safeNoteTags(value: unknown) {
  if (!Array.isArray(value) || value.length > MAX_TAGS || value.some((tag) => typeof tag !== 'string')) throw new Error(`Use up to ${MAX_TAGS} text tags.`)
  const result = [...new Set(value.map((tag) => tag.normalize('NFC').trim().replace(/\s+/g, ' ')).filter(Boolean))]
  if (result.some((tag) => tag.length > 50 || /[\u0000-\u001f\u007f]/.test(tag))) throw new Error('Each tag must be 1–50 visible characters.')
  return result
}

export function markdownFilename(title: string, id: string) {
  const readable = title.normalize('NFKC').replace(/[^\p{L}\p{N} ._-]+/gu, '').replace(/[ ._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72) || 'untitled'
  return `${readable}-${id.slice(0, 8)}.md`
}

export function stableExternalNoteId(locationId: string, path: string) {
  const bytes = createHash('sha256').update(`${locationId}\0${path}`).digest('hex').slice(0, 32).split('')
  bytes[12] = '5'
  bytes[16] = ((parseInt(bytes[16], 16) & 0x3) | 0x8).toString(16)
  const hex = bytes.join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function parseMarkdownFile(markdown: string, filename: string, locationId: string): { metadata: NoteMetadata; content: string; hadFrontmatter: boolean } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n(?:\r?\n)?|$)/.exec(markdown)
  const fallbackTitle = basename(filename, '.md').replace(/[-_]+/g, ' ').trim() || 'Untitled'
  if (!match) {
    return { metadata: { id: stableExternalNoteId(locationId, filename), title: safeNoteTitle(fallbackTitle), tags: [], created: new Date().toISOString(), updated: new Date().toISOString() }, content: markdown, hadFrontmatter: false }
  }
  let parsed: unknown
  try { parsed = parseYaml(match[1], { schema: 'core', maxAliasCount: 0 }) }
  catch { return { metadata: { id: stableExternalNoteId(locationId, filename), title: safeNoteTitle(fallbackTitle), tags: [], created: new Date().toISOString(), updated: new Date().toISOString() }, content: markdown, hadFrontmatter: false } }
  const source = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
  const id = typeof source.id === 'string' && UUID.test(source.id) ? source.id : stableExternalNoteId(locationId, filename)
  let title: string
  try { title = safeNoteTitle(source.title ?? fallbackTitle) } catch { title = safeNoteTitle(fallbackTitle) }
  let tags: string[]
  try { tags = safeNoteTags(Array.isArray(source.tags) ? source.tags : []) } catch { tags = [] }
  const validDate = (value: unknown) => typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : new Date().toISOString()
  return { metadata: { id, title, tags, created: validDate(source.created), updated: validDate(source.updated) }, content: markdown.slice(match[0].length), hadFrontmatter: true }
}

export function serializeMarkdownFile(metadata: NoteMetadata, content: string) {
  const body = content.replace(/\r\n/g, '\n').replace(/\u0000/g, '')
  const frontmatter = stringifyYaml(metadata, { lineWidth: 0 }).trimEnd()
  return `---\n${frontmatter}\n---\n\n${body}`
}

export function buildNotesFtsQuery(query: string) {
  const words = (query.normalize('NFC').match(/[\p{L}\p{N}_]+/gu) ?? []).slice(0, 12)
  if (!words.length) return ''
  return words.map((word) => `"${word.replace(/"/g, '""')}"*`).join(' AND ')
}

export class NotesConflictError extends Error {
  constructor(public readonly current: { revision: string; title: string; tags: string[]; content: string }) {
    super('This note changed after you opened it. Your unsaved text is still available; reload the latest version or save your text as a new note.')
    this.name = 'NotesConflictError'
  }
}

export class NativeNotesService {
  private databaseConnection: Database.Database | null = null
  private scanning: Promise<NotesScan> | null = null
  private lastScan: NotesScan | null = null

  constructor(private readonly databasePath = paths.database, private readonly locations: StorageLike = storageLocations) {}

  private database() {
    if (this.databaseConnection) return this.databaseConnection
    const database = new Database(this.databasePath, { timeout: 5000 })
    database.pragma('journal_mode = WAL')
    try {
      database.exec(`CREATE TABLE IF NOT EXISTS native_notes (
        id TEXT PRIMARY KEY, location_id TEXT NOT NULL, relative_path TEXT NOT NULL, title TEXT NOT NULL,
        tags_json TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
        revision TEXT NOT NULL, size_bytes INTEGER NOT NULL, mtime_ms REAL NOT NULL, ctime_ms REAL NOT NULL DEFAULT 0, available INTEGER NOT NULL DEFAULT 1,
        UNIQUE(location_id, relative_path)
      );
      CREATE INDEX IF NOT EXISTS native_notes_title_idx ON native_notes(title COLLATE NOCASE);
      CREATE INDEX IF NOT EXISTS native_notes_location_idx ON native_notes(location_id, available);
      CREATE INDEX IF NOT EXISTS native_notes_updated_idx ON native_notes(updated_at DESC);
      CREATE TABLE IF NOT EXISTS native_notes_tags (note_id TEXT NOT NULL, tag TEXT NOT NULL COLLATE NOCASE, PRIMARY KEY(note_id, tag));
      CREATE INDEX IF NOT EXISTS native_notes_tag_idx ON native_notes_tags(tag COLLATE NOCASE);
      CREATE VIRTUAL TABLE IF NOT EXISTS native_notes_fts USING fts5(note_id UNINDEXED, title, content, tags, tokenize='unicode61 remove_diacritics 2');`)
      const columns = database.prepare('PRAGMA table_info(native_notes)').all() as Array<{ name: string }>
      if (!columns.some((column) => column.name === 'ctime_ms')) database.exec('ALTER TABLE native_notes ADD COLUMN ctime_ms REAL NOT NULL DEFAULT 0')
    } catch (cause) {
      database.close()
      const detail = cause instanceof Error ? cause.message : ''
      if (/fts5|no such module/i.test(detail)) throw new Error('This SQLite build does not include FTS5. Notes search cannot start on this device.')
      throw cause
    }
    this.databaseConnection = database
    return database
  }

  private async noteDirectories(ensure = false): Promise<{ directories: Array<Directory & { label: string }>; unavailable: NotesScan['inaccessible'] }> {
    const snapshot = await this.locations.snapshot()
    const locationsById = new Map(snapshot.locations.map((location) => [location.id, location]))
    const directories = snapshot.directories.filter((item) => item.category === 'notes') as Array<Directory & { label: string }>
    const unavailable: NotesScan['inaccessible'] = []
    const accessible: Array<Directory & { label: string }> = []
    for (const directory of directories) {
      const location = locationsById.get(directory.volumeId ?? directory.locationId)
      if (!location || location.state !== 'available') {
        unavailable.push({ locationId: directory.locationId, label: directory.label, reason: 'The configured storage volume is unavailable. Notes stayed at their saved location.' })
        continue
      }
      try {
        let root: string
        try { root = await realpath(location.path) }
        catch (cause) {
          if (!ensure || location.id !== 'internal-shared' || location.kind !== 'internal') throw cause
          await mkdir(location.path, { recursive: true, mode: 0o700 })
          root = await realpath(location.path)
        }
        const configuredRoot = resolve(location.path)
        const configuredTarget = resolve(directory.path)
        if (!inside(configuredRoot, configuredTarget)) throw new Error('Notes directory escapes its approved storage location.')
        const targetPath = resolve(root, relative(configuredRoot, configuredTarget))
        let target = await realpath(targetPath).catch(() => null)
        if (!target && ensure && !location.readOnly && !directory.readOnly) {
          await mkdir(targetPath, { recursive: true, mode: 0o700 })
          target = await realpath(targetPath)
        }
        if (!target || !inside(root, target) || !(await stat(target)).isDirectory()) throw new Error('The configured Notes directory is missing or inaccessible.')
        const canRead = await access(target, constants.R_OK).then(() => true, () => false)
        if (!canRead) throw new Error('The configured Notes directory is not readable.')
        const canWrite = !location.readOnly && !directory.readOnly && await access(target, constants.W_OK).then(() => true, () => false)
        accessible.push({ ...directory, path: target, state: 'available', readOnly: !canWrite })
      } catch (cause) {
        unavailable.push({ locationId: directory.locationId, label: directory.label, reason: cause instanceof Error ? cause.message : 'The Notes directory is inaccessible.' })
      }
    }
    return { directories: accessible, unavailable }
  }

  private digest(content: Buffer | string) { return createHash('sha256').update(content).digest('hex') }

  private async readNoteFile(candidate: string, root: string) {
    const actual = await realpath(candidate)
    if (!inside(root, actual)) throw new Error('Note file resolves outside its configured storage directory.')
    const handle = await open(actual, constants.O_RDONLY | constants.O_NOFOLLOW)
    try {
      const info = await handle.stat()
      if (!info.isFile() || info.size > MAX_NOTE_BYTES) throw new Error('Note file is not a regular file or exceeds the 1 MiB limit.')
      return { raw: await handle.readFile(), info, path: actual }
    } finally { await handle.close() }
  }

  private async resolveRecordFile(record: NoteRow, dirs?: Array<Directory & { label: string }>) {
    const locations = dirs ?? (await this.noteDirectories(false)).directories
    const directory = locations.find((item) => item.locationId === record.location_id)
    if (!directory || !directory.availableBytes && directory.state !== 'available') return null
    if (!/^[^/\\\0]+\.md$/i.test(record.relative_path)) return null
    const candidate = resolve(directory.path, record.relative_path)
    if (!inside(directory.path, candidate)) return null
    try {
      const info = await lstat(candidate)
      if (!info.isFile() || info.isSymbolicLink() || info.size > MAX_NOTE_BYTES) return null
      const actual = await realpath(candidate)
      if (!inside(directory.path, actual)) return null
      return actual
    } catch { return null }
  }

  private summary(row: NoteRow, directory?: Directory & { label: string }): NoteSummary {
    let tags: string[] = []
    try { tags = safeNoteTags(JSON.parse(row.tags_json)) } catch { /* reindexed at next scan */ }
    return {
      id: row.id, title: row.title, tags, createdAt: row.created_at, updatedAt: row.updated_at,
      revision: row.revision, locationId: row.location_id, locationLabel: directory?.label ?? 'Configured storage',
      available: Boolean(row.available), readOnly: directory?.readOnly ?? true,
    }
  }

  private upsertIndex(row: NoteRow, content: string) {
    const database = this.database()
    const tags = JSON.parse(row.tags_json) as string[]
    const tx = database.transaction(() => {
      database.prepare(`INSERT INTO native_notes (id,location_id,relative_path,title,tags_json,created_at,updated_at,revision,size_bytes,mtime_ms,ctime_ms,available)
        VALUES (@id,@location_id,@relative_path,@title,@tags_json,@created_at,@updated_at,@revision,@size_bytes,@mtime_ms,@ctime_ms,@available)
        ON CONFLICT(id) DO UPDATE SET location_id=excluded.location_id,relative_path=excluded.relative_path,title=excluded.title,tags_json=excluded.tags_json,created_at=excluded.created_at,updated_at=excluded.updated_at,revision=excluded.revision,size_bytes=excluded.size_bytes,mtime_ms=excluded.mtime_ms,ctime_ms=excluded.ctime_ms,available=excluded.available`).run(row)
      database.prepare('DELETE FROM native_notes_tags WHERE note_id=?').run(row.id)
      const insertTag = database.prepare('INSERT OR IGNORE INTO native_notes_tags(note_id,tag) VALUES (?,?)')
      for (const tag of tags) insertTag.run(row.id, tag)
      database.prepare('DELETE FROM native_notes_fts WHERE note_id=?').run(row.id)
      database.prepare('INSERT INTO native_notes_fts(note_id,title,content,tags) VALUES (?,?,?,?)').run(row.id, row.title, content, tags.join(' '))
    })
    tx()
  }

  private async writeFileSafely(directory: string, filename: string, data: string, previousPath?: string) {
    const root = await realpath(directory)
    const destination = resolve(root, filename)
    if (!inside(root, destination) || filename.includes('/') || filename.includes('\\') || !filename.endsWith('.md')) throw new Error('Generated note filename is unsafe.')
    let previousReal: string | undefined
    if (previousPath) {
      previousReal = await realpath(previousPath)
      if (!inside(root, previousReal)) throw new Error('The existing note is outside its configured storage directory.')
    }
    if (destination !== previousReal) {
      try { await lstat(destination); throw new Error('A file with this note name already exists. Choose a different title.') }
      catch (cause) { if ((cause as NodeJS.ErrnoException).code !== 'ENOENT') throw cause }
    }
    const temporary = join(root, `.${randomUUID()}.tmp`)
    const handle = await open(temporary, 'wx', 0o600)
    try { await handle.writeFile(data, 'utf8'); await handle.sync() } finally { await handle.close() }
    try {
      if (destination !== previousReal) {
        // Exclusive reservation prevents replacing an external file with the same name.
        const reservation = await open(destination, 'wx', 0o600)
        await reservation.close()
        try { await rename(temporary, destination) } catch (cause) { await unlink(destination).catch(() => {}); throw cause }
      } else await rename(temporary, destination)
    } catch (cause) { await unlink(temporary).catch(() => {}); throw cause }
    if (previousReal && previousReal !== destination) await unlink(previousReal)
    const info = await stat(destination)
    return { path: destination, relativePath: basename(destination), size: info.size, mtime: info.mtimeMs, ctime: info.ctimeMs }
  }

  private assertContent(content: unknown) {
    if (typeof content !== 'string' || content.includes('\u0000')) throw new Error('Note content must be valid plain text.')
    if (Buffer.byteLength(content, 'utf8') > MAX_NOTE_BYTES) throw new Error('Notes are limited to 1 MiB each.')
    return content.replace(/\r\n/g, '\n')
  }

  async status() {
    const { directories, unavailable } = await this.noteDirectories(true)
    try {
      const database = this.database()
      const total = (database.prepare('SELECT COUNT(*) AS total FROM native_notes').get() as { total: number }).total
      const accessible = directories.length
        ? (database.prepare(`SELECT COUNT(*) AS total FROM native_notes WHERE available=1 AND location_id IN (${directories.map((_, i) => `@loc${i}`).join(',')})`).get(Object.fromEntries(directories.map((item, i) => [`loc${i}`, item.locationId])) as Record<string, string>) as { total: number }).total
        : 0
      return { available: directories.length > 0, writable: directories.some((item) => !item.readOnly), total, accessible, error: null, directories: directories.map(({ locationId, label, state, readOnly, path }) => ({ locationId, label, state, readOnly, path })), unavailable, lastScan: this.lastScan }
    } catch (cause) {
      return { available: false, writable: false, total: 0, accessible: 0, error: cause instanceof Error ? cause.message : 'Notes database is unavailable.', directories: directories.map(({ locationId, label, state, readOnly, path }) => ({ locationId, label, state, readOnly, path })), unavailable, lastScan: this.lastScan }
    }
  }

  async list(options: { search?: string; tag?: string; sort?: 'title' | 'updated'; offset?: number; limit?: number } = {}) {
    const { directories } = await this.noteDirectories(false)
    const byLocation = new Map(directories.map((directory) => [directory.locationId, directory]))
    const terms = buildNotesFtsQuery((options.search ?? '').slice(0, 300))
    const filters: string[] = ['n.available=1']
    const params: Record<string, unknown> = {}
    let join = ''
    if (terms) { join = ' JOIN native_notes_fts f ON f.note_id=n.id'; filters.push('native_notes_fts MATCH @query'); params.query = terms }
    if (options.tag) { filters.push('EXISTS(SELECT 1 FROM native_notes_tags t WHERE t.note_id=n.id AND t.tag=@tag COLLATE NOCASE)'); params.tag = options.tag.slice(0, 50) }
    if (directories.length) { filters.push(`n.location_id IN (${directories.map((_, i) => `@loc${i}`).join(',')})`); directories.forEach((dir, i) => { params[`loc${i}`] = dir.locationId }) }
    else filters.push('0')
    const sort = options.sort === 'updated' ? 'n.updated_at DESC, n.title COLLATE NOCASE' : 'n.title COLLATE NOCASE, n.updated_at DESC'
    const offset = Math.max(0, Math.trunc(options.offset ?? 0))
    const limit = Math.min(200, Math.max(1, Math.trunc(options.limit ?? 100)))
    const database = this.database()
    const where = filters.join(' AND ')
    const total = (database.prepare(`SELECT COUNT(*) AS total FROM native_notes n${join} WHERE ${where}`).get(params) as { total: number }).total
    const rows = database.prepare(`SELECT n.* FROM native_notes n${join} WHERE ${where} ORDER BY ${sort} LIMIT @limit OFFSET @offset`).all({ ...params, limit, offset }) as NoteRow[]
    const tags = database.prepare('SELECT tag,COUNT(*) AS count FROM native_notes_tags GROUP BY tag ORDER BY tag COLLATE NOCASE').all() as Array<{ tag: string; count: number }>
    return { items: rows.map((row) => this.summary(row, byLocation.get(row.location_id))), total, offset, limit, tags }
  }

  async read(id: string) {
    if (!UUID.test(id)) return null
    const row = this.database().prepare('SELECT * FROM native_notes WHERE id=?').get(id) as NoteRow | undefined
    if (!row) return null
    const dirs = await this.noteDirectories(false)
    const file = await this.resolveRecordFile(row, dirs.directories)
    if (!file) return { unavailable: true as const }
    const safeFile = await this.readNoteFile(file, dirs.directories.find((item) => item.locationId === row.location_id)!.path)
    const raw = safeFile.raw
    const parsed = parseMarkdownFile(raw.toString('utf8'), row.relative_path, row.location_id)
    return { ...this.summary(row, dirs.directories.find((item) => item.locationId === row.location_id)), content: parsed.content, revision: this.digest(raw) }
  }

  async create(input: { title: unknown; content: unknown; tags: unknown; locationId: unknown }) {
    const title = safeNoteTitle(input.title)
    const content = this.assertContent(input.content ?? '')
    const tags = safeNoteTags(input.tags ?? [])
    if (typeof input.locationId !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(input.locationId)) throw new Error('Choose an available Notes storage location.')
    const { directories } = await this.noteDirectories(true)
    const directory = directories.find((item) => item.locationId === input.locationId)
    if (!directory) throw new Error('That Notes storage location is unavailable or read-only. Choose an available writable location; no other volume was used.')
    const id = randomUUID()
    const now = Date.now()
    const meta: NoteMetadata = { id, title, tags, created: new Date(now).toISOString(), updated: new Date(now).toISOString() }
    const fileContent = serializeMarkdownFile(meta, content)
    if (Buffer.byteLength(fileContent, 'utf8') > MAX_NOTE_BYTES) throw new Error('Notes are limited to 1 MiB each.')
    const filename = markdownFilename(title, id)
    const saved = await this.writeFileSafely(directory.path, filename, fileContent)
    const row: NoteRow = { id, location_id: directory.locationId, relative_path: saved.relativePath, title, tags_json: JSON.stringify(tags), created_at: now, updated_at: now, revision: this.digest(fileContent), size_bytes: saved.size, mtime_ms: saved.mtime, ctime_ms: saved.ctime, available: 1 }
    try { this.upsertIndex(row, content) } catch (cause) { await unlink(saved.path).catch(() => {}); throw cause }
    return { ...this.summary(row, directory), content, revision: row.revision }
  }

  async update(id: string, input: { title: unknown; content: unknown; tags: unknown; expectedRevision: unknown }) {
    if (!UUID.test(id)) return null
    const database = this.database()
    const row = database.prepare('SELECT * FROM native_notes WHERE id=?').get(id) as NoteRow | undefined
    if (!row) return null
    const title = safeNoteTitle(input.title)
    const tags = safeNoteTags(input.tags)
    if (typeof input.expectedRevision !== 'string' || !/^[a-f\d]{64}$/i.test(input.expectedRevision)) throw new Error('Reload the note before saving changes.')
    const { directories } = await this.noteDirectories(false)
    const directory = directories.find((item) => item.locationId === row.location_id)
    if (!directory) throw new Error('This note’s configured storage is unavailable. Your unsaved text is preserved; reconnect that volume to save it.')
    if (directory.readOnly) throw new Error('This Notes location is read-only. Your unsaved text is preserved.')
    const existingPath = await this.resolveRecordFile(row, directories)
    if (!existingPath) throw new Error('The note file is missing or inaccessible. Rescan Notes before saving.')
    const currentRaw = (await this.readNoteFile(existingPath, directory.path)).raw
    const currentRevision = this.digest(currentRaw)
    if (currentRevision !== input.expectedRevision) {
      const current = parseMarkdownFile(currentRaw.toString('utf8'), row.relative_path, row.location_id)
      throw new NotesConflictError({ revision: currentRevision, title: current.metadata.title, tags: current.metadata.tags, content: current.content })
    }
    const now = Date.now()
    const previous = parseMarkdownFile(currentRaw.toString('utf8'), row.relative_path, row.location_id)
    // A rich-text editor may omit or send a null body when saving a title-only
    // change to an empty document. Treat that as unchanged content; explicit
    // empty text still clears the note, and malformed values remain errors.
    const content = input.content == null ? previous.content : this.assertContent(input.content)
    const metadata: NoteMetadata = { id, title, tags, created: previous.metadata.created, updated: new Date(now).toISOString() }
    const fileContent = serializeMarkdownFile(metadata, content)
    if (Buffer.byteLength(fileContent, 'utf8') > MAX_NOTE_BYTES) throw new Error('Notes are limited to 1 MiB each.')
    const filename = title === row.title ? row.relative_path : markdownFilename(title, id)
    const saved = await this.writeFileSafely(directory.path, filename, fileContent, existingPath)
    const updated: NoteRow = { ...row, relative_path: saved.relativePath, title, tags_json: JSON.stringify(tags), updated_at: now, revision: this.digest(fileContent), size_bytes: saved.size, mtime_ms: saved.mtime, ctime_ms: saved.ctime, available: 1 }
    this.upsertIndex(updated, content)
    return { ...this.summary(updated, directory), content, revision: updated.revision }
  }

  async remove(id: string, expectedRevision: unknown) {
    if (!UUID.test(id)) return false
    const database = this.database()
    const row = database.prepare('SELECT * FROM native_notes WHERE id=?').get(id) as NoteRow | undefined
    if (!row) return false
    if (typeof expectedRevision !== 'string') throw new Error('Reload the note before deleting it.')
    const { directories } = await this.noteDirectories(false)
    const directory = directories.find((item) => item.locationId === row.location_id)
    if (!directory) throw new Error('This note’s configured storage is unavailable; it was not deleted.')
    if (directory.readOnly) throw new Error('This Notes location is read-only; it was not deleted.')
    const file = await this.resolveRecordFile(row, directories)
    if (!file) throw new Error('The note file is missing or inaccessible; it was not deleted.')
    const raw = (await this.readNoteFile(file, directory.path)).raw
    if (this.digest(raw) !== expectedRevision) throw new Error('This note changed since it was opened. Reload before deleting it.')
    await unlink(file)
    const tx = database.transaction(() => {
      database.prepare('DELETE FROM native_notes_fts WHERE note_id=?').run(id)
      database.prepare('DELETE FROM native_notes_tags WHERE note_id=?').run(id)
      database.prepare('DELETE FROM native_notes WHERE id=?').run(id)
    })
    tx()
    return true
  }

  async scan(): Promise<NotesScan> {
    if (this.scanning) return this.scanning
    this.scanning = this.performScan().finally(() => { this.scanning = null })
    return this.scanning
  }

  async reindex() {
    const database = this.database()
    database.exec('DELETE FROM native_notes_fts')
    database.exec('DELETE FROM native_notes_tags')
    database.exec('UPDATE native_notes SET size_bytes=-1,mtime_ms=-1,ctime_ms=-1')
    return this.scan()
  }

  private async performScan(): Promise<NotesScan> {
    const snapshot = await this.noteDirectories(true)
    const result: NotesScan = { discovered: 0, added: 0, updated: 0, unchanged: 0, skipped: 0, inaccessible: [...snapshot.unavailable], completedAt: Date.now() }
    const database = this.database()
    for (const directory of snapshot.directories) {
      let entries
      try { entries = await readdir(directory.path, { withFileTypes: true }) } catch (cause) {
        result.inaccessible.push({ locationId: directory.locationId, label: directory.label, reason: cause instanceof Error ? cause.message : 'Could not list this Notes folder.' })
        continue
      }
      if (entries.length > MAX_SCAN_FILES) {
        result.skipped += entries.length - MAX_SCAN_FILES
        entries = entries.slice(0, MAX_SCAN_FILES)
      }
      const scannedPaths = new Set<string>()
      for (const entry of entries) {
        if (!entry.name.toLowerCase().endsWith('.md') || entry.name.startsWith('.')) continue
        scannedPaths.add(entry.name)
        if (!entry.isFile() || entry.isSymbolicLink()) {
          database.prepare('UPDATE native_notes SET available=0 WHERE location_id=? AND relative_path=?').run(directory.locationId, entry.name)
          result.skipped++; continue
        }
        const candidate = resolve(directory.path, entry.name)
        if (!inside(directory.path, candidate)) { result.skipped++; continue }
        try {
          const file = await realpath(candidate)
          if (!inside(directory.path, file)) { database.prepare('UPDATE native_notes SET available=0 WHERE location_id=? AND relative_path=?').run(directory.locationId, entry.name); result.skipped++; continue }
          const info = await stat(file)
          if (info.size > MAX_NOTE_BYTES) { database.prepare('UPDATE native_notes SET available=0 WHERE location_id=? AND relative_path=?').run(directory.locationId, entry.name); result.skipped++; continue }
          const prior = database.prepare('SELECT id,revision,size_bytes,mtime_ms,ctime_ms FROM native_notes WHERE location_id=? AND relative_path=?').get(directory.locationId, entry.name) as { id: string; revision: string; size_bytes: number; mtime_ms: number; ctime_ms: number } | undefined
          if (prior && prior.size_bytes === info.size && prior.mtime_ms === info.mtimeMs && prior.ctime_ms === info.ctimeMs) {
            database.prepare('UPDATE native_notes SET available=1 WHERE id=?').run(prior.id)
            result.discovered++; result.unchanged++
            continue
          }
          const raw = (await this.readNoteFile(file, directory.path)).raw
          const parsed = parseMarkdownFile(raw.toString('utf8'), entry.name, directory.locationId)
          let id = parsed.metadata.id
          const conflict = database.prepare('SELECT location_id,relative_path FROM native_notes WHERE id=?').get(id) as { location_id: string; relative_path: string } | undefined
          if (conflict && (conflict.location_id !== directory.locationId || conflict.relative_path !== entry.name)) {
            let previousPathExists = true
            if (conflict.location_id === directory.locationId && /^[^/\\\0]+\.md$/i.test(conflict.relative_path)) {
              const previousPath = resolve(directory.path, conflict.relative_path)
              if (inside(directory.path, previousPath)) {
                try { await lstat(previousPath) } catch (cause) { if ((cause as NodeJS.ErrnoException).code === 'ENOENT') previousPathExists = false }
              }
            }
            if (previousPathExists) id = stableExternalNoteId(directory.locationId, entry.name)
          }
          if (prior && prior.id !== id) {
            database.prepare('DELETE FROM native_notes_fts WHERE note_id=?').run(prior.id)
            database.prepare('DELETE FROM native_notes_tags WHERE note_id=?').run(prior.id)
            database.prepare('DELETE FROM native_notes WHERE id=?').run(prior.id)
          }
          const title = parsed.metadata.title
          const tags = parsed.metadata.tags
          const revision = this.digest(raw)
          const row: NoteRow = {
            id, location_id: directory.locationId, relative_path: entry.name, title, tags_json: JSON.stringify(tags),
            created_at: Date.parse(parsed.metadata.created) || info.birthtimeMs || info.mtimeMs, updated_at: Date.parse(parsed.metadata.updated) || info.mtimeMs,
            revision, size_bytes: info.size, mtime_ms: info.mtimeMs, ctime_ms: info.ctimeMs, available: 1,
          }
          if (prior?.revision === revision) {
            this.upsertIndex(row, parsed.content)
            result.unchanged++
          } else {
            const wasNew = !prior
            this.upsertIndex(row, parsed.content)
            wasNew ? result.added++ : result.updated++
          }
          result.discovered++
        } catch {
          database.prepare('UPDATE native_notes SET available=0 WHERE location_id=? AND relative_path=?').run(directory.locationId, entry.name)
          result.skipped++
        }
      }
      // Only reconcile stale rows after successfully listing this available folder.
      const known = database.prepare('SELECT id,relative_path FROM native_notes WHERE location_id=?').all(directory.locationId) as Array<{ id: string; relative_path: string }>
      const remove = database.transaction((ids: string[]) => {
        for (const id of ids) {
          database.prepare('DELETE FROM native_notes_fts WHERE note_id=?').run(id)
          database.prepare('DELETE FROM native_notes_tags WHERE note_id=?').run(id)
          database.prepare('DELETE FROM native_notes WHERE id=?').run(id)
        }
      })
      remove(known.filter((row) => !scannedPaths.has(row.relative_path)).map((row) => row.id))
    }
    result.completedAt = Date.now()
    this.lastScan = result
    return result
  }

  async resetForTests() { this.databaseConnection?.close(); this.databaseConnection = null; this.lastScan = null; this.scanning = null }
}

export const nativeNotes = new NativeNotesService()
