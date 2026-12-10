import { createHash, randomUUID } from 'node:crypto'
import { constants, createReadStream, createWriteStream, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync } from 'node:fs'
import { access, lstat, mkdir, mkdtemp, open, readdir, realpath, rename, rm, stat } from 'node:fs/promises'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path'
import { execFile as execFileCallback } from 'node:child_process'
import { promisify } from 'node:util'
import Database from 'better-sqlite3'
import { paths } from '#config/runtime'
import { nativeCopyparty } from '#services/native_copyparty_service'
import { storageLocations } from '#services/storage_locations'
import { doResumableDownload } from '../utils/downloads.js'

const execFile = promisify(execFileCallback)
const MiB = 1024 ** 2
const archiveLimit = 400 * MiB
const installedLimit = 550 * MiB
const maximumFiles = 1000
const segmentPattern = /^[A-Za-z0-9._ -]{1,180}$/
const romSegmentPattern = /^[^/\\\x00-\x1f\x7f]{1,240}$/u
const releaseDirectory = /^release-[A-Za-z0-9]{6}$/
const emulatorJSArchive = {
  version: '4.2.3',
  sha256: '07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b',
  url: 'https://cdn.emulatorjs.org/releases/4.2.3.7z',
}

export const emulatorJSRelease = emulatorJSArchive
export const emulatorJSCores = {
  nes: ['nes', 'fds', 'unif', 'unf'],
  snes: ['smc', 'sfc', 'swc', 'fig', 'bs', 'st'],
  segaMD: ['md', 'mdx', 'smd', 'gen', 'sms', 'gg', 'sg', '68k', 'sgd', 'bin', 'cue', 'iso', 'chd', 'm3u'],
  gb: ['gb', 'gbc', 'dmg'],
  gba: ['gba'],
} as const

export const libretroThumbnailRepositories: Record<string, string> = {
  nes: 'Nintendo_-_Nintendo_Entertainment_System',
  snes: 'Nintendo_-_Super_Nintendo_Entertainment_System',
  segaMD: 'Sega_-_Mega_Drive_-_Genesis',
  gb: 'Nintendo_-_Game_Boy',
  gbc: 'Nintendo_-_Game_Boy_Color',
  gba: 'Nintendo_-_Game_Boy_Advance',
}

const artworkLimit = 12 * MiB
const artworkConcurrency = 3
const artworkIndexCache = new Map<string, { commit: string; files: string[]; expiresAt: number }>()

type ArtworkJob = {
  id: string; state: 'running' | 'cancelling' | 'complete' | 'cancelled' | 'failed'
  scope: 'all' | 'console' | 'game' | 'retry'; console: string | null; replace: boolean
  total: number; processed: number; matched: number; unmatched: number; skipped: number; failed: number
  currentTitle: string | null; failedGameIds: string[]; error: string | null
}

export type ArtworkDownloadRequest = { scope: 'all' | 'console' | 'game' | 'retry'; console?: string; gameId?: string; replace?: boolean }

type Installation = { version: string; directory: string; archiveSha256: string }
export type Rom = { id: string; path: string; name: string; title: string; size: number; core: string; console: string; extension: string; locationId: string; locationLabel: string; artworkPath: string | null; favorite: boolean; lastPlayedAt: number | null; available: boolean }
type LibraryRow = { id: string; relative_path: string; filename: string; title: string; console: string; size_bytes: number; core: string; extension: string; location_id: string; artwork_path: string | null; artwork_source_url?: string | null; favorite: number; last_played_at: number | null; available: number }
type LibraryQuery = { search?: string; console?: string; locationId?: string; view?: 'all' | 'favorites' | 'recent'; sort?: 'title' | 'recent'; offset?: number; limit?: number }
type StorageLike = Pick<typeof storageLocations, 'directories' | 'snapshot'>
type ScanDiagnostics = { discovered: number; skipped: number; inaccessibleCount: number; inaccessible: Array<{ path: string; reason: string }> }

export class EmulatorJSError extends Error {}

function inside(parent: string, candidate: string) {
  const rel = relative(parent, candidate)
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))
}

async function hashFile(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

function coreForExtension(extension: string): string | null {
  const ext = extension.toLowerCase().replace(/^\./, '')
  for (const [core, extensions] of Object.entries(emulatorJSCores)) {
    if ((extensions as readonly string[]).includes(ext)) return core
  }
  // .bin is ambiguous; let users select a supported system in the player.
  return ext === 'bin' ? 'segaMD' : null
}

type ArtworkIdentity = { base: string; tags: string[]; region: string | null }
const artworkRegions: Record<string, string> = { u: 'usa', usa: 'usa', us: 'usa', e: 'europe', eur: 'europe', europe: 'europe', j: 'japan', jp: 'japan', japan: 'japan', w: 'world', world: 'world', pal: 'europe', ntsc: 'usa' }

function artworkIdentity(filename: string): ArtworkIdentity {
  const withoutExtension = basename(filename).replace(/\.(?:png|jpe?g|webp|smc|sfc|swc|fig|bs|st|bin|gen|md|smd|gba|gbc|gb|nes)$/i, '')
  const tags = [...withoutExtension.matchAll(/[([]([^\])]+)[\])]/g)].map((match) => match[1].trim().toLowerCase())
  let base = withoutExtension.replace(/[([][^\])]+[\])]/g, ' ').replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim()
  base = base.replace(/^(the|a|an)\s+(.+)$/i, (_match, article: string, title: string) => `${title}, ${article}`)
  const normalize = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
  const region = tags.flatMap((tag) => tag.split(/[,&/\s]+/)).map((tag) => artworkRegions[tag]).find(Boolean) ?? null
  return { base: normalize(base), tags: tags.map(normalize).filter(Boolean), region }
}

