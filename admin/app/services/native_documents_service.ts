import { constants } from 'node:fs'
import { access, lstat, open, readdir, realpath, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { extname, join, relative, isAbsolute, sep, dirname } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import Database from 'better-sqlite3'
import { load as loadXml } from 'cheerio'
import { paths } from '#config/runtime'
import { storageLocations, type CategoryDirectory } from '#services/storage_locations'
import { assignedLocations } from '#services/library_assignments'

const MiB = 1024 ** 2
const MAX_ENTRIES = 20_000
const MAX_CENTRAL_DIRECTORY = 16 * MiB
const MAX_EPUB_ENTRY = 128 * MiB
const MAX_EPUB_TOTAL = 512 * MiB
const MAX_METADATA_ENTRY = 2 * MiB
const MAX_COVER = 5 * MiB
const MAX_SCAN_FILES = 50_000
const EXTENSIONS = new Set(['.pdf', '.epub'])

type DocumentCategory = 'books' | 'documents'
type DocumentRecord = {
  id: string; category: DocumentCategory; location_id: string; relative_path: string
  filename: string; format: 'pdf' | 'epub'; size_bytes: number; mtime_ms: number; title: string; author: string | null
  page_count: number | null; cover_type: string | null; cover_blob: Buffer | null; available: number; updated_at: number
}
type ReadingState = {
  document_id: string; source_size_bytes: number; source_mtime_ms: number; pdf_page: number | null
  pdf_page_count: number | null; epub_locator: string | null; progress: number; last_opened_ms: number
  thumbnail_type: string | null; thumbnail_blob: Buffer | null
}
type StorageLike = { snapshot: () => Promise<{ directories: CategoryDirectory[] }> }
type ZipEntry = { name: string; method: number; compressed: number; size: number; localOffset: number; crc: number }
export type DocumentScan = { discovered: number; added: number; updated: number; unchanged: number; skipped: number; inaccessibleCount: number; inaccessible: Array<{ path: string; reason: string }>; completedAt: number }

function inside(parent: string, child: string) {
  const rel = relative(parent, child)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

function safeRelativePath(value: string) {
  if (!value || value.includes('\\') || value.includes('\0') || value.startsWith('/') || /^[A-Za-z]:/.test(value)) return false
  return value.split('/').every((segment) => segment.length > 0 && segment !== '.' && segment !== '..')
}

function crc32(bytes: Buffer) {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}

function xmlText(xml: string, localName: string) {
  const expression = new RegExp(`<(?:(?:[\\w.-]+):)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:(?:[\\w.-]+):)?${localName}\\s*>`, 'i')
  const raw = xml.match(expression)?.[1]?.replace(/<[^>]*>/g, '').trim()
  if (!raw) return null
  return raw.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_whole, entity: string) => {
    if (entity.startsWith('#x')) return String.fromCodePoint(Number.parseInt(entity.slice(2), 16))
    if (entity.startsWith('#')) return String.fromCodePoint(Number.parseInt(entity.slice(1), 10))
    return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[entity.toLowerCase()] ?? ''
  }).slice(0, 500)
}

function xmlAttributes(tag: string) {
  const attributes: Record<string, string> = {}
  for (const match of tag.matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/gs)) attributes[match[1].toLowerCase()] = match[3]
  return attributes
}

function safeArchiveHref(baseEntry: string, href: string) {
  if (!href || href.startsWith('//') || /^[a-z][a-z\d+.-]*:/i.test(href)) return null
  const noFragment = href.split('#', 1)[0].split('?', 1)[0]
  let decoded: string
  try { decoded = decodeURIComponent(noFragment) } catch { return null }
  if (decoded.includes('\\') || decoded.includes('\0') || decoded.startsWith('/')) return null
  const parts = dirname(baseEntry).split('/').filter(Boolean)
  for (const segment of decoded.split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..') { if (parts.length === 0) return null; parts.pop() }
    else parts.push(segment)
  }
  const result = parts.join('/')
  return safeRelativePath(result) ? result : null
}

