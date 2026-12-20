import { createHash, createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { open, lstat, realpath, mkdtemp, mkdir, readFile, writeFile, rename, unlink, rm, stat, statfs, copyFile, chmod } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Transform } from 'node:stream'
import * as tar from 'tar'
import Database from 'better-sqlite3'

const MAGIC = Buffer.from('OFFGRIDB')
const FORMAT_VERSION = 1
const CIPHER = 'AES-256-GCM'
const KDF = 'PBKDF2-HMAC-SHA256'
const KDF_ITERATIONS = 600_000
const TAG_BYTES = 16
const MAX_HEADER_BYTES = 8 * 1024
const MAX_MANIFEST_BYTES = 8 * 1024 * 1024

export const SERVICE_ADAPTERS = Object.freeze([
  { id: 'kiwix', identity: 'Kiwix', consistency: 'Service configuration is small; ZIM library is external content.', state: 'OFFGRID service metadata/config only; ZIM archives excluded.', pauseRequired: false },
  { id: 'maps', identity: 'Maps', consistency: 'Archive inventory and map metadata are separate from large PMTiles files.', state: 'Core map metadata and storage assignments; PMTiles excluded.', pauseRequired: false },
  { id: 'cyberchef', identity: 'CyberChef', consistency: 'Installed application assets are reproducible; user preferences are core state.', state: 'Core preferences only; installed assets reproducible.', pauseRequired: false },
  { id: 'ai', identity: 'Native AI', consistency: 'Conversations/preferences are core state; model files are large external content.', state: 'Core conversations/preferences; GGUF models and inference binaries excluded.', pauseRequired: false },
  { id: 'emulatorjs', identity: 'EmulatorJS', consistency: 'Game metadata/favorites are core DB state; ROMs/artwork may be external.', state: 'Core library metadata/preferences; ROMs and artwork excluded.', pauseRequired: false },
  { id: 'translation', identity: 'Translation', consistency: 'Installation and language-pack metadata are core state; model packs may be large.', state: 'Core metadata; translation packs excluded.', pauseRequired: false },
  { id: 'books', identity: 'Books', consistency: 'Reading progress is core DB state; books and PDFs are external files.', state: 'Core progress; books/PDFs excluded.', pauseRequired: false },
  { id: 'notes', identity: 'Notes', consistency: 'Native note/document state is in OFFGRID SQLite; separately managed attachments need inventory.', state: 'Core DB records; attachment roots require explicit file inventory.', pauseRequired: false },
  { id: 'file-manager', identity: 'Native File Manager', consistency: 'Storage assignments and authorization metadata are core state.', state: 'Core storage registry/settings; referenced files excluded.', pauseRequired: false },
  { id: 'copyparty', identity: 'Copyparty', consistency: 'Effective config and user shares may be outside the app DB; runtime inventory required.', state: 'No service-specific filesystem adapter proven; config path requires explicit inventory.', pauseRequired: true },
  { id: 'plex', identity: 'Plex configuration', consistency: 'OFFGRID connection configuration is core state; Plex server/media are external.', state: 'Core connection settings only; Plex database/media excluded.', pauseRequired: false },
  { id: 'redis', identity: 'Redis', consistency: 'A persistence snapshot must account for RDB/AOF mode and acknowledged writes.', state: 'No Redis snapshot is captured by this engine; requires a separately verified Redis adapter.', pauseRequired: true },
  { id: 'kolibri', identity: 'Kolibri', consistency: 'Pinned 0.20.0-beta1 dbbackup behavior is not available for inspection in this checkout.', state: 'No Kolibri database/content included; require same-version isolated dbbackup verification or separately approved managed pause.', pauseRequired: true },
])

export function adapterReport(inventory = {}) {
  return SERVICE_ADAPTERS.map((definition) => {
    const observed = inventory[definition.id] ?? {}
    const installed = observed.installed === true ? true : observed.installed === false ? false : null
    const requestedStatus = observed.status
    const status = installed === false ? 'not-installed' : requestedStatus === 'failed' ? 'failed' : requestedStatus === 'requires-pause' ? 'requires-pause' : installed === true ? 'metadata-only' : 'unsupported'
    return {
      ...definition,
      version: typeof observed.version === 'string' ? observed.version : null,
      installed,
      running: typeof observed.running === 'boolean' ? observed.running : null,
      backupSafeWhileRunning: observed.backupSafeWhileRunning === true,
      pauseRequired: observed.pauseRequired ?? definition.pauseRequired,
      requiredLocations: Array.isArray(observed.requiredLocations) ? observed.requiredLocations : [],
      estimatedBytes: Number.isSafeInteger(observed.estimatedBytes) && observed.estimatedBytes >= 0 ? observed.estimatedBytes : null,
      included: Array.isArray(observed.included) ? observed.included : [],
      excluded: Array.isArray(observed.excluded) ? observed.excluded : [definition.state],
      status,
    }
  })
}