/** Resolve exact No-Intro name/region first; refuse ambiguous regional or punctuation-only matches. */
export function matchLibretroArtwork(romFilename: string, thumbnailNames: string[]): string | null {
  const rom = artworkIdentity(romFilename)
  if (!rom.base) return null
  const candidates = thumbnailNames.filter((name) => artworkIdentity(name).base === rom.base)
  if (!candidates.length) return null
  const exact = candidates.filter((name) => basename(name).replace(/\.png$/i, '').toLocaleLowerCase() === basename(romFilename).replace(/\.[^.]+$/, '').toLocaleLowerCase())
  if (exact.length === 1) return exact[0]
  const ranked = candidates.map((name) => {
    const candidate = artworkIdentity(name)
    let score = 0
    if (rom.region && candidate.region === rom.region) score += 100
    else if (rom.region && candidate.region && candidate.region !== rom.region) score -= 25
    for (const tag of rom.tags) if (candidate.tags.includes(tag)) score += 20
    const revision = (tags: string[]) => tags.find((tag) => /^(?:rev|revision)\s*[a-z0-9.]*$/.test(tag)) ?? null
    if (revision(rom.tags) && revision(rom.tags) === revision(candidate.tags)) score += 10
    return { name, score }
  }).sort((a, b) => b.score - a.score)
  if (ranked.length > 1 && ranked[0].score === ranked[1].score) return null
  return ranked[0].name
}

type ArtworkIndex = { commit: string; files: string[] }
type ArtworkProvider = {
  index(console: string, signal: AbortSignal): Promise<ArtworkIndex>
  download(console: string, commit: string, name: string, destination: string, signal: AbortSignal): Promise<void>
}

async function thumbnailIndex(console: string, signal: AbortSignal) {
  const repo = libretroThumbnailRepositories[console]
  if (!repo) throw new EmulatorJSError(`No Libretro box-art catalog is configured for ${console}.`)
  const cached = artworkIndexCache.get(repo)
  if (cached && cached.expiresAt > Date.now()) return cached
  const request = (url: string) => fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]), headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NOMAD-Retro-Artwork/1.0' }, redirect: 'error' })
  const commitResponse = await request(`https://api.github.com/repos/libretro-thumbnails/${repo}/commits?per_page=1`)
  if (!commitResponse.ok) throw new EmulatorJSError(`Libretro ${console} artwork index could not be loaded (HTTP ${commitResponse.status}).`)
  const commits = await commitResponse.json() as Array<{ sha?: string }>
  const commit = commits[0]?.sha
  if (!commit || !/^[a-f0-9]{40}$/i.test(commit)) throw new EmulatorJSError(`Libretro ${console} returned an invalid artwork revision.`)
  const listingResponse = await request(`https://api.github.com/repos/libretro-thumbnails/${repo}/git/trees/${commit}?recursive=1`)
  if (!listingResponse.ok) throw new EmulatorJSError(`Libretro ${console} box-art index could not be loaded (HTTP ${listingResponse.status}).`)
  const listing = await listingResponse.json() as { truncated?: boolean; tree?: Array<{ path?: string; type?: string }> }
  if (!Array.isArray(listing.tree) || listing.truncated) throw new EmulatorJSError(`Libretro ${console} returned an incomplete box-art index; no uncertain matches were downloaded.`)
  const files = listing.tree.filter((item) => item.type === 'blob' && typeof item.path === 'string' && /^Named_Boxarts\/[^/]+\.png$/i.test(item.path)).map((item) => item.path!.slice('Named_Boxarts/'.length))
  const index = { commit, files, expiresAt: Date.now() + 6 * 60 * 60_000 }
  artworkIndexCache.set(repo, index)
  return index
}

const libretroArtworkProvider: ArtworkProvider = {
  index: async (console, signal) => {
    const index = await thumbnailIndex(console, signal)
    return { commit: index.commit, files: index.files }
  },
  async download(console, commit, name, destination, signal) {
    const repo = libretroThumbnailRepositories[console]
    if (!repo || !/^[a-f0-9]{40}$/i.test(commit) || basename(name) !== name || !/^[^/\\\x00-\x1f]{1,240}\.png$/i.test(name)) throw new EmulatorJSError('The artwork source returned an unsafe image path.')
    const url = `https://raw.githubusercontent.com/libretro-thumbnails/${repo}/${commit}/Named_Boxarts/${encodeURIComponent(name)}`
    const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]), headers: { Accept: 'image/png', 'User-Agent': 'NOMAD-Retro-Artwork/1.0' }, redirect: 'error' })
    if (!response.ok) throw new EmulatorJSError(`Artwork download failed (HTTP ${response.status}).`)
    if (!/^image\/png(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) throw new EmulatorJSError('The artwork source did not return a PNG image.')
    const length = Number(response.headers.get('content-length') ?? 0)
    if (length > artworkLimit) throw new EmulatorJSError('The artwork image exceeds the 12 MiB safety limit.')
    if (!response.body) throw new EmulatorJSError('The artwork source returned an empty image.')
    let bytes = 0
    let prefix = Buffer.alloc(0)
    const guard = new Transform({ transform(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length
      if (bytes > artworkLimit) return callback(new EmulatorJSError('The artwork image exceeds the 12 MiB safety limit.'))
      if (prefix.length < 8) prefix = Buffer.concat([prefix, chunk.subarray(0, 8 - prefix.length)])
      callback(null, chunk)
    } })
    try {
      await pipeline(Readable.fromWeb(response.body as import('node:stream/web').ReadableStream), guard, createWriteStream(destination, { flags: 'wx', mode: 0o600 }), { signal })
      if (bytes < 16 || !prefix.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) throw new EmulatorJSError('The artwork file is not a valid PNG image.')
    } catch (error) { await rm(destination, { force: true }); throw error }
  },
}

export class NativeEmulatorJS {
  private readonly current: string
  private changing: Promise<unknown> | null = null
  private operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
  private libraryScannedAt = 0
  private libraryScanning: Promise<void> | null = null
  private libraryScanDiagnostics: ScanDiagnostics = { discovered: 0, skipped: 0, inaccessibleCount: 0, inaccessible: [] }
  private artworkJob: ArtworkJob | null = null
  private artworkAbort: AbortController | null = null
  private readonly libraryDb: Database.Database