async function readZipEntry(filePath: string, archive: ZipEntry[], name: string, outputLimit: number) {
  const entry = archive.find((item) => item.name === name)
  if (!entry || entry.size > outputLimit || entry.compressed > outputLimit || ![0, 8].includes(entry.method)) return null
  const file = await open(filePath, 'r')
  try {
    const header = Buffer.alloc(30)
    const readHeader = await file.read(header, 0, header.length, entry.localOffset)
    if (readHeader.bytesRead !== 30 || header.readUInt32LE(0) !== 0x04034b50) return null
    const nameLength = header.readUInt16LE(26)
    const extraLength = header.readUInt16LE(28)
    const dataStart = entry.localOffset + 30 + nameLength + extraLength
    const compressed = Buffer.alloc(entry.compressed)
    const readData = await file.read(compressed, 0, compressed.length, dataStart)
    if (readData.bytesRead !== compressed.length) return null
    const output = entry.method === 0 ? compressed : inflateRawSync(compressed, { maxOutputLength: outputLimit })
    if (output.length !== entry.size || crc32(output) !== entry.crc) return null
    return output
  } catch { return null }
  finally { await file.close() }
}

/** Reads the ZIP central directory and only the small EPUB metadata/cover entries. */
export async function inspectEpubArchive(filePath: string) {
  const file = await open(filePath, 'r')
  try {
    const info = await file.stat()
    if (info.size < 22) return null
    const tailLength = Math.min(info.size, 65_557)
    const tail = Buffer.alloc(tailLength)
    await file.read(tail, 0, tail.length, info.size - tail.length)
    let eocd = -1
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50 && i + 22 + tail.readUInt16LE(i + 20) === tail.length) { eocd = i; break }
    }
    if (eocd < 0) return null
    const disk = tail.readUInt16LE(eocd + 4)
    const directoryDisk = tail.readUInt16LE(eocd + 6)
    const count = tail.readUInt16LE(eocd + 10)
    const directorySize = tail.readUInt32LE(eocd + 12)
    const directoryOffset = tail.readUInt32LE(eocd + 16)
    if (disk || directoryDisk || count === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff || count > MAX_ENTRIES || directorySize > MAX_CENTRAL_DIRECTORY || directoryOffset + directorySize > info.size) return null
    const bytes = Buffer.alloc(directorySize)
    const read = await file.read(bytes, 0, bytes.length, directoryOffset)
    if (read.bytesRead !== bytes.length) return null
    const textDecoder = new TextDecoder('utf-8', { fatal: false })
    const legacyDecoder = new TextDecoder('windows-1252')
    const entries: ZipEntry[] = []
    let offset = 0
    let totalSize = 0
    for (let n = 0; n < count; n++) {
      if (offset + 46 > bytes.length || bytes.readUInt32LE(offset) !== 0x02014b50) return null
      const flags = bytes.readUInt16LE(offset + 8)
      const method = bytes.readUInt16LE(offset + 10)
      const crc = bytes.readUInt32LE(offset + 16)
      const compressed = bytes.readUInt32LE(offset + 20)
      const size = bytes.readUInt32LE(offset + 24)
      const nameLength = bytes.readUInt16LE(offset + 28)
      const extraLength = bytes.readUInt16LE(offset + 30)
      const commentLength = bytes.readUInt16LE(offset + 32)
      const localOffset = bytes.readUInt32LE(offset + 42)
      const end = offset + 46 + nameLength + extraLength + commentLength
      if (end > bytes.length || size === 0xffffffff || compressed === 0xffffffff || localOffset === 0xffffffff || (flags & 1) !== 0 || ![0, 8].includes(method)) return null
      const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameLength)
      const name = (flags & 0x800 ? textDecoder : legacyDecoder).decode(nameBytes)
      if (!safeRelativePath(name.replace(/\/$/, '')) && !name.endsWith('/')) return null
      if (name.includes('..') && name.split('/').includes('..')) return null
      totalSize += size
      if (size > MAX_EPUB_ENTRY || totalSize > MAX_EPUB_TOTAL) return null
      if (!name.endsWith('/')) entries.push({ name, method, compressed, size, localOffset, crc })
      offset = end
    }
    const container = await readZipEntry(filePath, entries, 'META-INF/container.xml', MAX_METADATA_ENTRY)
    if (!container) return null
    const containerXml = container.toString('utf8')
    if (/<!DOCTYPE|<!ENTITY/i.test(containerXml)) return null
    const opfPath = containerXml.match(/<rootfile\b[^>]*\bfull-path\s*=\s*(["'])(.*?)\1/i)?.[2]
    if (!opfPath || !safeRelativePath(opfPath)) return null
    const opf = await readZipEntry(filePath, entries, opfPath, MAX_METADATA_ENTRY)
    if (!opf) return null
    const opfXml = opf.toString('utf8')
    if (/<!DOCTYPE|<!ENTITY/i.test(opfXml)) return null
    const title = xmlText(opfXml, 'title')
    const author = xmlText(opfXml, 'creator')
    const items = [...opfXml.matchAll(/<item\b[^>]*>/gi)].map((match) => xmlAttributes(match[0]))
    const coverItem = items.find((item) => (item.properties ?? '').split(/\s+/).includes('cover-image'))
    const legacyCoverId = opfXml.match(/<meta\b[^>]*\bname\s*=\s*(["'])cover\1[^>]*\bcontent\s*=\s*(["'])(.*?)\2/i)?.[3]
    const legacyCover = items.find((item) => item.id === legacyCoverId)
    const cover = coverItem ?? legacyCover
    if (!cover?.href) return { title, author, cover: null as Buffer | null, coverType: null as string | null }
    const coverPath = safeArchiveHref(opfPath, cover.href)
    const imageEntry = coverPath ? entries.find((entry) => entry.name === coverPath) : undefined
    const coverType = cover?.['media-type']?.toLowerCase()
    if (!imageEntry || imageEntry.size > MAX_COVER || !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'].includes(coverType ?? '')) return { title, author, cover: null as Buffer | null, coverType: null as string | null }
    const image = await readZipEntry(filePath, entries, imageEntry.name, MAX_COVER)
    if (!image || !validImageSignature(image, coverType!)) return { title, author, cover: null as Buffer | null, coverType: null as string | null }
    const safeImage = coverType === 'image/svg+xml' ? safeSvg(image) : image
    if (!safeImage) return { title, author, cover: null as Buffer | null, coverType: null as string | null }
    return { title, author, cover: safeImage, coverType }
  } catch { return null }
  finally { await file.close() }
}

function validImageSignature(bytes: Buffer, type: string) {
  if (type === 'image/png') return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  if (type === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (type === 'image/gif') return bytes.subarray(0, 6).toString('ascii').startsWith('GIF8')
  if (type === 'image/svg+xml') return /^\s*(?:<\?xml[^>]*>\s*)?<svg\b/i.test(bytes.toString('utf8', 0, Math.min(bytes.length, 2048)))
  return type === 'image/webp' && bytes.length >= 12 && bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP'
}

function safeSvg(bytes: Buffer) {
  const text = bytes.toString('utf8')
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) return null
  try {
    const $ = loadXml(text, { xml: { xmlMode: true, decodeEntities: true } })
    const svg = $('svg').first()
    if (!svg.length) return null
    $('script, foreignObject, iframe, object, embed, audio, video').remove()
    $('*').each((_index, element) => {
      if (element.type !== 'tag') return
      for (const [name, value] of Object.entries(element.attribs)) {
        const key = name.toLowerCase()
        if (key.startsWith('on')) { $(element).removeAttr(name); continue }
        if (key === 'href' || key.endsWith(':href')) {
          if (!value.startsWith('#')) $(element).removeAttr(name)
        } else if (/url\((?!\s*['\"]?#)/i.test(value) || /^\s*(?:javascript|vbscript|data):/i.test(value)) $(element).removeAttr(name)
      }
    })
    return Buffer.from($.xml(svg), 'utf8')
  } catch { return null }
}

function titleFromName(filename: string) { return filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || filename }

export class NativeDocumentsService {
  private databaseConnection: Database.Database | null = null
  private scanning: Promise<DocumentScan> | null = null
  private lastScan: DocumentScan | null = null
  private scanSequence = 0

  constructor(private readonly databasePath = paths.database, private readonly locations: StorageLike = storageLocations) {}

  private database() {
    if (this.databaseConnection) return this.databaseConnection
    const database = new Database(this.databasePath, { timeout: 5000 })
    database.pragma('journal_mode = WAL')
    database.exec(`CREATE TABLE IF NOT EXISTS native_documents (
      id TEXT PRIMARY KEY, category TEXT NOT NULL, location_id TEXT NOT NULL, relative_path TEXT NOT NULL,
      filename TEXT NOT NULL, format TEXT NOT NULL, size_bytes INTEGER NOT NULL, mtime_ms INTEGER NOT NULL,
      title TEXT NOT NULL, author TEXT, page_count INTEGER, cover_type TEXT, cover_blob BLOB,
      available INTEGER NOT NULL DEFAULT 1, source_missing INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, last_seen_scan INTEGER NOT NULL DEFAULT 0,
      UNIQUE(category, location_id, relative_path)
    );
    CREATE INDEX IF NOT EXISTS native_documents_title_idx ON native_documents(title COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS native_documents_location_idx ON native_documents(category, location_id, available);
    CREATE INDEX IF NOT EXISTS native_documents_format_idx ON native_documents(format);`)
    const documentColumns = database.pragma('table_info(native_documents)') as Array<{ name: string }>
    if (!documentColumns.some((column) => column.name === 'source_missing')) {
      database.exec('ALTER TABLE native_documents ADD COLUMN source_missing INTEGER NOT NULL DEFAULT 0')
    }
    if (!documentColumns.some((column) => column.name === 'created_at')) {
      database.exec('ALTER TABLE native_documents ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0')
      database.exec('UPDATE native_documents SET created_at=updated_at WHERE created_at=0')
    }
    database.exec(`CREATE TABLE IF NOT EXISTS native_document_reading_state (
      document_id TEXT PRIMARY KEY, source_size_bytes INTEGER NOT NULL, source_mtime_ms INTEGER NOT NULL,
      pdf_page INTEGER, pdf_page_count INTEGER, epub_locator TEXT, progress REAL NOT NULL DEFAULT 0,
      last_opened_ms INTEGER NOT NULL DEFAULT 0, thumbnail_type TEXT, thumbnail_blob BLOB
    );
    CREATE INDEX IF NOT EXISTS native_document_recent_idx ON native_document_reading_state(last_opened_ms DESC);`)
    this.databaseConnection = database
    return database
  }

  versions() {
    return {
      pdf: '6.5.438',
      epub: 'Foliate-js snapshot f2752fb8754f',
      pdfBytes: 10_701_318,
      epubBytes: 191_903,
      installed: true,
      openUrl: '/documents',
    }
  }

  async status() {
    const snapshot = await this.locations.snapshot()
    const directories = snapshot.directories.filter((item) => item.category === 'books' || item.category === 'documents')
    const documents = this.database().prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN available=1 THEN 1 ELSE 0 END) AS available FROM native_documents
      WHERE source_missing=0 AND (category || ':' || location_id) IN (SELECT value FROM json_each(@assignedLocations))`)
      .get({ assignedLocations: assignedLocations(directories.map((item) => `${item.category}:${item.locationId}`)) }) as { total: number; available: number | null }
    return { ...this.versions(), total: documents.total, available: documents.available ?? 0, directories: directories.map(({ category, locationId, label, state, readOnly }) => ({ category, locationId, label, state, readOnly })), lastScan: this.lastScan }
  }

  async library(query: { id?: string; search?: string; format?: string; category?: string; locationKey?: string; sort?: string; offset?: number; limit?: number } = {}) {
    const snapshot = await this.locations.snapshot()
    const dirs = new Map(snapshot.directories.filter((item) => item.category === 'books' || item.category === 'documents').map((item) => [`${item.category}:${item.locationId}`, item]))
    const filters: string[] = ["d.source_missing=0", "(d.category || ':' || d.location_id) IN (SELECT value FROM json_each(@assignedLocations))"]
    const params: Record<string, unknown> = { assignedLocations: assignedLocations(dirs.keys()) }
    if (query.id) {
      if (/^[a-f0-9]{40}$/.test(query.id)) { filters.push('d.id=@id'); params.id = query.id }
      else filters.push('1=0')
    }
    if (query.search?.trim()) { filters.push('(d.title LIKE @search OR d.author LIKE @search OR d.filename LIKE @search)'); params.search = `%${query.search.trim().slice(0, 150)}%` }
    if (query.format === 'pdf' || query.format === 'epub') { filters.push('d.format=@format'); params.format = query.format }
    if (query.category === 'books' || query.category === 'documents') { filters.push('d.category=@category'); params.category = query.category }
    const location = typeof query.locationKey === 'string' && /^(books|documents):[A-Za-z0-9._-]{1,128}$/.test(query.locationKey) ? query.locationKey.split(':') : null
    if (location) { filters.push('d.category=@locationCategory AND d.location_id=@locationId'); params.locationCategory = location[0]; params.locationId = location[1] }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : ''
    const offset = Math.max(0, Math.trunc(query.offset ?? 0))
    const limit = Math.max(1, Math.min(200, Math.trunc(query.limit ?? 100)))
    const database = this.database()
    const sort = query.sort
    const order = sort === 'author' ? 'COALESCE(d.author, d.title) COLLATE NOCASE, d.title COLLATE NOCASE'
      : sort === 'recently-added' ? 'd.created_at DESC, d.title COLLATE NOCASE'
        : sort === 'recently-opened' ? 'COALESCE(s.last_opened_ms, 0) DESC, d.title COLLATE NOCASE'
          : sort === 'size' ? 'd.size_bytes DESC, d.title COLLATE NOCASE' : 'd.title COLLATE NOCASE, d.filename COLLATE NOCASE'
    const total = (database.prepare(`SELECT COUNT(*) AS total FROM native_documents d ${where}`).get(params) as { total: number }).total
    const rows = database.prepare(`SELECT d.*, s.pdf_page, s.pdf_page_count, s.epub_locator, s.progress AS reading_progress, s.last_opened_ms, s.thumbnail_type, s.thumbnail_blob
      FROM native_documents d LEFT JOIN native_document_reading_state s ON s.document_id=d.id ${where}
      ORDER BY ${order} LIMIT @limit OFFSET @offset`).all({ ...params, limit, offset }) as Array<DocumentRecord & Partial<ReadingState> & { reading_progress: number | null; last_opened_ms: number | null }>
    const items = rows.map((row) => {
      const source = dirs.get(`${row.category}:${row.location_id}`)
      const available = row.available === 1 && source?.state === 'available'
      return { id: row.id, category: row.category, locationId: row.location_id, locationLabel: source?.label ?? 'Configured storage unavailable', relativePath: row.relative_path, filename: row.filename, format: row.format, sizeBytes: row.size_bytes, modifiedAt: row.mtime_ms, title: row.title, author: row.author, pageCount: row.page_count, hasCover: Boolean(row.cover_blob), available, unavailableReason: available ? null : source?.state === 'disconnected' ? 'Storage is disconnected. Reconnect it in Settings → Storage and refresh the library.' : source?.state === 'unavailable' ? 'Storage is unavailable or read-only access was denied. Check Settings → Storage.' : 'Refresh the library after the configured storage is accessible again.', readingState: { pdfPage: row.pdf_page ?? null, pdfPageCount: row.pdf_page_count ?? null, epubLocator: row.epub_locator ?? null, progress: row.reading_progress ?? 0, lastOpened: row.last_opened_ms ?? 0 }, hasPdfThumbnail: row.format === 'pdf' && Boolean(row.thumbnail_blob) }
    })
    const locations = snapshot.directories.filter((item) => item.category === 'books' || item.category === 'documents').map(({ category, locationId, label, state, readOnly }) => ({ category, locationId, label, state, readOnly }))
    return { items, total, offset, limit, lastScan: this.lastScan, inaccessible: directoriesMissing(snapshot), locations, versions: this.versions() }
  }

  scan() {
    if (this.scanning) return Promise.reject(new Error('A document scan is already running.'))
    this.scanning = this.performScan().finally(() => { this.scanning = null })
    return this.scanning
  }

  private async performScan(): Promise<DocumentScan> {
    const snapshot = await this.locations.snapshot()
    const sources = snapshot.directories.filter((item) => item.category === 'books' || item.category === 'documents') as Array<CategoryDirectory & { category: DocumentCategory }>
    const diagnostics: DocumentScan = { discovered: 0, added: 0, updated: 0, unchanged: 0, skipped: 0, inaccessibleCount: 0, inaccessible: [], completedAt: Date.now() }
    const database = this.database()
    this.scanSequence = Math.max(Date.now(), this.scanSequence + 1)
    const scanId = this.scanSequence
    const upsert = database.prepare(`INSERT INTO native_documents(id,category,location_id,relative_path,filename,format,size_bytes,mtime_ms,title,author,page_count,cover_type,cover_blob,available,created_at,updated_at,last_seen_scan)
      VALUES(@id,@category,@location_id,@relative_path,@filename,@format,@size_bytes,@mtime_ms,@title,@author,@page_count,@cover_type,@cover_blob,1,@created_at,@updated_at,@last_seen_scan)
      ON CONFLICT(category,location_id,relative_path) DO UPDATE SET filename=excluded.filename,format=excluded.format,size_bytes=excluded.size_bytes,mtime_ms=excluded.mtime_ms,title=excluded.title,author=excluded.author,page_count=excluded.page_count,cover_type=excluded.cover_type,cover_blob=excluded.cover_blob,available=1,source_missing=0,updated_at=excluded.updated_at,last_seen_scan=excluded.last_seen_scan`)
    const find = database.prepare('SELECT id,size_bytes,mtime_ms,available,created_at FROM native_documents WHERE category=? AND location_id=? AND relative_path=?')
    for (const source of sources) {
      const inaccessible = (reason: string) => {
        diagnostics.inaccessibleCount++
        if (diagnostics.inaccessible.length < 100) diagnostics.inaccessible.push({ path: source.path, reason })
        database.prepare('UPDATE native_documents SET available=0 WHERE category=? AND location_id=?').run(source.category, source.locationId)
      }
      if (source.state !== 'available') { inaccessible(source.state === 'disconnected' ? 'Configured storage is disconnected.' : 'Configured storage directory is inaccessible.'); continue }
      let root: string
      try {
        root = await realpath(source.path)
        const info = await stat(root)
        if (!info.isDirectory()) throw new Error('not a directory')
        await access(root, constants.R_OK)
      } catch { inaccessible('Configured storage directory cannot be read. Review Settings → Storage and reconnect removable media if needed.'); continue }
      let seen = 0
      let scanIncomplete = false
      const walk = async (directory: string, depth: number): Promise<void> => {
        if (depth > 32 || diagnostics.discovered + diagnostics.skipped >= MAX_SCAN_FILES) { diagnostics.skipped++; scanIncomplete = true; return }
        let entries
        try { entries = await readdir(directory, { withFileTypes: true }) }
        catch { diagnostics.inaccessibleCount++; scanIncomplete = true; if (diagnostics.inaccessible.length < 100) diagnostics.inaccessible.push({ path: directory, reason: 'A folder could not be read; its descendants were not scanned.' }); return }
        for (const entry of entries) {
          if (++seen > MAX_SCAN_FILES) { diagnostics.skipped++; scanIncomplete = true; return }
          const absolute = join(directory, entry.name)
          if (entry.isSymbolicLink()) { diagnostics.skipped++; continue }
          if (entry.isDirectory()) { await walk(absolute, depth + 1); continue }
          if (!entry.isFile() || !EXTENSIONS.has(extname(entry.name).toLowerCase())) { diagnostics.skipped++; continue }
          const relativePath = relative(root, absolute).split(sep).join('/')
          if (!safeRelativePath(relativePath)) { diagnostics.skipped++; continue }
          try {
            const link = await lstat(absolute)
            const canonical = await realpath(absolute)
            const info = await stat(canonical)
            if (!link.isFile() || link.isSymbolicLink() || !info.isFile() || !inside(root, canonical)) { diagnostics.skipped++; continue }
            const id = createHash('sha256').update(`${source.category}\0${source.locationId}\0${relativePath}`).digest('hex').slice(0, 40)
            const previous = find.get(source.category, source.locationId, relativePath) as { id: string; size_bytes: number; mtime_ms: number; available: number; created_at: number } | undefined
            if (previous?.size_bytes === info.size && previous.mtime_ms === Math.trunc(info.mtimeMs)) {
              database.prepare('UPDATE native_documents SET available=1,source_missing=0,updated_at=?,last_seen_scan=? WHERE id=?').run(Date.now(), scanId, id)
              diagnostics.unchanged++; diagnostics.discovered++; continue
            }
            const format = extname(entry.name).toLowerCase() === '.pdf' ? 'pdf' : 'epub'
            const epub = format === 'epub' ? await inspectEpubArchive(canonical) : null
            if (format === 'epub' && !epub) {
              scanIncomplete = true
              diagnostics.skipped++
              diagnostics.inaccessibleCount++
              if (diagnostics.inaccessible.length < 100) diagnostics.inaccessible.push({ path: relativePath, reason: 'The EPUB archive is malformed, uses an unsupported ZIP feature, or exceeds the safe inspection limits; it was skipped.' })
              continue
            }
            if (previous) database.prepare('DELETE FROM native_document_reading_state WHERE document_id=?').run(previous.id)
            const metadata = epub ?? { title: null, author: null, cover: null, coverType: null }
            upsert.run({ id, category: source.category, location_id: source.locationId, relative_path: relativePath, filename: entry.name, format, size_bytes: info.size, mtime_ms: Math.trunc(info.mtimeMs), title: metadata.title?.trim() || titleFromName(entry.name), author: metadata.author?.trim() || null, page_count: null, cover_type: metadata.coverType, cover_blob: metadata.cover, created_at: previous?.created_at || Date.now(), updated_at: Date.now(), last_seen_scan: scanId })
            diagnostics.discovered++
            if (previous) diagnostics.updated++; else diagnostics.added++
          } catch {
            scanIncomplete = true
            diagnostics.skipped++
            diagnostics.inaccessibleCount++
            if (diagnostics.inaccessible.length < 100) diagnostics.inaccessible.push({ path: relativePath, reason: 'File could not be inspected safely; it was skipped.' })
          }
        }
      }
      await walk(root, 0)
      if (seen <= MAX_SCAN_FILES && !scanIncomplete) {
        database.prepare('UPDATE native_documents SET available=0,source_missing=1 WHERE category=? AND location_id=? AND last_seen_scan<>?').run(source.category, source.locationId, scanId)
      }
    }
    diagnostics.completedAt = Date.now()
    this.lastScan = diagnostics
    return diagnostics
  }

  private async locate(id: string) {
    if (!/^[a-f0-9]{40}$/.test(id)) return null
    const record = this.database().prepare('SELECT * FROM native_documents WHERE id=?').get(id) as DocumentRecord | undefined
    if (!record) return null
    const snapshot = await this.locations.snapshot()
    const source = snapshot.directories.find((item) => item.category === record.category && item.locationId === record.location_id)
    if (!source || source.state !== 'available') return { unavailable: true as const, record, source }
    if (!safeRelativePath(record.relative_path)) return null
    let root: string
    let canonical: string
    try {
      root = await realpath(source.path)
      let current = root
      for (const segment of record.relative_path.split('/')) {
        current = join(current, segment)
        const part = await lstat(current)
        if (part.isSymbolicLink()) return null
      }
      canonical = await realpath(current)
      if (!inside(root, canonical)) return null
      const info = await stat(canonical)
      if (!info.isFile() || info.size !== record.size_bytes || Math.trunc(info.mtimeMs) !== record.mtime_ms) return { changed: true as const, record, source }
    } catch { return { unavailable: true as const, record, source } }
    return { record, source, file: canonical }
  }

  async file(id: string) { return this.locate(id) }

  private readingDocument(id: string) {
    if (!/^[a-f0-9]{40}$/.test(id)) return null
    return this.database().prepare('SELECT * FROM native_documents WHERE id=?').get(id) as DocumentRecord | undefined ?? null
  }

  async recordOpened(id: string) {
    const document = this.readingDocument(id)
    if (!document || document.available !== 1) return null
    const database = this.database()
    const previous = database.prepare('SELECT * FROM native_document_reading_state WHERE document_id=?').get(id) as ReadingState | undefined
    if (previous && (previous.source_size_bytes !== document.size_bytes || previous.source_mtime_ms !== document.mtime_ms)) database.prepare('DELETE FROM native_document_reading_state WHERE document_id=?').run(id)
    database.prepare(`INSERT INTO native_document_reading_state(document_id,source_size_bytes,source_mtime_ms,last_opened_ms)
      VALUES(?,?,?,?) ON CONFLICT(document_id) DO UPDATE SET last_opened_ms=excluded.last_opened_ms`).run(id, document.size_bytes, document.mtime_ms, Date.now())
    return database.prepare('SELECT pdf_page AS pdfPage,pdf_page_count AS pdfPageCount,epub_locator AS epubLocator,progress,last_opened_ms AS lastOpened FROM native_document_reading_state WHERE document_id=?').get(id)
  }

  async savePosition(id: string, state: { pdfPage?: number; pdfPageCount?: number; epubLocator?: string | null; progress: number }) {
    const document = this.readingDocument(id)
    if (!document || document.available !== 1) return false
    if (!Number.isFinite(state.progress) || state.progress < 0 || state.progress > 1) return false
    if (document.format === 'pdf' && (!Number.isInteger(state.pdfPage) || (state.pdfPage ?? 0) < 1 || !Number.isInteger(state.pdfPageCount) || (state.pdfPageCount ?? 0) < 1 || (state.pdfPage ?? 0) > (state.pdfPageCount ?? 0))) return false
    if (document.format === 'epub' && (typeof state.epubLocator !== 'string' || state.epubLocator.length > 2048)) return false
    const database = this.database()
    database.prepare(`INSERT INTO native_document_reading_state(document_id,source_size_bytes,source_mtime_ms,pdf_page,pdf_page_count,epub_locator,progress,last_opened_ms)
      VALUES(@id,@size,@mtime,@page,@pageCount,@locator,@progress,@lastOpened)
      ON CONFLICT(document_id) DO UPDATE SET pdf_page=excluded.pdf_page,pdf_page_count=excluded.pdf_page_count,epub_locator=excluded.epub_locator,progress=excluded.progress,last_opened_ms=excluded.last_opened_ms`)
      .run({ id, size: document.size_bytes, mtime: document.mtime_ms, page: document.format === 'pdf' ? state.pdfPage : null, pageCount: document.format === 'pdf' ? state.pdfPageCount : null, locator: document.format === 'epub' ? state.epubLocator : null, progress: state.progress, lastOpened: Date.now() })
    return true
  }

  async clearPosition(id: string) {
    const document = this.readingDocument(id)
    if (!document) return false
    this.database().prepare(`UPDATE native_document_reading_state SET pdf_page=NULL,pdf_page_count=NULL,epub_locator=NULL,progress=0,last_opened_ms=0 WHERE document_id=?`).run(id)
    return true
  }

  async savePdfThumbnail(id: string, type: string, bytes: Buffer) {
    const document = this.readingDocument(id)
    if (!document || document.format !== 'pdf' || document.available !== 1 || bytes.length > 256 * 1024) return false
    const valid = type === 'image/webp' && bytes.length > 12 && bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP'
      || type === 'image/jpeg' && bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    if (!valid) return false
    this.database().prepare(`INSERT INTO native_document_reading_state(document_id,source_size_bytes,source_mtime_ms,thumbnail_type,thumbnail_blob)
      VALUES(?,?,?,?,?) ON CONFLICT(document_id) DO UPDATE SET thumbnail_type=excluded.thumbnail_type,thumbnail_blob=excluded.thumbnail_blob`)
      .run(id, document.size_bytes, document.mtime_ms, type, bytes)
    return true
  }

  async pdfThumbnail(id: string) {
    if (!/^[a-f0-9]{40}$/.test(id)) return null
    return this.database().prepare('SELECT thumbnail_type AS type,thumbnail_blob AS bytes FROM native_document_reading_state WHERE document_id=?').get(id) as { type: string; bytes: Buffer } | undefined ?? null
  }

  async recent(limit = 6) {
    return this.library({ sort: 'recently-opened', limit: Math.min(12, Math.max(1, limit)) }).then(({ items }) => items.filter((item) => item.readingState.lastOpened > 0))
  }

  async cover(id: string) {
    if (!/^[a-f0-9]{40}$/.test(id)) return null
    return this.database().prepare('SELECT cover_type AS type, cover_blob AS bytes FROM native_documents WHERE id=?').get(id) as { type: string; bytes: Buffer } | undefined ?? null
  }

  async resetForTests() { this.databaseConnection?.close(); this.databaseConnection = null }
}

function directoriesMissing(snapshot: { directories: CategoryDirectory[] }) {
  return snapshot.directories.filter((item) => (item.category === 'books' || item.category === 'documents') && item.state !== 'available').map(({ category, label, state }) => ({ category, label, state }))
}

export const nativeDocuments = new NativeDocumentsService()