function completeness(services) {
  if (services.some((service) => service.status === 'failed' || service.status === 'unsupported' || service.status === 'requires-pause' || service.status === 'not-assessed' || service.status === 'metadata-only')) return 'partial'
  if (services.every((service) => service.status === 'not-installed')) return 'core-only'
  if (services.every((service) => service.status === 'not-installed' || service.status === 'complete')) return 'complete'
  return 'partial'
}

function safeRelativePath(path) {
  if (typeof path !== 'string' || !path || path.includes('\\') || path.startsWith('/') || path.split('/').some((part) => !part || part === '.' || part === '..')) throw new Error('Unsafe archive member path')
  return path
}

function inside(child, parent) {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))
}

async function validateDestination({ destination, authorizedRoot, applicationRoot, termuxHome }) {
  if (!destination || !authorizedRoot || !isAbsolute(destination) || !isAbsolute(authorizedRoot)) throw new Error('Absolute destination and authorized root are required')
  const root = resolve(authorizedRoot)
  const dest = resolve(destination)
  const requestedRelative = relative(root, dest)
  if (requestedRelative.startsWith(`..${sep}`) || requestedRelative === '..' || isAbsolute(requestedRelative)) throw new Error('Destination escapes its authorized root')
  const rootInfo = await lstat(root)
  if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) throw new Error('Authorized destination root must be a real directory')
  let walk = root
  for (const component of requestedRelative.split(sep).filter(Boolean)) {
    walk = join(walk, component)
    const componentInfo = await lstat(walk)
    if (componentInfo.isSymbolicLink()) throw new Error('Symlink paths are not allowed')
  }
  const rootReal = await realpath(root)
  const destReal = await realpath(dest)
  if (!inside(destReal, rootReal)) throw new Error('Destination escapes its authorized root')
  if (applicationRoot && inside(destReal, await realpath(applicationRoot))) throw new Error('Backup destination must be outside the application release/runtime')
  if (termuxHome && inside(destReal, await realpath(termuxHome))) throw new Error('Backup destination must be outside Termux private storage for independent recovery')
  const info = await stat(destReal)
  if (!info.isDirectory()) throw new Error('Backup destination must be an existing directory')
  return destReal
}

function sha256File(path) {
  return new Promise((resolvePromise, reject) => {
    const hash = createHash('sha256')
    const input = createReadStream(path)
    input.on('error', reject)
    input.on('data', (chunk) => hash.update(chunk))
    input.on('end', () => resolvePromise(hash.digest('hex')))
  })
}

async function fingerprintStateInputs(items) {
  const fingerprints = []
  for (const item of items.filter((candidate) => candidate.include !== false)) {
    const source = resolve(item.path)
    const before = await lstat(source)
    if (before.isSymbolicLink() || !before.isFile()) throw new Error(`State input must be a regular non-symlink file: ${basename(source)}`)
    const digest = await sha256File(source)
    const after = await lstat(source)
    if (after.isSymbolicLink() || !after.isFile() || before.size !== after.size || before.mtimeMs !== after.mtimeMs || (before.mode & 0o777) !== (after.mode & 0o777)) throw new Error('Paired application configuration changed during capture')
    fingerprints.push({ category: item.category, source, size: after.size, mode: after.mode & 0o777, sha256: digest })
  }
  return fingerprints
}