  constructor(
    private readonly root = join(paths.data, 'emulatorjs'),
    private readonly release = emulatorJSArchive,
    private readonly download = doResumableDownload,
    private readonly extractor = 'bsdtar',
    private readonly locations: StorageLike = storageLocations,
    libraryDatabasePath = paths.database,
    private readonly artworkProvider: ArtworkProvider = libretroArtworkProvider
  ) {
    this.current = join(root, 'current.json')
    mkdirSync(dirname(libraryDatabasePath), { recursive: true })
    this.libraryDb = new Database(libraryDatabasePath, { timeout: 5000 })
    this.libraryDb.pragma('journal_mode = WAL')
    this.libraryDb.exec(`CREATE TABLE IF NOT EXISTS emulatorjs_library_games (
      id TEXT PRIMARY KEY, location_id TEXT NOT NULL, relative_path TEXT NOT NULL, filename TEXT NOT NULL,
      title TEXT NOT NULL, console TEXT NOT NULL, core TEXT NOT NULL, extension TEXT NOT NULL,
      size_bytes INTEGER NOT NULL, mtime_ms INTEGER NOT NULL, artwork_path TEXT, artwork_source_url TEXT, favorite INTEGER NOT NULL DEFAULT 0,
      last_played_at INTEGER, available INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL,
      UNIQUE(location_id, relative_path)
    );
    CREATE INDEX IF NOT EXISTS emulatorjs_library_title_idx ON emulatorjs_library_games(title COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS emulatorjs_library_console_idx ON emulatorjs_library_games(console, available);
    CREATE INDEX IF NOT EXISTS emulatorjs_library_recent_idx ON emulatorjs_library_games(last_played_at DESC);
    CREATE TABLE IF NOT EXISTS emulatorjs_library_preferences (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL);`)
    const columns = this.libraryDb.pragma('table_info(emulatorjs_library_games)') as Array<{ name: string }>
    if (!columns.some((column) => column.name === 'artwork_source_url')) this.libraryDb.exec('ALTER TABLE emulatorjs_library_games ADD COLUMN artwork_source_url TEXT')
  }

