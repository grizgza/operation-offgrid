import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { copyFile, mkdir, readFile, realpath, rename, rm, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path'
import { createWriteStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Transform } from 'node:stream'
import Database from 'better-sqlite3'
import JSZip from 'jszip'
import { applicationRoot, paths } from '#config/runtime'
import { storageLocations, type CategoryDirectory } from '#services/storage_locations'
import { doResumableDownload } from '../utils/downloads.js'

const MiB = 1024 ** 2
const MAX_IMPORT_BYTES = 50 * MiB
const ENGINE_ID = 'bergamot'
const PACK_TYPES = ['model', 'lex', 'vocab'] as const
type PackType = typeof PACK_TYPES[number]
type Direction = {
  id: string; from: string; to: string; label: string; version: string; license: string; source: string
  sizeBytes: number; artifacts: Array<{ type: PackType; name: string; sizeBytes: number; sha256: string; url: string }>
}
type EngineManifest = {
  name: string; version: string; npmIntegrity: string; npmTarballUrl: string; gitHead: string; license: string; unpackedSizeBytes: number
  assets: Array<{ path: string; sizeBytes: number; sha256: string }>
}
type TranslationOperation = {
  id: string; action: 'engine-install' | 'engine-update' | 'pack-download'; direction: string | null
  state: 'running' | 'cancelling' | 'complete' | 'cancelled' | 'failed'; phase: string
  downloadedBytes: number; totalBytes: number; error: string | null; updatedAt: number
}
type EngineRow = { engine_id: string; version: string; location_id: string; relative_path: string; manifest_sha256: string; installed_at: string }
type PackRow = { direction: string; version: string; engine_version: string; location_id: string; relative_path: string; size_bytes: number; manifest_sha256: string; installed_at: string }
type Root = { directory: CategoryDirectory; realPath: string }
type StorageLike = Pick<typeof storageLocations, 'snapshot'>

export class NativeTranslationError extends Error {}

const resources = join(applicationRoot, 'resources/native/translation')
const catalog = JSON.parse(await readFile(join(resources, 'official-pack-catalog.json'), 'utf8')) as { engineVersion: string; directions: Direction[] }
const engineManifest = JSON.parse(await readFile(join(resources, 'engine-manifest.json'), 'utf8')) as EngineManifest
const directions = new Map(catalog.directions.map((direction) => [direction.id, direction]))
const operations = new Map<string, TranslationOperation>()
const controllers = new Map<string, AbortController>()
let mutation: Promise<unknown> | null = null

function within(parent: string, candidate: string) {
  const rel = relative(parent, candidate)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

function safeRelative(value: string) {
  return value.length > 0 && value.length < 512 && value.split('/').every((part) => /^[A-Za-z0-9._-]{1,128}$/.test(part) && part !== '.' && part !== '..')
}

function sha256(value: Buffer | string) {
  return createHash('sha256').update(value).digest('hex')
}

async function hashFile(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer)
  return hash.digest('hex')
}

function updateOperation(id: string, patch: Partial<TranslationOperation>) {
  const current = operations.get(id)
  if (current) operations.set(id, { ...current, ...patch, updatedAt: Date.now() })
}

function beginOperation(action: TranslationOperation['action'], direction: string | null, totalBytes: number) {
  if (mutation) throw new NativeTranslationError('Another translation installation is already running. Wait for it to finish before starting another.')
  const id = randomUUID()
  const controller = new AbortController()
  const operation: TranslationOperation = { id, action, direction, state: 'running', phase: 'preparing', downloadedBytes: 0, totalBytes, error: null, updatedAt: Date.now() }
  operations.set(id, operation)
  controllers.set(id, controller)
  return { operation, controller }
}

export class NativeTranslationService {
  constructor(
    private readonly databasePath = paths.database,
    private readonly storage = storageLocations,
    private readonly assetRoot = resources,
    private readonly downloadArtifact: typeof doResumableDownload = doResumableDownload
  ) {}

  private database() {
    const db = new Database(this.databasePath, { timeout: 5000 })
    db.pragma('journal_mode = WAL')
    db.exec(`CREATE TABLE IF NOT EXISTS translation_engine_installations (
      engine_id TEXT PRIMARY KEY, version TEXT NOT NULL, location_id TEXT NOT NULL, relative_path TEXT NOT NULL,
      manifest_sha256 TEXT NOT NULL, installed_at TEXT NOT NULL
    ); CREATE TABLE IF NOT EXISTS translation_language_packs (
      direction TEXT PRIMARY KEY, version TEXT NOT NULL, engine_version TEXT NOT NULL, location_id TEXT NOT NULL,
      relative_path TEXT NOT NULL, size_bytes INTEGER NOT NULL, manifest_sha256 TEXT NOT NULL, installed_at TEXT NOT NULL
    );`)
    return db
  }

  private async roots(snapshot?: Awaited<ReturnType<StorageLike['snapshot']>>): Promise<Root[]> {
    const current = snapshot ?? await this.storage.snapshot()
    return Promise.all(current.directories.filter((item) => item.category === 'translation_models').map(async (directory) => {
      const realPath = await realpath(directory.path).catch(() => '')
      if (!realPath || directory.state !== 'available') return { directory: { ...directory, state: directory.state === 'disconnected' ? 'disconnected' as const : 'unavailable' as const }, realPath: '' }
      return { directory, realPath }
    }))
  }

  private async getRoot(locationId: string, requireWrite = false) {
    const roots = await this.roots()
    const root = roots.find((item) => item.directory.locationId === locationId)
    if (!root || !root.realPath || root.directory.state !== 'available') throw new NativeTranslationError('The selected Translation Models storage is unavailable. Reconnect it or choose another location in Settings → Storage; files were not redirected.')
    if (requireWrite && root.directory.readOnly) throw new NativeTranslationError(`${root.directory.label} is read-only. Choose a writable Translation Models location.`)
    return root
  }

  private requireFreeSpace(root: Root, requiredBytes: number) {
    const available = root.directory.availableBytes
    if (available !== null && available < requiredBytes) {
      throw new NativeTranslationError(`Not enough free space on ${root.directory.label}. This operation needs ${Math.ceil(requiredBytes / MiB)} MiB; ${Math.floor(available / MiB)} MiB is available.`)
    }
  }

  private databaseRows() {
    const db = this.database()
    try {
      return {
        engine: db.prepare('SELECT * FROM translation_engine_installations WHERE engine_id = ?').get(ENGINE_ID) as EngineRow | undefined,
        packs: db.prepare('SELECT * FROM translation_language_packs').all() as PackRow[],
      }
    } finally { db.close() }
  }

  private async verifiedManagedPath(locationId: string, relativePath: string) {
    if (!safeRelative(relativePath)) throw new NativeTranslationError('The stored translation path is invalid.')
    const root = await this.getRoot(locationId)
    const candidate = join(root.realPath, ...relativePath.split('/'))
    const canonical = await realpath(candidate).catch(() => '')
    if (!canonical || !within(root.realPath, canonical)) throw new NativeTranslationError('Translation files are missing or resolve outside the configured storage directory.')
    return { ...root, path: canonical }
  }

  async status() {
    const snapshot = await this.storage.snapshot()
    const roots = await this.roots(snapshot)
    const rows = this.databaseRows()
    const rootById = new Map(roots.map((root) => [root.directory.locationId, root]))
    let engineSizeBytes = 0
    let engineAvailable = false
    if (rows.engine) {
      try {
        const { path } = await this.verifiedManagedPath(rows.engine.location_id, rows.engine.relative_path)
        const files = await Promise.all(engineManifest.assets.map((asset) => stat(join(path, asset.path))))
        engineSizeBytes = files.reduce((sum, item) => sum + item.size, 0)
        engineAvailable = files.length === engineManifest.assets.length
      } catch { engineAvailable = false }
    }
    const installedPacks = await Promise.all(rows.packs.map(async (row) => {
      const direction = directions.get(row.direction)
      if (!direction) return null
      let available = false
      try {
        const { path } = await this.verifiedManagedPath(row.location_id, row.relative_path)
        available = (await Promise.all(PACK_TYPES.map((kind) => stat(join(path, direction.artifacts.find((file) => file.type === kind)!.name)).then((item) => item.size).catch(() => 0)))).every((size, index) => size === direction.artifacts.find((file) => file.type === PACK_TYPES[index])!.sizeBytes)
      } catch { /* disconnected or incomplete pack remains recorded */ }
      return { id: row.direction, version: row.version, sizeBytes: row.size_bytes, locationId: row.location_id, locationLabel: rootById.get(row.location_id)?.directory.label ?? 'Storage unavailable', available, installedAt: row.installed_at }
    }))
    return {
      engine: { id: ENGINE_ID, name: 'Bergamot Translator', version: engineManifest.version, installed: Boolean(rows.engine && engineAvailable), recorded: Boolean(rows.engine), available: rows.engine ? rootById.get(rows.engine.location_id)?.directory.state === 'available' : true, locationId: rows.engine?.location_id ?? null, locationLabel: rows.engine ? rootById.get(rows.engine.location_id)?.directory.label ?? 'Storage unavailable' : null, sizeBytes: engineSizeBytes, license: engineManifest.license, updateAvailable: Boolean(rows.engine && rows.engine.version !== engineManifest.version) },
      directions: catalog.directions.map((direction) => ({ ...direction, installed: installedPacks.some((pack) => pack?.id === direction.id && pack.available), recorded: installedPacks.some((pack) => pack?.id === direction.id), pack: installedPacks.find((pack) => pack?.id === direction.id) ?? null })),
      operations: [...operations.values()].filter((operation) => Date.now() - operation.updatedAt < 24 * 60 * 60 * 1000),
      storage: roots.map(({ directory }) => ({ locationId: directory.locationId, label: directory.label, state: directory.state, readOnly: directory.readOnly, availableBytes: directory.availableBytes })),
      // Count recorded bytes even when a removable volume is temporarily disconnected.
      // Availability and actual on-volume usage are reported separately above.
      installedSizeBytes: (rows.engine ? engineManifest.assets.reduce((sum, asset) => sum + asset.sizeBytes, 0) : 0) + rows.packs.reduce((sum, pack) => sum + pack.size_bytes, 0),
      license: 'Engine and Mozilla language packs: MPL-2.0. Redistribution is subject to the upstream license terms.',
    }
  }

  async installEngine(locationId: string, action: 'install' | 'update' | 'remove', confirmed: boolean) {
    if (!confirmed) throw new NativeTranslationError('Confirm the engine action before continuing.')
    const rows = this.databaseRows()
    if (action === 'remove') {
      if (mutation) throw new NativeTranslationError('Wait for the current translation operation to finish before removing the engine.')
      if (!rows.engine) return this.status()
      const managed = await this.verifiedManagedPath(rows.engine.location_id, rows.engine.relative_path)
      const db = this.database()
      const tombstone = `${managed.path}.removing-${randomUUID()}`
      await rename(managed.path, tombstone)
      try { db.prepare('DELETE FROM translation_engine_installations WHERE engine_id = ?').run(ENGINE_ID) }
      catch (error) { await rename(tombstone, managed.path); throw error }
      finally { db.close() }
      await rm(tombstone, { recursive: true, force: true })
      return this.status()
    }
    const root = await this.getRoot(locationId, true)
    this.requireFreeSpace(root, engineManifest.assets.reduce((sum, asset) => sum + asset.sizeBytes, 0))
    const previousEngine = rows.engine
    const { operation, controller } = beginOperation(action === 'install' ? 'engine-install' : 'engine-update', null, engineManifest.assets.reduce((sum, asset) => sum + asset.sizeBytes, 0))
    const run = (async () => {
      const relativePath = `engine/${ENGINE_ID}/${engineManifest.version}`
      const stageRelative = `engine/${ENGINE_ID}/.stage-${operation.id}`
      const stage = join(root.realPath, stageRelative)
      const destination = join(root.realPath, relativePath)
      try {
        await mkdir(stage, { recursive: true, mode: 0o700 })
        let downloadedBytes = 0
        for (const asset of engineManifest.assets) {
          if (controller.signal.aborted) throw new Error('Cancelled')
          const source = join(this.assetRoot, 'bergamot', asset.path)
          const actual = await hashFile(source)
          const info = await stat(source)
          if (actual !== asset.sha256 || info.size !== asset.sizeBytes) throw new NativeTranslationError(`Bundled engine asset verification failed: ${asset.path}`)
          const target = join(stage, asset.path)
          await mkdir(dirname(target), { recursive: true, mode: 0o700 })
          await copyFile(source, target)
          downloadedBytes += asset.sizeBytes
          updateOperation(operation.id, { phase: `Verified ${basename(asset.path)}`, downloadedBytes })
        }
        await mkdir(dirname(destination), { recursive: true, mode: 0o700 })
        const previous = `${destination}.previous-${operation.id}`
        const hadDestination = await stat(destination).then(() => true, () => false)
        if (hadDestination) await rename(destination, previous)
        try { await rename(stage, destination) } catch (error) { if (hadDestination) await rename(previous, destination); throw error }
        const db = this.database()
        try {
          db.prepare(`INSERT INTO translation_engine_installations (engine_id,version,location_id,relative_path,manifest_sha256,installed_at)
            VALUES (?,?,?,?,?,?) ON CONFLICT(engine_id) DO UPDATE SET version=excluded.version,location_id=excluded.location_id,relative_path=excluded.relative_path,manifest_sha256=excluded.manifest_sha256,installed_at=excluded.installed_at`)
            .run(ENGINE_ID, engineManifest.version, locationId, relativePath, sha256(JSON.stringify(engineManifest)), new Date().toISOString())
        } catch (error) {
          db.close()
          await rm(destination, { recursive: true, force: true })
          if (hadDestination) await rename(previous, destination)
          throw error
        } finally { if (db.open) db.close() }
        if (hadDestination) await rm(previous, { recursive: true, force: true })
        if (previousEngine && previousEngine.relative_path !== relativePath) {
          const old = await this.verifiedManagedPath(previousEngine.location_id, previousEngine.relative_path).catch(() => null)
          if (old) await rm(old.path, { recursive: true, force: true })
        }
        updateOperation(operation.id, { state: 'complete', phase: 'Engine installed', downloadedBytes: operation.totalBytes })
      } catch (error) {
        await rm(stage, { recursive: true, force: true }).catch(() => {})
        updateOperation(operation.id, { state: controller.signal.aborted ? 'cancelled' : 'failed', phase: 'Engine installation failed', error: error instanceof Error ? error.message : 'Engine installation failed.' })
      } finally { controllers.delete(operation.id); mutation = null }
    })()
    mutation = run
    return { operation: operation.id, started: true }
  }

  async downloadPack(directionId: string, locationId: string, replace = false) {
    const direction = directions.get(directionId)
    if (!direction) throw new NativeTranslationError('Choose one of the six supported English, Spanish, French or German directions.')
    const engine = this.databaseRows().engine
    if (!engine || engine.version !== engineManifest.version) throw new NativeTranslationError('Install or update the translation engine before adding language packs.')
    const root = await this.getRoot(locationId, true)
    const previousPack = this.databaseRows().packs.find((pack) => pack.direction === direction.id)
    const directoryRelative = `packs/${direction.id}/${direction.version}`
    const destination = join(root.realPath, directoryRelative)
    if (!replace && await stat(destination).then(() => true, () => false)) throw new NativeTranslationError('This language pack already exists at the selected location. Remove it first or choose another storage location.')
    const { operation, controller } = beginOperation('pack-download', directionId, direction.sizeBytes)
    const run = (async () => {
        // Stable partial folder lets a retry resume any source that supports HTTP Range.
        const stageRelative = `packs/${direction.id}/.partial-${direction.version}`
      const stage = join(root.realPath, stageRelative)
      try {
        await mkdir(stage, { recursive: true, mode: 0o700 })
        let aggregate = 0
        for (const artifact of direction.artifacts) {
          const complete = await stat(join(stage, artifact.name)).catch(() => null)
          const partial = await stat(join(stage, `${artifact.name}.tmp`)).catch(() => null)
          if (complete && complete.size <= artifact.sizeBytes) aggregate += complete.size
          else if (partial && partial.size <= artifact.sizeBytes) aggregate += partial.size
        }
        this.requireFreeSpace(root, Math.max(0, direction.sizeBytes - aggregate))
        aggregate = 0
        for (const artifact of direction.artifacts) {
          if (controller.signal.aborted) throw new Error('Cancelled')
          const filepath = join(stage, artifact.name)
          updateOperation(operation.id, { phase: `Downloading ${artifact.name}`, downloadedBytes: aggregate })
          await this.downloadArtifact({ url: artifact.url, filepath, signal: controller.signal, sha256: artifact.sha256, maxBytes: artifact.sizeBytes, timeout: 120000, allowedMimeTypes: [], onProgress: (progress) => updateOperation(operation.id, { downloadedBytes: aggregate + progress.downloadedBytes, totalBytes: direction.sizeBytes }) })
          const actual = await hashFile(filepath)
          const info = await stat(filepath)
          if (actual !== artifact.sha256 || info.size !== artifact.sizeBytes) throw new NativeTranslationError(`Integrity verification failed for ${artifact.name}. The incomplete file was discarded.`)
          aggregate += info.size
          updateOperation(operation.id, { downloadedBytes: aggregate, phase: `Verified ${artifact.name}` })
        }
        const manifest = { format: 'nomad-bergamot-pack-v1', engine: ENGINE_ID, engineVersion: engineManifest.version, direction: direction.id, version: direction.version, license: direction.license, artifacts: direction.artifacts.map(({ type, name, sizeBytes, sha256: digest }) => ({ type, name, sizeBytes, sha256: digest })) }
        await import('node:fs/promises').then(({ writeFile }) => writeFile(join(stage, 'nomad-translation-pack.json'), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 }))
        const backup = `${destination}.previous-${operation.id}`
        const hadDestination = await stat(destination).then(() => true, () => false)
        if (hadDestination) await rename(destination, backup)
        await mkdir(dirname(destination), { recursive: true, mode: 0o700 })
        try { await rename(stage, destination) } catch (error) { if (hadDestination) await rename(backup, destination); throw error }
        const db = this.database()
        try { db.prepare(`INSERT INTO translation_language_packs (direction,version,engine_version,location_id,relative_path,size_bytes,manifest_sha256,installed_at)
          VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(direction) DO UPDATE SET version=excluded.version,engine_version=excluded.engine_version,location_id=excluded.location_id,relative_path=excluded.relative_path,size_bytes=excluded.size_bytes,manifest_sha256=excluded.manifest_sha256,installed_at=excluded.installed_at`)
          .run(direction.id, direction.version, engineManifest.version, locationId, directoryRelative, direction.sizeBytes, sha256(JSON.stringify(manifest)), new Date().toISOString()) }
        catch (error) {
          db.close()
          await rm(destination, { recursive: true, force: true })
          if (hadDestination) await rename(backup, destination)
          throw error
        } finally { if (db.open) db.close() }
        if (hadDestination) await rm(backup, { recursive: true, force: true })
        if (previousPack && (previousPack.location_id !== locationId || previousPack.relative_path !== directoryRelative)) {
          const old = await this.verifiedManagedPath(previousPack.location_id, previousPack.relative_path).catch(() => null)
          if (old) await rm(old.path, { recursive: true, force: true })
        }
        updateOperation(operation.id, { state: 'complete', phase: 'Language pack installed', downloadedBytes: direction.sizeBytes })
      } catch (error) {
        // Preserve partial files under a clearly hidden resumable directory; cancellation and network errors can retry.
        const cancelled = controller.signal.aborted
        if (!cancelled && error instanceof Error && /integrity|sha-256 mismatch|exceeds size limit|invalid/i.test(error.message)) await rm(stage, { recursive: true, force: true }).catch(() => {})
        updateOperation(operation.id, { state: cancelled ? 'cancelled' : 'failed', phase: cancelled ? 'Download paused; retry can resume' : 'Language pack download failed', error: error instanceof Error ? error.message : 'Download failed.' })
      } finally { controllers.delete(operation.id); mutation = null }
    })()
    mutation = run
    return { operation: operation.id, started: true }
  }

  async cancelOperation(id: string) {
    const controller = controllers.get(id)
    if (!controller) throw new NativeTranslationError('This operation is no longer running.')
    updateOperation(id, { state: 'cancelling', phase: 'Cancelling…' })
    controller.abort()
    return operations.get(id)
  }

  operation(id: string) {
    return operations.get(id) ?? null
  }

  async removePack(directionId: string, confirmed: boolean) {
    if (!confirmed) throw new NativeTranslationError('Confirm removal of this language pack.')
    if (mutation) throw new NativeTranslationError('Wait for the current translation operation to finish before removing a language pack.')
    const db = this.database()
    try {
      const row = db.prepare('SELECT * FROM translation_language_packs WHERE direction = ?').get(directionId) as PackRow | undefined
      if (!row) throw new NativeTranslationError('Language pack is not installed.')
      const managed = await this.verifiedManagedPath(row.location_id, row.relative_path).catch(() => null)
      if (!managed) return this.status()
      const tombstone = `${managed.path}.removing-${randomUUID()}`
      await rename(managed.path, tombstone)
      try { db.prepare('DELETE FROM translation_language_packs WHERE direction = ?').run(directionId) }
      catch (error) { await rename(tombstone, managed.path); throw error }
      await rm(tombstone, { recursive: true, force: true })
    } finally { db.close() }
    return this.status()
  }

  async registry() {
    const state = await this.status()
    const registry: Record<string, unknown> = {}
    for (const direction of state.directions.filter((item) => item.installed)) {
      const row = this.databaseRows().packs.find((pack) => pack.direction === direction.id)!
      const managed = await this.verifiedManagedPath(row.location_id, row.relative_path).catch(() => null)
      if (!managed) continue
      const files: Record<string, unknown> = {}
      for (const artifact of direction.artifacts) files[artifact.type] = { name: `/api/translation/packs/${direction.id}/${artifact.type}`, size: artifact.sizeBytes, expectedSha256Hash: artifact.sha256 }
      registry[direction.id] = { from: direction.from, to: direction.to, files }
    }
    return registry
  }

  async asset(kind: 'engine' | 'pack', name: string, directionId?: string) {
    if (!safeRelative(name)) return null
    if (kind === 'engine') {
      const row = this.databaseRows().engine
      if (!row) return null
      const entry = engineManifest.assets.find((asset) => asset.path === name)
      if (!entry) return null
      const managed = await this.verifiedManagedPath(row.location_id, row.relative_path).catch(() => null)
      if (!managed) return null
      const path = join(managed.path, ...name.split('/'))
      if (await hashFile(path) !== entry.sha256) return null
      return { path, size: entry.sizeBytes, type: name.endsWith('.wasm') ? 'application/wasm' : name.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'application/octet-stream' }
    }
    const row = this.databaseRows().packs.find((pack) => pack.direction === directionId)
    const direction = directionId ? directions.get(directionId) : undefined
    if (!row || !direction) return null
    const artifact = direction.artifacts.find((file) => file.type === name)
    if (!artifact) return null
    const managed = await this.verifiedManagedPath(row.location_id, row.relative_path).catch(() => null)
    if (!managed) return null
    const path = join(managed.path, artifact.name)
    const info = await stat(path).catch(() => null)
    if (!info || info.size !== artifact.sizeBytes || await hashFile(path) !== artifact.sha256) return null
    return { path, size: info.size, type: 'application/octet-stream' }
  }

  async importPack(locationId: string, uploadedPath: string) {
    const info = await stat(uploadedPath)
    if (info.size > MAX_IMPORT_BYTES) throw new NativeTranslationError('The offline language package exceeds the 50 MiB limit.')
    const root = await this.getRoot(locationId, true)
    const archive = await JSZip.loadAsync(await readFile(uploadedPath), { checkCRC32: true })
    const manifestName = 'nomad-translation-pack.json'
    const entry = archive.file(manifestName)
    if (!entry) throw new NativeTranslationError('This ZIP does not contain an Operation OFFGRID translation package manifest.')
    const manifest = JSON.parse(await entry.async('string')) as { format: string; direction: string; version: string; artifacts: Array<{ type: PackType; name: string; sizeBytes: number; sha256: string }> }
    const direction = directions.get(manifest.direction)
    if (manifest.format !== 'nomad-bergamot-pack-v1' || !direction || manifest.version !== direction.version || manifest.artifacts.length !== 3) throw new NativeTranslationError('The translation package is not a supported, pinned language pack.')
    this.requireFreeSpace(root, direction.sizeBytes)
    const allowedNames = new Set([manifestName, ...direction.artifacts.map((artifact) => artifact.name)])
    for (const [name, item] of Object.entries(archive.files)) if (item.dir || !allowedNames.has(name)) throw new NativeTranslationError('The package contains unexpected files or archive paths.')
    const stageRelative = `packs/${direction.id}/.import-${randomUUID()}`
    const stage = join(root.realPath, stageRelative)
    await mkdir(dirname(stage), { recursive: true, mode: 0o700 })
    await mkdir(stage, { recursive: false, mode: 0o700 })
    try {
      for (const artifact of direction.artifacts) {
        const zipEntry = archive.file(artifact.name)
        const uncompressedSize = (zipEntry as unknown as { _data?: { uncompressedSize?: number } } | null)?._data?.uncompressedSize
        if (!zipEntry || uncompressedSize !== artifact.sizeBytes || artifact.sizeBytes > MAX_IMPORT_BYTES) throw new NativeTranslationError(`Package is missing a correctly sized ${artifact.type} artifact.`)
        const target = join(stage, artifact.name)
        const hash = createHash('sha256')
        let count = 0
        const limiter = new Transform({ transform(chunk: Buffer, _encoding, callback) {
          count += chunk.length
          if (count > artifact.sizeBytes) return callback(new Error('Artifact exceeded its declared size.'))
          hash.update(chunk)
          callback(null, chunk)
        } })
        await pipeline(zipEntry.nodeStream(), limiter, createWriteStream(target, { flags: 'wx', mode: 0o600 }))
        if (count !== artifact.sizeBytes || hash.digest('hex') !== artifact.sha256) throw new NativeTranslationError(`Integrity verification failed for ${artifact.name}.`)
      }
      const manifestPath = join(stage, manifestName)
      await import('node:fs/promises').then(({ writeFile }) => writeFile(manifestPath, JSON.stringify(manifest), { mode: 0o600 }))
      const destinationRelative = `packs/${direction.id}/${direction.version}`
      const destination = join(root.realPath, destinationRelative)
      const backup = `${destination}.previous-${randomUUID()}`
      const had = await stat(destination).then(() => true, () => false)
      if (had) await rename(destination, backup)
      await mkdir(dirname(destination), { recursive: true, mode: 0o700 })
      try { await rename(stage, destination) } catch (error) { if (had) await rename(backup, destination); throw error }
      const db = this.database()
      try { db.prepare(`INSERT INTO translation_language_packs (direction,version,engine_version,location_id,relative_path,size_bytes,manifest_sha256,installed_at)
        VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(direction) DO UPDATE SET version=excluded.version,engine_version=excluded.engine_version,location_id=excluded.location_id,relative_path=excluded.relative_path,size_bytes=excluded.size_bytes,manifest_sha256=excluded.manifest_sha256,installed_at=excluded.installed_at`)
        .run(direction.id, direction.version, engineManifest.version, locationId, destinationRelative, direction.sizeBytes, sha256(JSON.stringify(manifest)), new Date().toISOString()) }
      catch (error) {
        db.close()
        await rm(destination, { recursive: true, force: true })
        if (had) await rename(backup, destination)
        throw error
      } finally { if (db.open) db.close() }
      if (had) await rm(backup, { recursive: true, force: true })
      return this.status()
    } catch (error) {
      await rm(stage, { recursive: true, force: true }).catch(() => {})
      throw error
    }
  }

  async exportPack(directionId: string) {
    const row = this.databaseRows().packs.find((pack) => pack.direction === directionId)
    const direction = directions.get(directionId)
    if (!row || !direction) throw new NativeTranslationError('Language pack is not installed.')
    const root = await this.verifiedManagedPath(row.location_id, row.relative_path)
    const zip = new JSZip()
    zip.file('nomad-translation-pack.json', await readFile(join(root.path, 'nomad-translation-pack.json')))
    for (const artifact of direction.artifacts) zip.file(artifact.name, createReadStream(join(root.path, artifact.name)), { binary: true, compression: 'STORE' })
    return { stream: zip.generateNodeStream({ streamFiles: true, compression: 'STORE' }), filename: `nomad-${directionId}-${direction.version}.zip` }
  }
}

export const nativeTranslation = new NativeTranslationService()