function inspectSqlite(path) {
  const db = new Database(path, { readonly: true, fileMustExist: true })
  try {
    const integrity = db.pragma('integrity_check').map((row) => Object.values(row)[0])
    if (integrity.length !== 1 || integrity[0] !== 'ok') throw new Error('SQLite integrity check failed')
    const userVersion = db.pragma('user_version', { simple: true })
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((row) => row.name)
    const ledgerName = ['adonis_schema', 'adonis_schema_migrations', 'migrations'].find((name) => tables.includes(name)) ?? null
    if (!ledgerName) throw new Error('Required database migration ledger is missing; backup classification is unsupported')
    let ledger = { table: ledgerName, rowCount: null, sha256: null }
    if (ledgerName) {
      const rows = db.prepare(`SELECT * FROM "${ledgerName}" ORDER BY 1`).all()
      ledger = { table: ledgerName, rowCount: rows.length, sha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex') }
    }
    const tableCounts = Object.fromEntries(tables.map((name) => [name, db.prepare(`SELECT COUNT(*) AS count FROM "${name.replaceAll('"', '""')}"`).get().count]))
    return { integrity: 'ok', userVersion, tables, tableCounts, migrationLedger: ledger }
  } finally { db.close() }
}

export async function estimateBackup({ databasePath, stateFiles = [], externalReferences = [] }) {
  const database = await stat(databasePath)
  const wal = await stat(`${databasePath}-wal`).catch(() => null)
  let appBytes = database.size + (wal?.size ?? 0)
  for (const item of stateFiles) {
    if (item.include === false) continue
    if (!item.path || !isAbsolute(item.path)) throw new Error('State-file paths must be explicit absolute paths')
    appBytes += (await stat(item.path)).size
  }
  const external = []
  for (const item of externalReferences) {
    const info = item.path ? await stat(item.path).catch(() => null) : null
    external.push({ category: item.category ?? 'external-content', path: item.path ?? null, available: Boolean(info), estimatedBytes: info?.size ?? item.estimatedBytes ?? null, included: false, reason: item.reason ?? 'External content is referenced, not duplicated by the state backup.' })
  }
  const archiveOverheadBytes = Math.max(64 * 1024, stateFiles.length * 1024 + 16 * 1024)
  return { applicationStateBytes: appBytes, estimatedArchiveBytes: appBytes + archiveOverheadBytes, privateTemporaryBytes: (appBytes * 3) + archiveOverheadBytes, externalReferences: external }
}

async function addFile({ source, target, files, category, mode = null }) {
  const info = await lstat(source)
  if (info.isSymbolicLink() || !info.isFile()) throw new Error(`State input must be a regular non-symlink file: ${basename(source)}`)
  const targetPath = safeRelativePath(target)
  const destination = join(files.root, targetPath)
  await mkdir(dirname(destination), { recursive: true, mode: 0o700 })
  await copyFile(source, destination, 0x1)
  const finalMode = mode ?? (info.mode & 0o777)
  await chmod(destination, finalMode & 0o777)
  files.entries.push({ path: targetPath, category, sourceLocation: resolve(source), size: info.size, sha256: await sha256File(destination), mode: finalMode & 0o777 })
}

function canonicalHeader(header) { return Buffer.from(JSON.stringify(header), 'utf8') }

async function parseHeader(filePath) {
  const handle = await open(filePath, 'r')
  try {
    const prefix = Buffer.alloc(MAGIC.length + 4)
    const { bytesRead } = await handle.read(prefix, 0, prefix.length, 0)
    if (bytesRead !== prefix.length || !prefix.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Invalid or unsupported backup format')
    const headerLength = prefix.readUInt32BE(MAGIC.length)
    if (!headerLength || headerLength > MAX_HEADER_BYTES) throw new Error('Invalid backup header length')
    const buffer = Buffer.alloc(headerLength)
    const read = await handle.read(buffer, 0, headerLength, prefix.length)
    if (read.bytesRead !== headerLength) throw new Error('Truncated backup header')
    let header
    try { header = JSON.parse(buffer.toString('utf8')) } catch { throw new Error('Invalid backup header') }
    if (header.formatVersion !== FORMAT_VERSION) throw new Error('Unsupported backup format version')
    if (header.cipher !== CIPHER || header.kdf !== KDF || !Number.isSafeInteger(header.kdfIterations) || header.kdfIterations < KDF_ITERATIONS || header.kdfIterations > 1_000_000) throw new Error('Unsupported backup cryptography parameters')
    if (!/^[0-9a-f]{32}$/.test(header.saltHex) || !/^[0-9a-f]{24}$/.test(header.nonceHex)) throw new Error('Invalid backup cryptography parameters')
    const fileInfo = await handle.stat()
    const payloadOffset = prefix.length + headerLength
    if (fileInfo.size < payloadOffset + TAG_BYTES + 1) throw new Error('Truncated backup payload')
    const tag = Buffer.alloc(TAG_BYTES)
    const tagRead = await handle.read(tag, 0, TAG_BYTES, fileInfo.size - TAG_BYTES)
    if (tagRead.bytesRead !== TAG_BYTES) throw new Error('Truncated backup authentication tag')
    return { header, headerBytes: buffer, payloadOffset, payloadEnd: fileInfo.size - TAG_BYTES - 1, tag, totalBytes: fileInfo.size }
  } finally { await handle.close() }
}

async function decryptToTar(filePath, tarPath, passphrase) {
  if (typeof passphrase !== 'string' || Buffer.byteLength(passphrase, 'utf8') < 12) throw new Error('A recovery passphrase of at least 12 bytes is required')
  const { header, headerBytes, payloadOffset, payloadEnd, tag } = await parseHeader(filePath)
  const key = pbkdf2Sync(passphrase, Buffer.from(header.saltHex, 'hex'), header.kdfIterations, 32, 'sha256')
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(header.nonceHex, 'hex'))
  decipher.setAAD(headerBytes)
  decipher.setAuthTag(tag)
  try {
    await pipeline(createReadStream(filePath, { start: payloadOffset, end: payloadEnd }), decipher, createWriteStream(tarPath, { flags: 'wx', mode: 0o600 }))
  } catch {
    await unlink(tarPath).catch(() => {})
    throw new Error('Backup authentication failed: wrong passphrase or damaged archive')
  } finally { key.fill(0) }
  return header
}

async function listTarMembers(filePath) {
  const members = []
  const archiveBytes = (await stat(filePath)).size
  let contentBytes = 0
  await tar.t({ file: filePath, strict: true, onEntry: async (entry) => {
    const path = safeRelativePath(entry.path.replace(/\/$/, ''))
    if (!['File', 'Directory'].includes(entry.type)) throw new Error('Unsupported archive member type')
    if (!Number.isSafeInteger(entry.size) || entry.size < 0) throw new Error('Invalid archive member size')
    members.push({ path, size: entry.size, type: entry.type })
    contentBytes += entry.size
    if (contentBytes > archiveBytes) throw new Error('Tar member sizes exceed the encrypted archive payload')
    if (path === 'payload-manifest.json' && entry.size > MAX_MANIFEST_BYTES) throw new Error('Backup manifest exceeds supported size')
    const reader = entry.body.getReader()
    let bytes = 0
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
    }
    if (bytes !== entry.size) throw new Error('Truncated tar member')
    if (members.length > 100_000) throw new Error('Backup has too many members')
  } })
  return members
}