  private readInstallation(): Installation | null {
    let record: Installation
    try { record = JSON.parse(readFileSync(this.current, 'utf8')) as Installation }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error }
    if (!record || record.version !== this.release.version || !releaseDirectory.test(record.directory) || record.archiveSha256 !== this.release.sha256) {
      throw new EmulatorJSError('The EmulatorJS installation record is invalid. Reinstall the verified release.')
    }
    const entry = lstatSync(join(this.root, record.directory, 'data', 'loader.js'), { throwIfNoEntry: false })
    return entry?.isFile() && !entry.isSymbolicLink() ? record : null
  }

  installation() { return this.readInstallation() }

  async info() {
    const install = this.installation()
    const fileSharing = await nativeCopyparty.status()
    const romDirectories = await this.locations.directories('roms')
    return {
      version: install?.version ?? null,
      availableVersion: this.release.version,
      sha256: this.release.sha256,
      releaseUrl: this.release.url,
      openUrl: install ? '/retro-gaming' : null,
      storagePath: romDirectories.map((directory) => directory.path).join(', '),
      fileSharingInstalled: fileSharing.installed,
      fileSharingStatus: fileSharing.status,
      operation: this.operation,
    }
  }

  install(upload?: string) {
    return this.mutate(async () => {
      await this.stage(upload)
      this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
      return this.info()
    })
  }

  private async stage(upload?: string) {
    await mkdir(this.root, { recursive: true, mode: 0o700 })
    const stage = await mkdtemp(join(this.root, 'stage-'))
    try {
      this.operation = { phase: upload ? 'checking imported archive' : 'downloading official runtime', downloadedBytes: 0, totalBytes: 0 }
      const archive = upload ?? await this.download({
        url: this.release.url,
        filepath: join(stage, 'emulatorjs.7z'),
        maxBytes: archiveLimit,
        sha256: this.release.sha256,
        timeout: 30_000,
        allowedMimeTypes: ['application/octet-stream', 'application/x-7z-compressed'],
        signal: AbortSignal.timeout(15 * 60_000),
        onProgress: ({ downloadedBytes, totalBytes }) => {
          this.operation = { phase: 'downloading official runtime', downloadedBytes, totalBytes }
        },
      })
      const info = await stat(archive)
      if (!info.isFile() || info.size <= 0 || info.size > archiveLimit) throw new EmulatorJSError('Choose the official EmulatorJS 7z archive up to 400 MiB.')
      if (await hashFile(archive) !== this.release.sha256) throw new EmulatorJSError(`Archive SHA-256 does not match official EmulatorJS ${this.release.version}.`)

      // Accept only the pinned upstream archive. Validate the complete inventory before extraction.
      let inventory: string[]
      try {
        const result = await execFile(this.extractor, ['-tf', archive], { maxBuffer: 4 * MiB, timeout: 120_000 })
        inventory = result.stdout.split(/\r?\n/).filter(Boolean)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          throw new EmulatorJSError('A 7z extractor is required. Install the Termux libarchive package (bsdtar), then retry.')
        }
        throw new EmulatorJSError('The official EmulatorJS archive could not be read as a 7z file.')
      }
      if (inventory.length === 0 || inventory.length > maximumFiles || inventory.some((name) => {
        const normalized = name.replace(/\/$/, '')
        const segments = normalized.split('/')
        return name.startsWith('/') || name.includes('\\') || segments.some((part) => part === '.' || part === '..' || !segmentPattern.test(part))
      })) throw new EmulatorJSError('The EmulatorJS archive contains an unsafe or unexpected path.')

      this.operation = { phase: 'verifying release checksum and inventory', downloadedBytes: info.size, totalBytes: info.size }
      const tree = join(stage, 'release-tree')
      await mkdir(tree, { mode: 0o700 })
      this.operation = { phase: 'extracting local runtime', downloadedBytes: info.size, totalBytes: info.size }
      await execFile(this.extractor, ['-x', '-f', archive, '-C', tree, '--no-same-owner', '--no-same-permissions'], {
        maxBuffer: MiB, timeout: 10 * 60_000,
      }).catch((error) => {
        throw new EmulatorJSError(`The verified EmulatorJS archive could not be extracted${error instanceof Error ? `: ${error.message}` : ''}`)
      })

      let files = 0
      let expandedBytes = 0
      const visit = async (directory: string): Promise<void> => {
        for (const entry of await readdir(directory, { withFileTypes: true })) {
          files++
          if (files > maximumFiles) throw new EmulatorJSError('EmulatorJS contains too many files.')
          const path = join(directory, entry.name)
          const metadata = await lstat(path)
          if (metadata.isSymbolicLink() || (!metadata.isDirectory() && !metadata.isFile())) throw new EmulatorJSError('EmulatorJS contains an unsafe filesystem entry.')
          if (metadata.isDirectory()) await visit(path)
          else {
            expandedBytes += metadata.size
            if (expandedBytes > installedLimit) throw new EmulatorJSError('The EmulatorJS distribution exceeds the 550 MiB extraction limit.')
          }
        }
      }
      await visit(tree)

      const required = ['data/loader.js', 'data/emulator.min.js', 'data/emulator.min.css', 'data/cores/cores.json', 'LICENSE']
      for (const relativePath of required) {
        const metadata = await stat(join(tree, relativePath)).catch(() => null)
        if (!metadata?.isFile() || metadata.size === 0) throw new EmulatorJSError(`The EmulatorJS distribution is incomplete (${relativePath} missing).`)
      }
      await this.disableOnlineUpdateCheck(join(tree, 'data', 'emulator.min.js'))

      const directory = `release-${createHash('sha256').update(`${this.release.version}:${this.release.sha256}`).digest('hex').slice(0, 6)}`
      const pending = join(stage, 'current.json')
      const licenseDir = join(tree, 'data')
      await writeSmallFile(join(licenseDir, 'NOMAD-LICENSE-AND-VERSION.txt'), `EmulatorJS ${this.release.version}\nOfficial archive SHA-256: ${this.release.sha256}\nUpstream license and notices are in ../LICENSE and the bundled core metadata.\nThe N.O.M.A.D. release suppresses the upstream CDN version-check call in data/emulator.min.js.\n`)
      const record: Installation = { version: this.release.version, directory, archiveSha256: this.release.sha256 }
      await writeSmallFile(pending, `${JSON.stringify(record)}\n`)
      this.operation = { phase: 'activating verified runtime', downloadedBytes: info.size, totalBytes: info.size }
      const lock = new Database(join(this.root, 'install-lock.sqlite'), { timeout: 5000 })
      let previous: Installation | null
      try {
        previous = lock.transaction(() => {
          const active = this.readInstallation()
          const destination = join(this.root, directory)
          if (destination !== tree) {
            if (active?.directory === directory) requireRename(tree, join(stage, 'release-replaced'))
            else requireRename(tree, destination)
          }
          try { requireRename(pending, this.current) }
          catch (error) {
            if (active?.directory === directory) requireRename(join(stage, 'release-replaced'), tree)
            else if (destination !== tree) requireRename(destination, tree)
            throw error
          }
          return active
        }).immediate()
      } finally { lock.close() }
      if (previous && previous.directory !== directory) {
        await rm(join(this.root, previous.directory), { recursive: true, force: true }).catch((error) => {
          console.warn('Could not remove the inactive EmulatorJS runtime:', error instanceof Error ? error.message : error)
        })
      }
    } finally {
      await rm(stage, { recursive: true, force: true }).catch(() => undefined)
    }
    this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
  }

  private async disableOnlineUpdateCheck(path: string) {
    const file = await open(path, 'r+')
    try {
      const data = await file.readFile('utf8')
      const call = '&&this.checkForUpdates()'
      const count = data.split(call).length - 1
      if (count !== 1) throw new EmulatorJSError('The pinned EmulatorJS update-check hook changed; refusing an unreviewed patch.')
      await file.truncate(0)
      await file.write(data.replace(call, '&&void 0'), 0, 'utf8')
      await file.sync()
    } finally { await file.close() }
  }

  async remove() {
    return this.mutate(async () => {
      const active = this.readInstallation()
      this.operation = { phase: 'removing runtime', downloadedBytes: 0, totalBytes: 0 }
      if (active) {
        const lock = new Database(join(this.root, 'install-lock.sqlite'), { timeout: 5000 })
        try { lock.transaction(() => { const now = this.readInstallation(); if (now?.directory === active.directory) requireUnlink(this.current) }).immediate() }
        finally { lock.close() }
        await rm(join(this.root, active.directory), { recursive: true, force: true })
      }
      this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
      return this.info()
    })
  }

  async asset(directory: string, parts: string[]) {
    const active = this.installation()
    if (!active || active.directory !== directory || !parts.length || parts.some((part) => !segmentPattern.test(part) || part === '.' || part === '..')) return null
    const root = join(await realpath(this.root), directory)
    const file = join(root, ...parts)
    try {
      const canonical = await realpath(file)
      const metadata = await lstat(file)
      if (!inside(root, canonical) || !metadata.isFile() || metadata.isSymbolicLink()) return null
      return { file: canonical, size: metadata.size }
    } catch (error) { if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null; throw error }
  }

  private async scanLibrary(force = false) {
    if (!force && Date.now() - this.libraryScannedAt < 30_000) return
    if (this.libraryScanning) {
      await this.libraryScanning
      if (!force) return
    }
    const task = this.performLibraryScan()
    this.libraryScanning = task
    try { await task } finally { if (this.libraryScanning === task) this.libraryScanning = null }
  }

  private async performLibraryScan() {
    const snapshot = await this.locations.snapshot()
    const roots = [...snapshot.directories.filter((directory) => directory.category === 'roms'), ...(snapshot.romDirectories ?? [])]
    const diagnostics: ScanDiagnostics = { discovered: 0, skipped: 0, inaccessibleCount: 0, inaccessible: [] }
    const reportInaccessible = (path: string, reason: string) => {
      diagnostics.inaccessibleCount++
      if (diagnostics.inaccessible.length < 20) diagnostics.inaccessible.push({ path, reason })
    }
    const upsert = this.libraryDb.prepare(`INSERT INTO emulatorjs_library_games
      (id, location_id, relative_path, filename, title, console, core, extension, size_bytes, mtime_ms, artwork_path, artwork_source_url, available, updated_at)
      VALUES (@id,@locationId,@path,@name,@title,@console,@core,@extension,@size,@mtime,@artworkPath,NULL,1,@now)
      ON CONFLICT(id) DO UPDATE SET filename=excluded.filename, title=excluded.title, console=excluded.console,
      core=excluded.core, extension=excluded.extension, size_bytes=excluded.size_bytes, mtime_ms=excluded.mtime_ms,
      artwork_path=excluded.artwork_path, artwork_source_url=CASE WHEN excluded.artwork_path IS NULL OR artwork_path IS NOT excluded.artwork_path THEN NULL ELSE artwork_source_url END, available=1, updated_at=excluded.updated_at
      WHERE size_bytes != excluded.size_bytes OR mtime_ms != excluded.mtime_ms OR title != excluded.title OR core != excluded.core OR artwork_path IS NOT excluded.artwork_path OR available = 0`)
    this.libraryDb.exec('CREATE TEMP TABLE IF NOT EXISTS emulatorjs_library_scan_seen (id TEXT PRIMARY KEY) WITHOUT ROWID')
    const seen = this.libraryDb.prepare('INSERT OR IGNORE INTO emulatorjs_library_scan_seen(id) VALUES(?)')
    const transaction = this.libraryDb.transaction((items: Array<Record<string, unknown>>) => { for (const item of items) { upsert.run(item); seen.run(item.id) } })
    const titleFor = (filename: string) => basename(filename, extname(filename)).replace(/[._]+/g, ' ').replace(/\s*[[(](?:USA|Europe|Japan|World|Rev(?:ision)?\s*[A-Z0-9]*|En|Fr|De|Es|It|Pt|Beta|Proto)[^\])]*[\])]/gi, '').replace(/\s+/g, ' ').trim() || filename
    const consoleFor = (path: string, extension: string) => {
      const segments = path.split('/').slice(0, -1).map((part) => part.toLowerCase())
      const joined = segments.join(' ')
      if (/\b(snes|super nintendo|super famicom)\b/.test(joined)) return 'snes'
      if (/\b(sega genesis|genesis|sega mega drive|mega drive|megadrive|sega master system|master system)\b/.test(joined)) return 'segaMD'
      if (/\b(gba|game boy advance)\b/.test(joined)) return 'gba'
      if (/\b(gbc|game boy color|game boy colour)\b/.test(joined)) return 'gbc'
      if (/\b(game boy|gb)\b/.test(joined)) return 'gb'
      if (/\b(nes|nintendo entertainment system|famicom)\b/.test(joined)) return 'nes'
      const ext = extension.toLowerCase().replace(/^\./, '')
      if (['sfc','smc','swc','fig','bs','st'].includes(ext)) return 'snes'
      if (ext === 'gba') return 'gba'
      if (['gb','gbc','dmg'].includes(ext)) return ext === 'gbc' ? 'gbc' : 'gb'
      return coreForExtension(extension) === 'segaMD' ? 'segaMD' : 'nes'
    }
    const artworkFor = async (sourceRoot: string, folder: string, filename: string, console: string) => {
      const stem = basename(filename, extname(filename))
      const extensions = ['png', 'jpg', 'jpeg', 'webp']
      const folderNames: Record<string, string[]> = { nes: ['nes', 'NES', 'Famicom'], snes: ['snes', 'SNES', 'Super Nintendo'], segaMD: ['genesis', 'Genesis', 'Mega Drive'], gb: ['gb', 'GB', 'Game Boy'], gbc: ['gbc', 'GBC', 'Game Boy Color'], gba: ['gba', 'GBA', 'Game Boy Advance'] }
      const artworkFolders = folderNames[console] ?? [console]
      const candidates = [...extensions.flatMap((extension) => [`${stem}.${extension}`, `${stem}.${extension.toUpperCase()}`]), 'cover.png', 'cover.jpg', 'cover.webp', ...extensions.flatMap((extension) => [`artwork/${stem}.${extension}`, `covers/${stem}.${extension}`, ...artworkFolders.flatMap((folderName) => [`artwork/${folderName}/${stem}.${extension}`, `covers/${folderName}/${stem}.${extension}`])])]
      for (const candidate of candidates) {
        const path = candidate.startsWith('artwork/') || candidate.startsWith('covers/') ? join(sourceRoot, candidate) : join(folder, candidate)
        try {
          const info = await lstat(path)
          if (!info.isFile() || info.isSymbolicLink()) continue
          const canonical = await realpath(path)
          if (inside(sourceRoot, canonical)) return relative(sourceRoot, canonical).split(sep).join('/')
        } catch { /* no sidecar */ }
      }
      return null
    }
    for (const source of roots) {
      if (source.state !== 'available') {
        this.libraryDb.prepare('UPDATE emulatorjs_library_games SET available=0 WHERE location_id=?').run(source.locationId)
        reportInaccessible(source.path, 'Storage is unavailable or cannot be read. Check Android storage access and reconnect the volume if needed.')
        continue
      }
      const root = await realpath(source.path).catch(() => null)
      if (!root) { this.libraryDb.prepare('UPDATE emulatorjs_library_games SET available=0 WHERE location_id=?').run(source.locationId); reportInaccessible(source.path, 'Configured ROM directory is missing or inaccessible. Check Settings → Storage and the Termux storage grant.'); continue }
      this.libraryDb.exec('DELETE FROM emulatorjs_library_scan_seen')
      let batch: Array<Record<string, unknown>> = []
      let complete = true
      const walk = async (folder: string, rel: string): Promise<void> => {
        let entries
        try { entries = await readdir(folder, { withFileTypes: true }) }
        catch (error) {
          complete = false
          reportInaccessible(folder, `Could not read directory (${(error as NodeJS.ErrnoException).code ?? 'I/O error'}). Check Android storage access and directory permissions.`)
          return
        }
        for (const entry of entries) {
          if (entry.name.startsWith('.')) continue
          const path = join(folder, entry.name)
          const metadata = await lstat(path).catch((error) => {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') reportInaccessible(path, `Could not inspect entry (${(error as NodeJS.ErrnoException).code ?? 'I/O error'}).`)
            return null
          })
          if (!metadata || metadata.isSymbolicLink()) continue
          const relativePath = rel ? `${rel}/${entry.name}` : entry.name
          if (metadata.isDirectory()) await walk(path, relativePath)
          else if (metadata.isFile() && metadata.size > 0 && coreForExtension(extname(entry.name))) {
            diagnostics.discovered++
            const console = consoleFor(relativePath, extname(entry.name))
            const core = console === 'snes' ? 'snes' : console === 'gba' ? 'gba' : console.startsWith('gb') ? 'gb' : console === 'segaMD' ? 'segaMD' : coreForExtension(extname(entry.name))!
            const art = await artworkFor(root, folder, entry.name, console)
            batch.push({ id: createHash('sha256').update(`${source.locationId}\0${relativePath}`).digest('hex'), locationId: source.locationId, path: relativePath, name: entry.name, title: titleFor(entry.name), console, core, extension: extname(entry.name).slice(1).toUpperCase(), size: metadata.size, mtime: Math.trunc(metadata.mtimeMs), artworkPath: art, now: Date.now() })
            if (batch.length >= 250) { transaction(batch); batch = [] }
          } else if (metadata.isFile()) diagnostics.skipped++
        }
      }
      await walk(root, '')
      if (batch.length) transaction(batch)
      if (complete) this.libraryDb.prepare('UPDATE emulatorjs_library_games SET available=0 WHERE location_id=? AND id NOT IN (SELECT id FROM emulatorjs_library_scan_seen)').run(source.locationId)
    }
    const activeIds = new Set(roots.map((directory) => directory.locationId))
    for (const row of this.libraryDb.prepare("SELECT DISTINCT location_id FROM emulatorjs_library_games WHERE location_id LIKE 'removable-%-existing-roms-%'").all() as Array<{ location_id: string }>) {
      if (activeIds.has(row.location_id)) continue
      this.libraryDb.prepare('UPDATE emulatorjs_library_games SET available=0 WHERE location_id=?').run(row.location_id)
      reportInaccessible(row.location_id, 'The removable ROM directory is no longer detected. Reconnect the SD card and rescan.')
    }
    this.libraryScanDiagnostics = diagnostics
    this.libraryScannedAt = Date.now()
  }

  async library(query: LibraryQuery = {}, forceRescan = false) {
    await this.scanLibrary(forceRescan)
    const where: string[] = []
    const args: Record<string, unknown> = {}
    if (query.view === 'favorites') where.push('favorite = 1')
    if (query.view === 'recent') where.push('last_played_at IS NOT NULL')
    if (query.console && query.console !== 'all') { where.push('console = @console'); args.console = query.console }
    if (query.locationId) { where.push('location_id = @locationId'); args.locationId = query.locationId }
    if (query.search?.trim()) { where.push('title LIKE @search ESCAPE \'\\\''); args.search = `%${query.search.trim().replace(/[\\%_]/g, '\\$&')}%` }
    where.push('available = 1')
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const sort = query.sort === 'recent' || query.view === 'recent' ? 'last_played_at DESC, title COLLATE NOCASE' : 'title COLLATE NOCASE, location_id, relative_path'
    const offset = Math.max(0, Math.trunc(query.offset ?? 0))
    const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 48)))
    const items = this.libraryDb.prepare(`SELECT * FROM emulatorjs_library_games ${clause} ORDER BY ${sort} LIMIT @limit OFFSET @offset`).all({ ...args, limit, offset }) as LibraryRow[]
    const total = (this.libraryDb.prepare(`SELECT COUNT(*) AS total FROM emulatorjs_library_games ${clause}`).get(args) as { total: number }).total
    const categories = this.libraryDb.prepare('SELECT console, COUNT(*) AS count FROM emulatorjs_library_games WHERE available = 1 GROUP BY console ORDER BY console').all() as Array<{ console: string; count: number }>
    const locations = await this.locations.snapshot()
    const romRoots = [...locations.directories.filter((dir) => dir.category === 'roms'), ...(locations.romDirectories ?? [])]
    const rootLabels = new Map(romRoots.map((dir) => [dir.locationId, dir.label]))
    const libraryLocations = [
      ...locations.locations.filter((loc) => locations.directories.some((dir) => dir.category === 'roms' && dir.locationId === loc.id)),
      ...(locations.romDirectories ?? []).map((dir) => ({ id: dir.locationId, label: dir.label, path: dir.path, kind: 'removable-rom-folder', state: dir.state, readOnly: true, totalBytes: null, usedBytes: null, availableBytes: dir.availableBytes, filesystem: 'Removable storage' })),
    ]
    return { games: items.map((row) => ({ id: row.id, path: row.relative_path, name: row.filename, title: row.title, size: row.size_bytes, core: row.core, console: row.console, extension: row.extension, locationId: row.location_id, locationLabel: locations.locations.find((loc) => loc.id === row.location_id)?.label ?? rootLabels.get(row.location_id) ?? row.location_id, artworkPath: row.artwork_path, artworkSourceUrl: row.artwork_source_url, favorite: Boolean(row.favorite), lastPlayedAt: row.last_played_at, available: Boolean(row.available) })), total, offset, limit, categories, locations: libraryLocations, preferences: this.preferences(), scan: this.libraryScanDiagnostics }
  }

  private preferences() {
    const value = this.libraryDb.prepare('SELECT value FROM emulatorjs_library_preferences WHERE id = 1').get() as { value?: string } | undefined
    try { return value?.value ? JSON.parse(value.value) as Record<string, unknown> : {} } catch { return {} }
  }

  setPreferences(input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new EmulatorJSError('Invalid library preferences.')
    const value = input as Record<string, unknown>
    const safe = { view: value.view === 'list' ? 'list' : 'grid', sort: value.sort === 'recent' ? 'recent' : 'title', locationId: typeof value.locationId === 'string' && value.locationId.length < 100 ? value.locationId : '' }
    this.libraryDb.prepare('INSERT INTO emulatorjs_library_preferences(id,value) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value').run(JSON.stringify(safe))
    return safe
  }

  async setFavorite(id: string, favorite: boolean) {
    if (!/^[a-f0-9]{64}$/.test(id)) return false
    return this.libraryDb.prepare('UPDATE emulatorjs_library_games SET favorite=? WHERE id=?').run(favorite ? 1 : 0, id).changes > 0
  }

  async markPlayed(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) return null
    const row = this.libraryDb.prepare('SELECT * FROM emulatorjs_library_games WHERE id=? AND available=1').get(id) as Record<string, unknown> | undefined
    if (!row) return null
    this.libraryDb.prepare('UPDATE emulatorjs_library_games SET last_played_at=? WHERE id=?').run(Date.now(), id)
    return { path: row.relative_path as string, core: row.core as string, locationId: row.location_id as string }
  }

  markPlayedPath(path: string, locationId: string) {
    if (path.length > 2048 || locationId.length > 100) return false
    return this.libraryDb.prepare('UPDATE emulatorjs_library_games SET last_played_at=? WHERE relative_path=? AND location_id=? AND available=1').run(Date.now(), path, locationId).changes > 0
  }

  async artworkFile(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) return null
    const row = this.libraryDb.prepare('SELECT artwork_path, location_id FROM emulatorjs_library_games WHERE id=? AND available=1').get(id) as { artwork_path: string | null; location_id: string } | undefined
    if (!row?.artwork_path) return null
    const source = await this.libraryRomDirectories().then((directories) => directories.find((directory) => directory.locationId === row.location_id))
    if (!source || row.artwork_path.split('/').some((part) => !part || part === '.' || part === '..' || !romSegmentPattern.test(part))) return null
    const root = await realpath(source.path).catch(() => null)
    if (!root) return null
    const candidate = join(root, ...row.artwork_path.split('/'))
    try { const canonical = await realpath(candidate); const info = await lstat(candidate); if (!inside(root, canonical) || !info.isFile() || info.isSymbolicLink() || !/\.(png|jpe?g|webp)$/i.test(candidate)) return null; return { file: canonical, type: extname(candidate).toLowerCase() } } catch { return null }
  }

  artworkDownloadStatus() { return this.artworkJob ? structuredClone(this.artworkJob) : null }

  async startArtworkDownload(input: ArtworkDownloadRequest) {
    if (this.artworkJob && ['running', 'cancelling'].includes(this.artworkJob.state)) throw new EmulatorJSError('An artwork download is already running.')
    if (!['all', 'console', 'game', 'retry'].includes(input.scope)) throw new EmulatorJSError('Choose all games, a console, an individual game, or retry failed downloads.')
    if (input.scope === 'console' && !Object.hasOwn(libretroThumbnailRepositories, input.console ?? '')) throw new EmulatorJSError('Choose a supported console for artwork downloads.')
    if (input.scope === 'game' && !/^[a-f0-9]{64}$/.test(input.gameId ?? '')) throw new EmulatorJSError('Choose a valid game for artwork download.')
    const previousFailures = input.scope === 'retry' ? this.artworkJob?.failedGameIds ?? [] : []
    if (input.scope === 'retry' && !previousFailures.length) throw new EmulatorJSError('There are no failed artwork downloads to retry.')
    await this.scanLibrary()
    let rows = this.libraryDb.prepare('SELECT id,relative_path,filename,title,console,location_id,artwork_path FROM emulatorjs_library_games WHERE available=1 ORDER BY console,title COLLATE NOCASE').all() as LibraryRow[]
    if (input.scope === 'console') rows = rows.filter((row) => row.console === input.console)
    if (input.scope === 'game') rows = rows.filter((row) => row.id === input.gameId)
    if (input.scope === 'retry') rows = rows.filter((row) => previousFailures.includes(row.id))
    if (input.scope === 'game' && !rows.length) throw new EmulatorJSError('This game is no longer available in its configured storage location.')
    const job: ArtworkJob = {
      id: randomUUID(), state: 'running', scope: input.scope, console: input.console ?? null, replace: input.replace === true,
      total: rows.length, processed: 0, matched: 0, unmatched: 0, skipped: 0, failed: 0,
      currentTitle: null, failedGameIds: [], error: null,
    }
    this.artworkJob = job
    const abort = new AbortController()
    this.artworkAbort = abort
    void this.runArtworkDownload(job, rows, abort.signal).catch((error) => {
      job.state = abort.signal.aborted ? 'cancelled' : 'failed'
      job.error = abort.signal.aborted ? null : error instanceof Error ? error.message : 'Artwork download failed.'
    }).finally(() => { if (this.artworkAbort === abort) this.artworkAbort = null; job.currentTitle = null })
    return structuredClone(job)
  }

  cancelArtworkDownload() {
    if (!this.artworkJob || !['running', 'cancelling'].includes(this.artworkJob.state) || !this.artworkAbort) return false
    this.artworkJob.state = 'cancelling'
    this.artworkAbort.abort(new Error('Artwork download cancelled by user.'))
    return true
  }

  private async runArtworkDownload(job: ArtworkJob, rows: LibraryRow[], signal: AbortSignal) {
    const locations = await this.libraryRomDirectories()
    const indexes = new Map<string, Promise<ArtworkIndex>>()
    const outcomes = async (row: LibraryRow): Promise<'matched' | 'unmatched' | 'skipped'> => {
      if (signal.aborted) throw signal.reason
      if (!job.replace && row.artwork_path && await this.artworkFile(row.id)) return 'skipped'
      const source = locations.find((directory) => directory.locationId === row.location_id)
      if (!source || source.state !== 'available') throw new EmulatorJSError(`${row.title}: its ROM storage is unavailable. No internal-storage fallback was used.`)
      const root = await realpath(source.path).catch(() => null)
      if (!root) throw new EmulatorJSError(`${row.title}: its ROM storage is unavailable.`)
      const relativeParts = row.relative_path.split('/')
      if (relativeParts.some((part) => !romSegmentPattern.test(part) || part === '.' || part === '..')) throw new EmulatorJSError(`${row.title}: the ROM path is invalid.`)
      const romPath = join(root, ...relativeParts)
      const folder = await realpath(dirname(romPath)).catch(() => null)
      if (!folder || !inside(root, folder)) throw new EmulatorJSError(`${row.title}: the ROM directory is unavailable or escapes its configured storage.`)
      const romInfo = await lstat(romPath).catch(() => null)
      if (!romInfo?.isFile() || romInfo.isSymbolicLink()) throw new EmulatorJSError(`${row.title}: the ROM file is no longer available.`)
      await access(folder, constants.W_OK).catch(() => { throw new EmulatorJSError(`${source.label} is read-only or Termux cannot write beside this ROM. Change its storage permissions; artwork was not saved internally.`) })
      let indexTask = indexes.get(row.console)
      if (!indexTask) { indexTask = this.artworkProvider.index(row.console, signal); indexes.set(row.console, indexTask) }
      const index = await indexTask
      const match = matchLibretroArtwork(row.filename, index.files)
      if (!match) return 'unmatched'
      const stem = basename(row.relative_path, extname(row.relative_path))
      const target = join(folder, `${stem}.png`)
      const existing = await lstat(target).catch(() => null)
      if (existing && (!existing.isFile() || existing.isSymbolicLink())) throw new EmulatorJSError(`${row.title}: the artwork destination is not a regular file.`)
      if (existing && !job.replace) return 'skipped'
      const temporary = join(folder, `.nomad-artwork-${randomUUID()}.tmp`)
      try {
        await this.artworkProvider.download(row.console, index.commit, match, temporary, signal)
        if (signal.aborted) throw signal.reason
        await rename(temporary, target)
        const artworkPath = relative(root, target).split(sep).join('/')
        const repo = libretroThumbnailRepositories[row.console]
        const sourceUrl = `https://github.com/libretro-thumbnails/${repo}/blob/${index.commit}/Named_Boxarts/${encodeURIComponent(match)}`
        this.libraryDb.prepare('UPDATE emulatorjs_library_games SET artwork_path=?,artwork_source_url=?,updated_at=? WHERE id=? AND available=1').run(artworkPath, sourceUrl, Date.now(), row.id)
        return 'matched'
      } catch (error) { await rm(temporary, { force: true }); throw error }
    }
    let cursor = 0
    const worker = async () => {
      while (!signal.aborted) {
        const row = rows[cursor++]
        if (!row) return
        job.currentTitle = row.title
        try {
          const result = await outcomes(row)
          job[result]++
        } catch (error) {
          if (signal.aborted) return
          job.failed++
          job.failedGameIds.push(row.id)
          if (!job.error) job.error = error instanceof Error ? error.message : 'Artwork download failed.'
        } finally { job.processed++ }
      }
    }
    await Promise.all(Array.from({ length: Math.min(artworkConcurrency, rows.length) }, worker))
    job.currentTitle = null
    job.state = signal.aborted ? 'cancelled' : job.failed && job.matched === 0 ? 'failed' : 'complete'
  }

  async romFile(relativePath: string, locationId = 'internal-shared') {
    if (!relativePath || relativePath.includes('\0') || relativePath.includes('\\') || isAbsolute(relativePath)) return null
    const parts = relativePath.split('/')
    if (parts.some((part) => !romSegmentPattern.test(part) || part === '.' || part === '..')) return null
    const source = await this.libraryRomDirectories().then((directories) => directories.find((directory) => directory.locationId === locationId))
    if (!source) return null
    const root = await realpath(source.path).catch(() => null)
    if (!root) return null
    const file = join(root, ...parts)
    try {
      const canonical = await realpath(file)
      const metadata = await lstat(file)
      if (!inside(root, canonical) || !metadata.isFile() || metadata.isSymbolicLink() || metadata.size === 0 || !coreForExtension(extname(file))) return null
      return { file: canonical, size: metadata.size, name: basename(file) }
    } catch (error) { if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null; throw error }
  }

  private async libraryRomDirectories() {
    const snapshot = await this.locations.snapshot()
    return [...snapshot.directories.filter((directory) => directory.category === 'roms'), ...(snapshot.romDirectories ?? [])]
  }

  async roms(): Promise<Rom[]> {
    return (await this.library({ limit: 100 })).games
  }

  private async mutate<T>(operation: () => Promise<T>): Promise<T> {
    if (this.changing) throw new EmulatorJSError('An EmulatorJS operation is already in progress.')
    const task = operation()
    this.changing = task
    try { return await task } finally {
      if (this.changing === task) this.changing = null
      if (this.operation.phase !== 'idle') this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
    }
  }
}

async function writeSmallFile(path: string, contents: string) {
  const file = await open(path, 'w', 0o600)
  try { await file.writeFile(contents); await file.sync() } finally { await file.close() }
}

function requireRename(from: string, to: string) {
  renameSync(from, to)
}

function requireUnlink(path: string) {
  unlinkSync(path)
}

export const nativeEmulatorJS = new NativeEmulatorJS()