async function extractVerifiedTar(tarPath, destination) {
  const members = await listTarMembers(tarPath)
  await tar.x({ file: tarPath, cwd: destination, strict: true, preservePaths: false, filter: (path) => safeRelativePath(path.replace(/\/$/, '')) })
  return members
}

async function verifyFiles(root, manifest) {
  const actual = []
  for (const entry of manifest.files ?? []) {
    const path = safeRelativePath(entry.path)
    const full = join(root, path)
    const info = await lstat(full)
    if (info.isSymbolicLink() || !info.isFile() || info.size !== entry.size) throw new Error('Backup file inventory does not match payload')
    const digest = await sha256File(full)
    if (digest !== entry.sha256) throw new Error('Backup file checksum mismatch')
    actual.push(path)
  }
  const declared = (manifest.files ?? []).map((item) => item.path).sort()
  const memberPaths = (manifest.archiveMembers ?? []).slice().sort()
  if (JSON.stringify(declared) !== JSON.stringify(memberPaths)) throw new Error('Backup manifest member list is inconsistent')
  return actual
}

export async function createBackup(options) {
  const { databasePath, destination, authorizedRoot, applicationRoot, termuxHome, passphrase, signal } = options
  if (typeof passphrase !== 'string' || Buffer.byteLength(passphrase, 'utf8') < 12) throw new Error('A recovery passphrase of at least 12 bytes is required')
  const outputDir = await validateDestination({ destination, authorizedRoot, applicationRoot, termuxHome })
  const estimate = await estimateBackup(options)
  const destFs = await statfs(outputDir)
  const destAvailable = options.availableBytes ?? destFs.bavail * destFs.bsize
  const tempRoot = resolve(options.tempRoot ?? tmpdir())
  const tempFs = await statfs(tempRoot)
  const tempAvailable = options.tempAvailableBytes ?? tempFs.bavail * tempFs.bsize
  if (tempAvailable < estimate.privateTemporaryBytes) throw new Error('Insufficient private temporary storage for consistent backup assembly')
  const [destStat, tempStat] = await Promise.all([stat(outputDir), stat(tempRoot)])
  const sameFilesystem = destStat.dev === tempStat.dev
  if (sameFilesystem ? destAvailable < estimate.estimatedArchiveBytes + estimate.privateTemporaryBytes : destAvailable < estimate.estimatedArchiveBytes) throw new Error('Insufficient destination storage for estimated backup')
  options.onProgress?.({ phase: 'preflight-complete', plannedBytes: estimate.applicationStateBytes, estimatedArchiveBytes: estimate.estimatedArchiveBytes })
  const runtimeRoot = options.runtimeRoot ? await realpath(options.runtimeRoot) : null
  if (runtimeRoot && !inside(await realpath(databasePath), runtimeRoot)) throw new Error('Database path is outside the explicitly selected runtime root')
  if (typeof options.sourceRevision !== 'string' || !options.sourceRevision.trim() || options.sourceRevision === 'unknown') throw new Error('A verified source application revision is required')
  if (signal?.aborted) throw new Error('Backup creation interrupted before capture')
  const categories = (options.stateFiles ?? []).filter((item) => item.include !== false).map((item) => (item.category ?? '').toLowerCase())
  const missingRequired = ['app-key', 'runtime-env', 'storage-registry'].filter((category) => categories.filter((candidate) => candidate === category).length !== 1)
  if (missingRequired.length) throw new Error(`Required paired configuration categories are missing: ${missingRequired.join(', ')}`)
  const authConfigCount = categories.filter((category) => category === 'auth-config').length
  if (authConfigCount !== 1 && !(authConfigCount === 0 && options.authConfigAbsent === true)) throw new Error('Authentication configuration must be included once or explicitly recorded as absent/passwordless')
  const pairedInputsBefore = await fingerprintStateInputs(options.stateFiles ?? [])
  const backupId = options.backupId ?? randomBytes(16).toString('hex')
  if (!/^[a-zA-Z0-9][a-zA-Z0-9-]{7,63}$/.test(backupId)) throw new Error('Invalid backup identifier')
  const filename = `offgrid-state-${backupId}.ogb`
  const finalPath = join(outputDir, filename)
  if (await lstat(finalPath).catch(() => null)) throw new Error('Backup destination collision; existing file was not overwritten')
  const workRoot = await mkdtemp(join(options.tempRoot ?? tmpdir(), 'offgrid-backup-'))
  await chmod(workRoot, 0o700)
  const payloadDir = join(workRoot, 'payload')
  await mkdir(payloadDir, { mode: 0o700 })
  const files = { root: payloadDir, entries: [] }
  const partialPath = join(outputDir, `.${filename}.${randomBytes(6).toString('hex')}.partial`)
  let key
  try {
    const databaseCopy = join(payloadDir, 'state', 'database.sqlite')
    await mkdir(dirname(databaseCopy), { recursive: true, mode: 0o700 })
    const sourceDb = new Database(databasePath, { readonly: true, fileMustExist: true })
    options.onProgress?.({ phase: 'sqlite-snapshot', completed: 0 })
    let lastProgress = 0
    try { await sourceDb.backup(databaseCopy, { progress: (progress) => {
      const now = Date.now()
      if (now - lastProgress > 400 || progress.remainingPages === 0) {
        lastProgress = now
        options.onProgress?.({ phase: 'sqlite-snapshot', completedPages: progress.totalPages - progress.remainingPages, totalPages: progress.totalPages })
      }
    } }) } finally { sourceDb.close() }
    const databaseInfo = inspectSqlite(databaseCopy)
    const databaseStat = await stat(databaseCopy)
    files.entries.push({ path: 'state/database.sqlite', category: 'offgrid-database', sourceLocation: resolve(databasePath), size: databaseStat.size, sha256: await sha256File(databaseCopy), mode: 0o600 })
    for (const item of options.stateFiles ?? []) {
      if (item.include === false) continue
      const source = resolve(item.path)
      if (runtimeRoot && !inside(await realpath(source), runtimeRoot) && item.userManagedRoot !== true) throw new Error('State file is outside the selected runtime; explicitly classify approved app-managed roots')
      const keyPart = (item.category ?? 'configuration').replace(/[^a-zA-Z0-9_-]/g, '-')
      const target = `state/${keyPart}/${basename(source)}`
      await addFile({ source, target, files, category: keyPart, mode: item.mode ?? null })
    }
    for (const item of options.stateFiles.filter((candidate) => ['app-key', 'runtime-env'].includes(candidate.category.toLowerCase()))) {
      const sourceInfo = await lstat(item.path)
      if ((sourceInfo.mode & 0o077) !== 0) throw new Error(`Sensitive paired configuration must have private file permissions: ${item.category}`)
    }
    const appKeyEntry = files.entries.find((entry) => entry.category === 'app-key')
    if (!appKeyEntry || appKeyEntry.size === 0) throw new Error('The effective APP_KEY source must be included and non-empty')
    const appKeySource = options.stateFiles.find((item) => item.include !== false && item.category.toLowerCase() === 'app-key').path
    const runtimeEnvSource = options.stateFiles.find((item) => item.include !== false && item.category.toLowerCase() === 'runtime-env').path
    const effectiveKey = (await readFile(appKeySource, 'utf8')).trim()
    if (effectiveKey.length < 32) throw new Error('The persisted APP_KEY does not meet the application minimum length')
    const runtimeEnv = await readFile(runtimeEnvSource, 'utf8')
    const configuredKey = runtimeEnv.match(/^\s*(?:export\s+)?APP_KEY\s*=\s*(.*?)\s*$/m)?.[1]
    const configuredKeys = [configuredKey, process.env.APP_KEY].filter((value) => value !== undefined)
    for (const configured of configuredKeys) {
      const literalKey = configured.replace(/^(['"])(.*)\1$/, '$2')
      if (literalKey !== effectiveKey || /[$`\\]/.test(literalKey)) throw new Error('Configured APP_KEY could not be verified against the persisted key source')
    }
    const storageRegistryPath = options.stateFiles.find((item) => item.include !== false && item.category.toLowerCase() === 'storage-registry').path
    let storageAssignments
    try {
      const registry = JSON.parse(await readFile(storageRegistryPath, 'utf8'))
      storageAssignments = registry && typeof registry === 'object' && registry.assignments ? registry.assignments : registry
    } catch { throw new Error('The selected storage registry is not valid JSON and cannot be verified') }
    const pairedInputsAfter = await fingerprintStateInputs(options.stateFiles ?? [])
    if (JSON.stringify(pairedInputsBefore) !== JSON.stringify(pairedInputsAfter)) throw new Error('Paired application configuration changed during backup capture; no complete backup was published')
    const externalReferences = []
    for (const item of options.externalReferences ?? []) {
      const path = item.path ? resolve(item.path) : null
      const info = path ? await stat(path).catch(() => null) : null
      externalReferences.push({ category: item.category ?? 'external-content', path, available: Boolean(info), estimatedBytes: info?.size ?? item.estimatedBytes ?? null, included: false, reason: item.reason ?? 'External content is referenced, not duplicated in the application-state backup.' })
    }
    const services = adapterReport(options.serviceInventory ?? {})
    const archiveMembers = files.entries.map((item) => item.path).sort()
    const manifest = {
      format: 'OFFGRID-APPLICATION-STATE', formatVersion: FORMAT_VERSION, backupId,
      createdAt: new Date().toISOString(), sourceRevision: options.sourceRevision ?? 'unknown',
      runtime: { platform: process.platform, architecture: options.runtimeArchitecture ?? process.arch, nodeVersion: process.version, nativeModuleAbi: process.versions.modules },
      database: databaseInfo, includedCategories: [...new Set(files.entries.map((entry) => entry.category))].sort(),
      excludedCategories: options.excludedCategories ?? ['large offline content libraries', 'reproducible service binaries'],
      storageAssignments, authConfiguration: authConfigCount ? 'included' : 'explicitly-absent-passwordless', externalReferences,
      files: files.entries, archiveMembers, services,
      completeness: completeness(services),
      requiredRestorationPrerequisites: ['Compatible OFFGRID application and Node runtime', 'Exact APP_KEY bytes from this bundle', 'Reconnected assigned external content roots', 'Compatible optional services for any service state marked complete'],
      sourceDatabase: { schemaUserVersion: databaseInfo.userVersion, migrationLedger: databaseInfo.migrationLedger },
    }
    await writeFile(join(payloadDir, 'payload-manifest.json'), JSON.stringify(manifest), { mode: 0o600, flag: 'wx' })
    options.onProgress?.({ phase: 'archive-assembly', completedFiles: files.entries.length, totalFiles: files.entries.length })
    await tar.c({ cwd: payloadDir, file: join(workRoot, 'payload.tar'), portable: true, noMtime: true }, [...archiveMembers, 'payload-manifest.json'])
    await rm(payloadDir, { recursive: true, force: true })
    const salt = randomBytes(16)
    const nonce = randomBytes(12)
    const header = { formatVersion: FORMAT_VERSION, cipher: CIPHER, kdf: KDF, kdfIterations: KDF_ITERATIONS, saltHex: salt.toString('hex'), nonceHex: nonce.toString('hex') }
    const headerBytes = canonicalHeader(header)
    key = pbkdf2Sync(passphrase, salt, KDF_ITERATIONS, 32, 'sha256')
    const cipher = createCipheriv('aes-256-gcm', key, nonce)
    cipher.setAAD(headerBytes)
    const out = await open(partialPath, 'wx', 0o600)
    try {
      const prefix = Buffer.alloc(MAGIC.length + 4)
      MAGIC.copy(prefix)
      prefix.writeUInt32BE(headerBytes.length, MAGIC.length)
      await out.write(Buffer.concat([prefix, headerBytes]))
      await out.close()
      let encryptedBytes = 0
      const progress = new Transform({ transform(chunk, _encoding, callback) {
        encryptedBytes += chunk.length
        options.onProgress?.({ phase: 'encrypt', completedBytes: encryptedBytes, totalBytes: estimate.estimatedArchiveBytes })
        callback(null, chunk)
      } })
      options.onProgress?.({ phase: 'encrypt', completedBytes: 0, totalBytes: estimate.estimatedArchiveBytes })
      await pipeline(createReadStream(join(workRoot, 'payload.tar')), progress, cipher, createWriteStream(partialPath, { flags: 'a', mode: 0o600 }), { signal })
      const tagHandle = await open(partialPath, 'a', 0o600)
      try { await tagHandle.write(cipher.getAuthTag()); await tagHandle.sync() } finally { await tagHandle.close() }
    } catch (error) { await out.close().catch(() => {}); throw error }
    if (await stat(partialPath).then((s) => s.size) < 128) throw new Error('Encrypted backup output is incomplete')
    const completedHash = await sha256File(partialPath)
    options.onProgress?.({ phase: 'verify', completedBytes: 0 })
    try { await (options.verify ?? verifyBackup)({ filePath: partialPath, passphrase, tempRoot: options.tempRoot }) } catch (error) { throw new Error(`Backup verification failed before completion: ${error.message}`) }
    if (await lstat(finalPath).catch(() => null)) throw new Error('Backup destination collision; existing file was not overwritten')
    await rename(partialPath, finalPath)
    options.onProgress?.({ phase: 'complete', completedBytes: (await stat(finalPath)).size })
    const finalInfo = await stat(finalPath)
    const finalHash = await sha256File(finalPath)
    if (finalHash !== completedHash) throw new Error('Completed backup changed during finalization')
    return { backupId, fileName: filename, bytes: finalInfo.size, sha256: finalHash, completeness: manifest.completeness, includedFileCount: files.entries.length, database: { integrity: databaseInfo.integrity, migrationLedgerRows: databaseInfo.migrationLedger.rowCount }, estimatedArchiveBytes: estimate.estimatedArchiveBytes }
  } catch (error) {
    await unlink(partialPath).catch(() => {})
    throw error
  } finally {
    key?.fill(0)
    await rm(workRoot, { recursive: true, force: true })
  }
}

export async function verifyBackup({ filePath, passphrase, tempRoot = tmpdir() }) {
  const encryptedBytes = (await stat(filePath)).size
  const tempFs = await statfs(tempRoot)
  const available = tempFs.bavail * tempFs.bsize
  const temporaryNeed = encryptedBytes * 2 + 64 * 1024
  if (available < temporaryNeed) throw new Error('Insufficient private temporary storage to verify this backup safely')
  const root = await mkdtemp(join(tempRoot, 'offgrid-verify-'))
  const tarPath = join(root, 'payload.tar')
  const extracted = join(root, 'payload')
  await mkdir(extracted, { mode: 0o700 })
  try {
    const header = await decryptToTar(filePath, tarPath, passphrase)
    const members = await extractVerifiedTar(tarPath, extracted)
    const manifestPath = join(extracted, 'payload-manifest.json')
    const manifestInfo = await stat(manifestPath)
    if (manifestInfo.size > MAX_MANIFEST_BYTES) throw new Error('Backup manifest exceeds supported size')
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
    if (manifest.format !== 'OFFGRID-APPLICATION-STATE' || manifest.formatVersion !== FORMAT_VERSION || typeof manifest.backupId !== 'string') throw new Error('Invalid or unsupported encrypted backup manifest')
    const payloadMembers = members.filter((member) => member.path !== 'payload-manifest.json')
    if (payloadMembers.some((member) => member.type !== 'File')) throw new Error('Backup contains unsupported non-file members')
    const listed = payloadMembers.map(({ path }) => path).sort()
    if (JSON.stringify(listed) !== JSON.stringify((manifest.archiveMembers ?? []).slice().sort())) throw new Error('Backup archive membership does not match its manifest')
    await verifyFiles(extracted, manifest)
    const databaseEntry = manifest.files?.find((item) => item.path === 'state/database.sqlite')
    if (!databaseEntry) throw new Error('Required OFFGRID database is missing')
    const database = inspectSqlite(join(extracted, 'state/database.sqlite'))
    if (manifest.database?.integrity !== 'ok' || manifest.database.userVersion !== database.userVersion || JSON.stringify(manifest.database.tables) !== JSON.stringify(database.tables) || JSON.stringify(manifest.database.migrationLedger) !== JSON.stringify(database.migrationLedger)) throw new Error('Database schema or migration ledger does not match the encrypted manifest')
    const adapterStatuses = (manifest.services ?? []).map(({ id, status }) => ({ id, status }))
    const status = completeness(manifest.services ?? [])
    if (status !== manifest.completeness) throw new Error('Backup completeness classification is inconsistent')
    const pairedConfigurationVerified = ['app-key', 'runtime-env', 'storage-registry'].every((category) => manifest.files.filter((entry) => entry.category === category).length === 1) && (manifest.authConfiguration === 'explicitly-absent-passwordless' || manifest.files.filter((entry) => entry.category === 'auth-config').length === 1)
    if (!pairedConfigurationVerified) throw new Error('Required paired application identity/configuration is incomplete')
    return { result: status === 'complete' ? 'complete-verified' : status === 'core-only' ? 'core-only-verified' : 'partial', formatVersion: header.formatVersion, backupId: manifest.backupId, createdAt: manifest.createdAt, sourceRevision: manifest.sourceRevision, bytes: (await stat(filePath)).size, fileCount: manifest.files.length, databaseIntegrity: database.integrity, migrationLedgerRows: database.migrationLedger.rowCount, tableCounts: database.tableCounts, pairedConfigurationVerified, serviceStatuses: adapterStatuses, excludedCategoryCount: manifest.excludedCategories?.length ?? 0, externalReferenceCount: manifest.externalReferences?.length ?? 0, prerequisites: manifest.requiredRestorationPrerequisites ?? [], sha256: await sha256File(filePath) }
  } finally { await rm(root, { recursive: true, force: true }) }
}

export async function sanitizedSummary(verified) {
  return {
    result: verified.result, backupId: verified.backupId, formatVersion: verified.formatVersion,
    createdAt: verified.createdAt, sourceRevision: verified.sourceRevision,
    bytes: verified.bytes, fileCount: verified.fileCount, databaseIntegrity: verified.databaseIntegrity,
    migrationLedgerRows: verified.migrationLedgerRows, serviceStatuses: verified.serviceStatuses,
    tableCounts: verified.tableCounts, pairedConfigurationVerified: verified.pairedConfigurationVerified, excludedCategoryCount: verified.excludedCategoryCount, externalReferenceCount: verified.externalReferenceCount, sha256: verified.sha256,
  }
}
