import { createHash, createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { open, lstat, realpath, mkdtemp, mkdir, readFile, writeFile, rename, unlink, rm, stat, statfs, copyFile, chmod } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Transform } from 'node:stream'
import * as tar from 'tar'
import Database from 'better-sqlite3'
import { SERVICE_ADAPTERS, buildServiceReport, prepareServiceSnapshots, serviceRestoreLayout, validateServiceRestoreCompatibility, verifyServiceSnapshotFiles } from './service-state-adapters.mjs'

export { SERVICE_ADAPTERS }

const MAGIC = Buffer.from('OFFGRIDB')
const FORMAT_VERSION = 1
const CIPHER = 'AES-256-GCM'
const KDF = 'PBKDF2-HMAC-SHA256'
const KDF_ITERATIONS = 600_000
const TAG_BYTES = 16
const MAX_HEADER_BYTES = 8 * 1024
const MAX_MANIFEST_BYTES = 8 * 1024 * 1024

export function adapterReport(inventory = {}, snapshots = []) {
  return buildServiceReport(inventory, snapshots)
}

function completeness(services) {
  if (services.some((service) => service.status === 'failed' || service.status === 'unsupported' || service.status === 'requires-pause' || service.status === 'not-assessed' || service.status === 'metadata-only')) return 'partial'
  if (services.every((service) => service.status === 'not-installed')) return 'core-only'
  if (services.every((service) => service.status === 'not-installed' || service.status === 'complete')) return 'complete'
  return 'partial'
}

function safeRelativePath(path) {
  if (typeof path !== 'string' || !path || path.includes('\\') || path.includes('\0') || path.startsWith('/') || /^[a-zA-Z]:/.test(path) || path.split('/').some((part) => !part || part === '.' || part === '..')) throw new Error('Unsafe archive member path')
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

export async function estimateBackup({ databasePath, stateFiles = [], externalReferences = [], serviceSnapshots: snapshotInputs = [] }) {
  const serviceSnapshots = await prepareServiceSnapshots(snapshotInputs)
  const database = await stat(databasePath)
  const wal = await stat(`${databasePath}-wal`).catch(() => null)
  let appBytes = database.size + (wal?.size ?? 0)
  for (const item of stateFiles) {
    if (item.include === false) continue
    if (!item.path || !isAbsolute(item.path)) throw new Error('State-file paths must be explicit absolute paths')
    appBytes += (await stat(item.path)).size
  }
  for (const snapshot of serviceSnapshots) for (const component of snapshot.components ?? []) appBytes += component.size
  const external = []
  const serviceExternalReferences = serviceSnapshots.flatMap((snapshot) => (snapshot.externalReferences ?? []).map((item) => ({ ...item, category: item.category ?? `service-${snapshot.id}-content` })))
  for (const item of [...externalReferences, ...serviceExternalReferences]) {
    const info = item.path ? await stat(item.path).catch(() => null) : null
    external.push({ category: item.category ?? 'external-content', path: item.path ?? null, available: Boolean(info), estimatedBytes: info?.size ?? item.estimatedBytes ?? null, included: false, reason: item.reason ?? 'External content is referenced, not duplicated by the state backup.' })
  }
  const archiveOverheadBytes = Math.max(64 * 1024, (stateFiles.length + serviceSnapshots.reduce((sum, snapshot) => sum + (snapshot.components?.length ?? 0), 0)) * 1024 + 16 * 1024)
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
  if (!Array.isArray(manifest.files) || !Array.isArray(manifest.archiveMembers)) throw new Error('Backup file inventory is missing')
  const actual = []
  const seen = new Set()
  for (const entry of manifest.files ?? []) {
    if (!entry || typeof entry !== 'object' || typeof entry.category !== 'string' || !Number.isSafeInteger(entry.size) || entry.size < 0 || !/^[0-9a-f]{64}$/.test(entry.sha256)) throw new Error('Backup file inventory contains an invalid entry')
    const path = safeRelativePath(entry.path)
    if (seen.has(path)) throw new Error('Backup file inventory contains duplicate paths')
    seen.add(path)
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
  const serviceSnapshots = await prepareServiceSnapshots(options.serviceSnapshots ?? [])
  for (const snapshot of serviceSnapshots) {
    const observed = options.serviceInventory?.[snapshot.id] ?? {}
    if (observed.installed === false) throw new Error(`Cannot include ${snapshot.id} service state when inventory marks it absent`)
    if (observed.version && observed.version !== snapshot.version) throw new Error(`The ${snapshot.id} snapshot version does not match the service inventory`)
    if (snapshot.id === 'kolibri' && snapshot.status === 'staged' && observed.running === true) throw new Error('Kolibri must be stopped before an offline snapshot is packaged')
  }
  const estimate = await estimateBackup({ ...options, serviceSnapshots: options.serviceSnapshots ?? [] })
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
  const serviceInputFiles = serviceSnapshots.flatMap((snapshot) => (snapshot.components ?? []).map((component) => ({ category: `service-${snapshot.id}-${component.name}`, path: component.source, include: true })))
  const captureInputs = [...(options.stateFiles ?? []), ...serviceInputFiles]
  const pairedInputsBefore = await fingerprintStateInputs(captureInputs)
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
    for (const snapshot of serviceSnapshots) {
      for (const component of snapshot.components ?? []) {
        const target = snapshot.id === 'qdrant'
          ? `services/qdrant/collection-snapshot/${component.collectionName}/${component.basename}`
          : `services/${snapshot.id}/${component.name}/${component.basename}`
        await addFile({ source: component.source, target, files, category: `service-${snapshot.id}-${component.name}`, mode: 0o600 })
        const entry = files.entries.at(-1)
        entry.serviceId = snapshot.id
        entry.componentId = component.name
        entry.required = component.required
        if (component.collectionName) entry.collectionName = component.collectionName
        component.sha256 = entry.sha256
        component.archivePath = entry.path
      }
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
    const pairedInputsAfter = await fingerprintStateInputs(captureInputs)
    if (JSON.stringify(pairedInputsBefore) !== JSON.stringify(pairedInputsAfter)) throw new Error('Paired application configuration changed during backup capture; no complete backup was published')
    const externalReferences = []
    for (const item of options.externalReferences ?? []) {
      const path = item.path ? resolve(item.path) : null
      const info = path ? await stat(path).catch(() => null) : null
      externalReferences.push({ category: item.category ?? 'external-content', path, available: Boolean(info), estimatedBytes: info?.size ?? item.estimatedBytes ?? null, included: false, reason: item.reason ?? 'External content is referenced, not duplicated in the application-state backup.' })
    }
    const services = buildServiceReport(options.serviceInventory ?? {}, serviceSnapshots)
    const serviceSnapshotManifest = serviceSnapshots.map((snapshot) => ({
      id: snapshot.id, adapterVersion: snapshot.adapterVersion, version: snapshot.version, status: snapshot.status,
      capture: snapshot.capture ?? null, deviceIdentitySha256: snapshot.deviceIdentitySha256 ?? null,
      consistency: snapshot.consistency,
      components: (snapshot.components ?? []).map(({ name, basename: fileName, required, size, sha256, archivePath, collectionName }) => ({ name, basename: fileName, required, size, sha256, archivePath, ...(collectionName ? { collectionName } : {}) })),
      excluded: snapshot.excluded ?? [], externalReferences: snapshot.externalReferences ?? [],
    }))
    for (const reference of serviceSnapshots.flatMap((snapshot) => snapshot.externalReferences ?? [])) {
      externalReferences.push({ category: reference.category ?? `service-${serviceSnapshots.find((item) => item.externalReferences.includes(reference))?.id ?? 'external'}`, path: reference.path ?? null, available: Boolean(reference.path && await stat(reference.path).catch(() => null)), estimatedBytes: Number.isSafeInteger(reference.estimatedBytes) ? reference.estimatedBytes : null, included: false, reason: reference.reason ?? 'Optional-service content remains external to the state bundle.' })
    }
    const archiveMembers = files.entries.map((item) => item.path).sort()
    const manifest = {
      format: 'OFFGRID-APPLICATION-STATE', formatVersion: FORMAT_VERSION, backupId,
      createdAt: new Date().toISOString(), sourceRevision: options.sourceRevision ?? 'unknown',
      runtime: { platform: process.platform, architecture: options.runtimeArchitecture ?? process.arch, nodeVersion: process.version, nativeModuleAbi: process.versions.modules },
      database: databaseInfo, includedCategories: [...new Set(files.entries.map((entry) => entry.category))].sort(),
      excludedCategories: options.excludedCategories ?? ['large offline content libraries', 'reproducible service binaries'],
      storageAssignments, authConfiguration: authConfigCount ? 'included' : 'explicitly-absent-passwordless', externalReferences,
      files: files.entries, archiveMembers, services, serviceSnapshots: serviceSnapshotManifest,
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
    await verifyServiceSnapshotFiles(manifest, manifest.files)
    for (const snapshot of manifest.serviceSnapshots ?? []) {
      const row = manifest.services?.find((service) => service.id === snapshot.id)
      if (!row || row.status !== snapshot.status || row.version !== snapshot.version) throw new Error('Service adapter summary does not match its included state snapshot')
    }
    const databaseEntry = manifest.files?.find((item) => item.path === 'state/database.sqlite')
    if (!databaseEntry) throw new Error('Required OFFGRID database is missing')
    const database = inspectSqlite(join(extracted, 'state/database.sqlite'))
    if (manifest.database?.integrity !== 'ok' || manifest.database.userVersion !== database.userVersion || JSON.stringify(manifest.database.tables) !== JSON.stringify(database.tables) || JSON.stringify(manifest.database.migrationLedger) !== JSON.stringify(database.migrationLedger)) throw new Error('Database schema or migration ledger does not match the encrypted manifest')
    const adapterStatuses = (manifest.services ?? []).map(({ id, status }) => ({ id, status }))
    const status = completeness(manifest.services ?? [])
    if (status !== manifest.completeness) throw new Error('Backup completeness classification is inconsistent')
    const pairedConfigurationVerified = ['app-key', 'runtime-env', 'storage-registry'].every((category) => manifest.files.filter((entry) => entry.category === category).length === 1) && (manifest.authConfiguration === 'explicitly-absent-passwordless' || manifest.files.filter((entry) => entry.category === 'auth-config').length === 1)
    if (!pairedConfigurationVerified) throw new Error('Required paired application identity/configuration is incomplete')
    return { result: status === 'complete' ? 'complete-verified' : status === 'core-only' ? 'core-only-verified' : 'partial', formatVersion: header.formatVersion, backupId: manifest.backupId, createdAt: manifest.createdAt, sourceRevision: manifest.sourceRevision, runtime: manifest.runtime, database: { ...database, ledger: database.migrationLedger }, bytes: (await stat(filePath)).size, fileCount: manifest.files.length, databaseIntegrity: database.integrity, migrationLedgerRows: database.migrationLedger.rowCount, tableCounts: database.tableCounts, pairedConfigurationVerified, serviceStatuses: adapterStatuses, serviceCoverage: (manifest.services ?? []).map(({ id, status, excluded, consistency }) => ({ id, status, excluded: Array.isArray(excluded) ? excluded.filter(x => typeof x === 'string') : [], consistency: typeof consistency === 'string' ? consistency : undefined })), excludedCategories: manifest.excludedCategories ?? [], serviceSnapshotStatuses: (manifest.serviceSnapshots ?? []).map(({ id, status, version, adapterVersion }) => ({ id, status, version, adapterVersion })), excludedCategoryCount: manifest.excludedCategories?.length ?? 0, externalReferenceCount: manifest.externalReferences?.length ?? 0, prerequisites: manifest.requiredRestorationPrerequisites ?? [], sha256: await sha256File(filePath) }
  } finally { await rm(root, { recursive: true, force: true }) }
}

export async function sanitizedSummary(verified) {
  return {
    result: verified.result, backupId: verified.backupId, formatVersion: verified.formatVersion,
    createdAt: verified.createdAt, sourceRevision: verified.sourceRevision,
    bytes: verified.bytes, fileCount: verified.fileCount, databaseIntegrity: verified.databaseIntegrity,
    migrationLedgerRows: verified.migrationLedgerRows, serviceStatuses: verified.serviceStatuses, serviceCoverage: verified.serviceCoverage, excludedCategories: verified.excludedCategories, serviceSnapshotStatuses: verified.serviceSnapshotStatuses,
    runtime: verified.runtime, database: verified.database ? { integrity: verified.database.integrity, userVersion: verified.database.userVersion, migrationLedger: verified.database.migrationLedger, tables: verified.database.tables } : undefined,
    tableCounts: verified.tableCounts, pairedConfigurationVerified: verified.pairedConfigurationVerified, excludedCategoryCount: verified.excludedCategoryCount, externalReferenceCount: verified.externalReferenceCount, sha256: verified.sha256,
  }
}

function assertRestoreManifest(manifest) {
  if (manifest.format !== 'OFFGRID-APPLICATION-STATE' || manifest.formatVersion !== FORMAT_VERSION || typeof manifest.backupId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9-]{7,63}$/.test(manifest.backupId)) throw new Error('Invalid or unsupported encrypted backup manifest')
  if (!manifest.runtime || !['linux', 'darwin', 'android', 'win32', 'freebsd'].includes(manifest.runtime.platform) || typeof manifest.runtime.architecture !== 'string' || typeof manifest.runtime.nodeVersion !== 'string' || typeof manifest.runtime.nativeModuleAbi !== 'string') throw new Error('Backup runtime compatibility metadata is missing or unsupported')
  if (!Array.isArray(manifest.externalReferences) || !Array.isArray(manifest.files)) throw new Error('Backup restoration metadata is incomplete')
  if (!manifest.database || !Array.isArray(manifest.database.tables) || !manifest.database.migrationLedger || !Number.isSafeInteger(manifest.database.userVersion)) throw new Error('Backup database compatibility metadata is incomplete')
}

async function verifiedPayload({ filePath, passphrase, tempRoot }) {
  const bundleBytes = (await stat(filePath)).size
  const tempCapacity = await statfs(tempRoot)
  if (tempCapacity.bavail * tempCapacity.bsize < bundleBytes * 2 + 128 * 1024) throw new Error('Insufficient private temporary storage to inspect this backup safely')
  const root = await mkdtemp(join(tempRoot, 'offgrid-restore-inspect-'))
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
    assertRestoreManifest(manifest)
    const payloadMembers = members.filter((member) => member.path !== 'payload-manifest.json')
    if (payloadMembers.some((member) => member.type !== 'File')) throw new Error('Backup contains unsupported non-file members')
    const listed = payloadMembers.map(({ path }) => path).sort()
    if (JSON.stringify(listed) !== JSON.stringify(manifest.archiveMembers.slice().sort())) throw new Error('Backup archive membership does not match its manifest')
    await verifyFiles(extracted, manifest)
    await verifyServiceSnapshotFiles(manifest, manifest.files)
    for (const snapshot of manifest.serviceSnapshots ?? []) {
      const row = manifest.services?.find((service) => service.id === snapshot.id)
      if (!row || row.status !== snapshot.status || row.version !== snapshot.version) throw new Error('Service adapter summary does not match its included state snapshot')
    }
    const databaseEntry = manifest.files.find((item) => item.path === 'state/database.sqlite')
    if (!databaseEntry) throw new Error('Required OFFGRID database is missing')
    const databasePath = join(extracted, 'state/database.sqlite')
    const database = inspectSqlite(databasePath)
    if (manifest.database.integrity !== 'ok' || manifest.database.userVersion !== database.userVersion || JSON.stringify(manifest.database.tables) !== JSON.stringify(database.tables) || JSON.stringify(manifest.database.migrationLedger) !== JSON.stringify(database.migrationLedger)) throw new Error('Database schema or migration ledger does not match the encrypted manifest')
    const categories = ['app-key', 'runtime-env', 'storage-registry']
    for (const category of categories) if (manifest.files.filter((entry) => entry.category === category).length !== 1) throw new Error(`Required paired configuration category is missing or duplicated: ${category}`)
    if (manifest.authConfiguration === 'included' && manifest.files.filter((entry) => entry.category === 'auth-config').length !== 1) throw new Error('Authentication configuration is missing or duplicated')
    if (!['included', 'explicitly-absent-passwordless'].includes(manifest.authConfiguration)) throw new Error('Authentication configuration state is unsupported')
    const keyEntry = manifest.files.find((entry) => entry.category === 'app-key')
    const envEntry = manifest.files.find((entry) => entry.category === 'runtime-env')
    const persistedKey = (await readFile(join(extracted, safeRelativePath(keyEntry.path)), 'utf8')).trim()
    if (!persistedKey || persistedKey.length < 32) throw new Error('Backup application identity is incomplete')
    const env = await readFile(join(extracted, safeRelativePath(envEntry.path)), 'utf8')
    const envKey = env.match(/^\s*(?:export\s+)?APP_KEY\s*=\s*(.*?)\s*$/m)?.[1]
    if (envKey !== undefined && envKey.replace(/^(['"])(.*)\1$/, '$2') !== persistedKey) throw new Error('Configuration and database identity pairing could not be verified')
    const bytes = manifest.files.reduce((sum, entry) => sum + entry.size, 0)
    return { root, tarPath, extracted, header, manifest, database, databasePath, expandedBytes: bytes, cleanup: () => rm(root, { recursive: true, force: true }) }
  } catch (error) {
    await rm(root, { recursive: true, force: true })
    throw error
  }
}

function canonicalCompatibleMetadata(manifest, targetRuntime) {
  const required = ['platform', 'architecture', 'nodeMajor', 'nativeModuleAbi', 'revision', 'databaseUserVersion', 'migrationLedgerRows', 'migrationLedgerSha256']
  for (const key of required) if (targetRuntime?.[key] === undefined || targetRuntime[key] === null || targetRuntime[key] === '') throw new Error(`Target compatibility metadata is required: ${key}`)
  const sourceNodeMajor = Number(String(manifest.runtime.nodeVersion).replace(/^v/, '').split('.')[0])
  const checks = [
    ['platform', manifest.runtime.platform, targetRuntime.platform],
    ['architecture', manifest.runtime.architecture, targetRuntime.architecture],
    ['Node major', sourceNodeMajor, Number(targetRuntime.nodeMajor)],
    ['native module ABI', String(manifest.runtime.nativeModuleAbi), String(targetRuntime.nativeModuleAbi)],
    ['application revision', manifest.sourceRevision, targetRuntime.revision],
    ['database user_version', manifest.database.userVersion, Number(targetRuntime.databaseUserVersion)],
    ['migration ledger row count', manifest.database.migrationLedger.rowCount, Number(targetRuntime.migrationLedgerRows)],
    ['migration ledger digest', manifest.database.migrationLedger.sha256, targetRuntime.migrationLedgerSha256],
  ]
  const mismatch = checks.find(([, source, target]) => source !== target)
  if (mismatch) throw new Error(`Backup is incompatible with the selected target: ${mismatch[0]} differs`)
  return Object.fromEntries(checks.map(([name, , value]) => [name, value]))
}

// Compare a fresh installation's schema and migration identities to an authenticated
// archive. Fresh migration timestamps and batch numbers may differ from production.
export async function freshRecoveryProfile({ filePath, passphrase, tempRoot = tmpdir(), databasePath, revision }) {
  const payload = await verifiedPayload({ filePath, passphrase, tempRoot })
  try {
    const target = await targetCompatibilityProfile({ databasePath, revision })
    const readSchema = (path, ledger) => {
      const db = new Database(path, { readonly: true, fileMustExist: true })
      try {
        const schema = db.prepare("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name").all()
        const columns = db.prepare('PRAGMA table_info("' + ledger.replaceAll('"', '""') + '")').all()
        if (!columns.some(column => column.name === 'name')) throw new Error('Unsupported migration ledger')
        const names = db.prepare('SELECT name FROM "' + ledger.replaceAll('"', '""') + '" ORDER BY name').all().map(row => row.name)
        if (names.some(name => typeof name !== 'string' || !name) || new Set(names).size !== names.length) throw new Error('Invalid migration identities')
        return { schema, names }
      } finally { db.close() }
    }
    const sourceLedger = payload.database.migrationLedger
    const targetDatabase = inspectSqlite(databasePath)
    if (sourceLedger.table !== targetDatabase.migrationLedger.table ||
        payload.database.userVersion !== targetDatabase.userVersion) throw new Error('Database schema version differs')
    const source = readSchema(payload.databasePath, sourceLedger.table)
    const fresh = readSchema(databasePath, targetDatabase.migrationLedger.table)
    if (JSON.stringify(source.schema) !== JSON.stringify(fresh.schema) ||
        JSON.stringify(source.names) !== JSON.stringify(fresh.names)) throw new Error('Fresh database schema or migration identities differ')
    const profile = { ...target, migrationLedgerRows: sourceLedger.rowCount, migrationLedgerSha256: sourceLedger.sha256 }
    // Also enforce the archive's platform, ABI, revision and schema version.
    canonicalCompatibleMetadata(payload.manifest, profile)
    return { profile, checks: { schemaIdentical: true, migrationNamesIdentical: true,
      migrationCount: source.names.length, archiveAuthenticated: true,
      ledgerMetadata: 'The profile uses the authenticated archive ledger after verifying fresh schema and migration names.' } }
  } finally { await payload.cleanup() }
}

export async function targetCompatibilityProfile({ databasePath, revision, architecture = process.arch }) {
  if (!databasePath || !isAbsolute(databasePath) || typeof revision !== 'string' || !revision.trim() || revision === 'unknown') throw new Error('An absolute target schema database and verified target application revision are required')
  const database = inspectSqlite(databasePath)
  return {
    platform: process.platform,
    architecture,
    nodeMajor: Number(process.versions.node.split('.')[0]),
    nativeModuleAbi: process.versions.modules,
    revision,
    databaseUserVersion: database.userVersion,
    migrationLedgerRows: database.migrationLedger.rowCount,
    migrationLedgerSha256: database.migrationLedger.sha256,
  }
}

function assertSafeRestoreTarget({ target, authorizedRoot, protectedRoots }) {
  if (!target || !authorizedRoot || !isAbsolute(target) || !isAbsolute(authorizedRoot)) throw new Error('Absolute target and authorized isolated root are required')
  if (!Array.isArray(protectedRoots) || protectedRoots.length === 0) throw new Error('At least one protected production or application root is required')
  const root = resolve(authorizedRoot)
  const destination = resolve(target)
  const rel = relative(root, destination)
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error('Restore target must be a new child of its authorized isolated root')
  return (async () => {
    const rootInfo = await lstat(root)
    if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) throw new Error('Authorized isolated root must be a real directory')
    for (const protectedRoot of protectedRoots ?? []) {
      if (!isAbsolute(protectedRoot)) throw new Error('Protected production roots must be absolute')
      const normalized = resolve(protectedRoot)
      if (inside(destination, normalized) || inside(normalized, destination)) throw new Error('Restore target overlaps a protected production or application path')
    }
    let walk = root
    for (const component of rel.split(sep).filter(Boolean)) {
      walk = join(walk, component)
      const info = await lstat(walk).catch((error) => error.code === 'ENOENT' ? null : Promise.reject(error))
      if (info?.isSymbolicLink()) throw new Error('Symlink paths are not allowed in the restore target')
      if (info && walk === destination) throw new Error('Restore target already exists; existing installations are never overwritten')
      if (info && !info.isDirectory()) throw new Error('Restore target path contains a non-directory component')
    }
    const rootReal = await realpath(root)
    const parentReal = await realpath(dirname(destination))
    if (!inside(parentReal, rootReal)) throw new Error('Restore target escapes its authorized isolated root')
    const realTarget = join(parentReal, basename(destination))
    for (const protectedRoot of protectedRoots ?? []) {
      const protectedReal = await realpath(resolve(protectedRoot)).catch((error) => error.code === 'ENOENT' ? resolve(protectedRoot) : Promise.reject(error))
      if (inside(realTarget, protectedReal) || inside(protectedReal, realTarget)) throw new Error('Restore target overlaps a protected production or application path')
    }
    return { target: realTarget, authorizedRoot: rootReal }
  })()
}

function restoreConfirmation({ archiveSha256, target, backupId, targetRuntime, targetServices = {} }) {
  const payload = JSON.stringify({ archiveSha256, target: resolve(target), backupId, targetRuntime, targetServices })
  return `RESTORE-${createHash('sha256').update(payload).digest('hex').slice(0, 16).toUpperCase()}`
}

async function unavailableLocationReport(manifest, extractedRoot) {
  const references = []
  for (const item of manifest.externalReferences) {
    const path = typeof item.path === 'string' && isAbsolute(item.path) ? item.path : null
    const info = path ? await stat(path).catch(() => null) : null
    references.push({ category: item.category ?? 'external-content', path: item.path ?? null, available: Boolean(info), estimatedBytes: item.estimatedBytes ?? null, included: false, reason: item.reason ?? 'Content is external to this state backup; reconnect its original authorized location.' })
  }
  const registryEntry = manifest.files.find((entry) => entry.category === 'storage-registry')
  let assignments = manifest.storageAssignments ?? {}
  if (registryEntry) {
    try { assignments = JSON.parse(await readFile(join(extractedRoot, safeRelativePath(registryEntry.path)), 'utf8')) } catch { throw new Error('Restored storage registry could not be parsed') }
  }
  const assignmentPaths = []
  const visit = (value, category = 'assigned-content') => {
    if (typeof value === 'string' && isAbsolute(value)) assignmentPaths.push({ category, path: value })
    else if (Array.isArray(value)) for (const item of value) visit(item, category)
    else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) visit(item, key)
  }
  visit(assignments)
  const assignmentStatus = []
  for (const item of assignmentPaths) {
    const info = await stat(item.path).catch(() => null)
    assignmentStatus.push({ category: item.category, path: item.path, available: Boolean(info?.isDirectory()), reconnected: false })
  }
  return { assignments, assignmentStatus, externalReferences: references, note: 'External content is not copied, relocated, or redirected. Reconnect only the original authorized locations.' }
}

// Read-only compatibility assessment for the browser. No target is created and no
// restore confirmation is issued. Actual restoration remains a separate CLI action.
export async function planBackupCompatibility({ filePath, passphrase, tempRoot = tmpdir(), targetRuntime, targetServices = {} }) {
  const payload = await verifiedPayload({ filePath, passphrase, tempRoot })
  try {
    let compatibility = null
    const blockers = []
    try { compatibility = canonicalCompatibleMetadata(payload.manifest, targetRuntime) }
    catch (error) { blockers.push(error.message) }
    try { validateServiceRestoreCompatibility(payload.manifest.serviceSnapshots ?? [], targetServices) }
    catch (error) { blockers.push(error.message) }
    return {
      result: blockers.length ? 'compatibility-review-required' : 'compatibility-verified',
      backupId: payload.manifest.backupId, sourceRevision: payload.manifest.sourceRevision,
      databaseIntegrity: payload.database.integrity, migrationLedgerRows: payload.database.migrationLedger.rowCount,
      expandedBytes: payload.expandedBytes, externalReferenceCount: payload.manifest.externalReferences.length,
      optionalServices: serviceRestoreLayout(payload.manifest.serviceSnapshots ?? []),
      serviceCoverage: (payload.manifest.services ?? []).map(({ id, status }) => ({ id, status })),
      compatibility, blockers,
      instructions: 'Use the OFFGRID backup CLI on an isolated target after reviewing compatibility, external assignments and service recovery instructions. Browser restoration is disabled.',
    }
  } finally { await payload.cleanup() }
}

export async function inspectRestore({ filePath, passphrase, tempRoot = tmpdir(), target, authorizedRoot, protectedRoots = [], targetRuntime, targetServices = {}, targetAvailableBytes: availableOverride, tempAvailableBytes: tempOverride }) {
  if (!target || !authorizedRoot) throw new Error('A selected target and authorized isolated root are required for restoration planning')
  const safeTarget = await assertSafeRestoreTarget({ target, authorizedRoot, protectedRoots })
  const payload = await verifiedPayload({ filePath, passphrase, tempRoot })
  try {
    const compatibility = canonicalCompatibleMetadata(payload.manifest, targetRuntime)
    validateServiceRestoreCompatibility(payload.manifest.serviceSnapshots ?? [], targetServices)
    const targetFs = await statfs(dirname(safeTarget.target))
    const targetAvailableBytes = availableOverride ?? targetFs.bavail * targetFs.bsize
    const tempFs = await statfs(tempRoot)
    const tempAvailableBytes = tempOverride ?? tempFs.bavail * tempFs.bsize
    const stagingBytes = payload.expandedBytes + 256 * 1024
    const tempRequiredBytes = (await stat(payload.tarPath)).size + 128 * 1024
    if (targetAvailableBytes < stagingBytes) throw new Error('Insufficient target storage for staged restoration')
    if (tempAvailableBytes < tempRequiredBytes) throw new Error('Insufficient private temporary storage for authenticated extraction')
    const sha256 = await sha256File(filePath)
    return {
      result: 'restore-plan-ready', backupId: payload.manifest.backupId, sourceRevision: payload.manifest.sourceRevision,
      formatVersion: payload.manifest.formatVersion, fileCount: payload.manifest.files.length,
      expandedBytes: payload.expandedBytes, targetAvailableBytes, stagingBytes, tempRequiredBytes, tempAvailableBytes,
      databaseIntegrity: payload.database.integrity, databaseUserVersion: payload.database.userVersion,
      migrationLedger: payload.database.migrationLedger, tableCounts: payload.database.tableCounts,
      compatibility, externalReferenceCount: payload.manifest.externalReferences.length,
      optionalServices: serviceRestoreLayout(payload.manifest.serviceSnapshots ?? []),
      sha256, target: safeTarget.target,
      confirmation: restoreConfirmation({ archiveSha256: sha256, target: safeTarget.target, backupId: payload.manifest.backupId, targetRuntime, targetServices }),
    }
  } finally { await payload.cleanup() }
}

function restoredRelativePath(entry) {
  const original = safeRelativePath(entry.path)
  const filename = basename(original)
  if (entry.serviceId === 'copyparty' && entry.componentId === 'file-sharing-config') return `recovered-services/copyparty/config/${filename}`
  if (entry.serviceId === 'kolibri' && typeof entry.componentId === 'string') return `recovered-services/kolibri/${entry.componentId}/${filename}`
  if (entry.serviceId === 'qdrant' && typeof entry.collectionName === 'string') return `recovered-services/qdrant/collections/${entry.collectionName}/${filename}`
  if (entry.category === 'app-key') return 'config/app-key'
  if (entry.category === 'runtime-env') return 'runtime.env'
  if (entry.category === 'storage-registry') return 'config/storage-locations.json'
  if (entry.category === 'auth-config') return `config/auth/${filename}`
  return `recovered-files/${entry.category.replace(/[^a-zA-Z0-9_-]/g, '-')}/${filename}`
}

async function writeRestoreJournal(path, data) {
  const temporary = `${path}.tmp`
  await writeFile(temporary, JSON.stringify(data, null, 2), { mode: 0o600, flag: 'wx' })
  await rename(temporary, path)
}

export async function restoreBackup({ filePath, passphrase, target, authorizedRoot, protectedRoots = [], targetRuntime, targetServices = {}, confirmation, tempRoot = tmpdir(), signal, onProgress }) {
  const plan = await inspectRestore({ filePath, passphrase, tempRoot, target, authorizedRoot, protectedRoots, targetRuntime, targetServices })
  if (confirmation !== plan.confirmation) throw new Error('Restore confirmation does not match the selected archive, target and compatibility profile')
  const safeTarget = await assertSafeRestoreTarget({ target, authorizedRoot, protectedRoots })
  const payload = await verifiedPayload({ filePath, passphrase, tempRoot })
  const restoreId = randomBytes(12).toString('hex')
  const stage = join(safeTarget.authorizedRoot, `.offgrid-restore-incomplete-${restoreId}`)
  const journalPath = join(stage, 'RESTORE_JOURNAL.json')
  let renamed = false
  try {
    const compatibility = canonicalCompatibleMetadata(payload.manifest, targetRuntime)
    validateServiceRestoreCompatibility(payload.manifest.serviceSnapshots ?? [], targetServices)
    const sha256 = await sha256File(filePath)
    if (sha256 !== plan.sha256 || safeTarget.target !== plan.target) throw new Error('Archive or restore target changed after planning; create a new plan')
    await mkdir(stage, { mode: 0o700 })
    await chmod(stage, 0o700)
    await writeRestoreJournal(journalPath, { format: 'OFFGRID-RESTORE-JOURNAL', version: 1, status: 'incomplete', restoreId, backupId: payload.manifest.backupId, archiveSha256: sha256, target: safeTarget.target, startedAt: new Date().toISOString(), completedAt: null })
    onProgress?.({ phase: 'staging', completedFiles: 0, totalFiles: payload.manifest.files.length })
    const databaseDestination = join(stage, 'data/nomad.db')
    await mkdir(dirname(databaseDestination), { recursive: true, mode: 0o700 })
    await copyFile(payload.databasePath, databaseDestination, 0x1)
    await chmod(databaseDestination, 0o600)
    for (const [index, entry] of payload.manifest.files.entries()) {
      if (signal?.aborted) throw new Error('Restoration interrupted; the isolated staging directory is marked incomplete')
      if (entry.path === 'state/database.sqlite') continue
      const destinationRelative = restoredRelativePath(entry)
      if (destinationRelative === 'data/nomad.db') throw new Error('Backup contains an unsupported duplicate database member')
      const source = join(payload.extracted, safeRelativePath(entry.path))
      const destination = join(stage, destinationRelative)
      if (!inside(destination, stage)) throw new Error('Restored file path escapes private staging')
      await mkdir(dirname(destination), { recursive: true, mode: 0o700 })
      await copyFile(source, destination, 0x1)
      await chmod(destination, entry.serviceId || entry.category === 'app-key' || entry.category === 'runtime-env' || entry.category === 'auth-config' ? 0o600 : (entry.mode & 0o600) || 0o600)
      if (await sha256File(destination) !== entry.sha256) throw new Error('Restored file checksum verification failed')
      onProgress?.({ phase: 'staging', completedFiles: index + 1, totalFiles: payload.manifest.files.length })
    }
    const restoredDb = inspectSqlite(databaseDestination)
    if (restoredDb.integrity !== 'ok' || restoredDb.userVersion !== payload.database.userVersion || JSON.stringify(restoredDb.migrationLedger) !== JSON.stringify(payload.database.migrationLedger)) throw new Error('Restored database integrity or migration ledger verification failed')
    const contentReport = await unavailableLocationReport(payload.manifest, payload.extracted)
    await writeFile(join(stage, 'content-reconnection.json'), JSON.stringify(contentReport, null, 2), { mode: 0o600, flag: 'wx' })
    const serviceRecovery = serviceRestoreLayout(payload.manifest.serviceSnapshots ?? [])
    await writeFile(join(stage, 'optional-services-reconnection.json'), JSON.stringify(serviceRecovery, null, 2), { mode: 0o600, flag: 'wx' })
    await writeFile(join(stage, 'RESTORE_METADATA.json'), JSON.stringify({ format: 'OFFGRID-RESTORED-APPLICATION-STATE', version: 1, backupId: payload.manifest.backupId, sourceRevision: payload.manifest.sourceRevision, restoredAt: new Date().toISOString(), targetRuntime: compatibility, database: { integrity: restoredDb.integrity, userVersion: restoredDb.userVersion, migrationLedger: restoredDb.migrationLedger }, includedCategories: [...new Set(payload.manifest.files.map((entry) => entry.category))].sort(), excludedCategories: payload.manifest.excludedCategories ?? [], externalReferenceCount: payload.manifest.externalReferences.length, optionalServices: (payload.manifest.services ?? []).map(({ id, status }) => ({ id, status })), optionalServiceRecovery: serviceRecovery.map(({ id, status, version, activation, sameDeviceOnly }) => ({ id, status, version, activation, sameDeviceOnly })), applicationActivated: false }, null, 2), { mode: 0o600, flag: 'wx' })
    if (signal?.aborted) throw new Error('Restoration interrupted; the isolated staging directory is marked incomplete')
    await writeRestoreJournal(journalPath, { format: 'OFFGRID-RESTORE-JOURNAL', version: 1, status: 'incomplete', phase: 'ready-to-publish', restoreId, backupId: payload.manifest.backupId, archiveSha256: sha256, target: safeTarget.target, startedAt: new Date().toISOString(), completedAt: null })
    const finalInfo = await lstat(safeTarget.target).catch((error) => error.code === 'ENOENT' ? null : Promise.reject(error))
    if (finalInfo) throw new Error('Restore target appeared during staging; existing installations are never overwritten')
    await rename(stage, safeTarget.target)
    renamed = true
    await writeRestoreJournal(join(safeTarget.target, 'RESTORE_JOURNAL.json'), { format: 'OFFGRID-RESTORE-JOURNAL', version: 1, status: 'complete', restoreId, backupId: payload.manifest.backupId, archiveSha256: sha256, target: safeTarget.target, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() })
    onProgress?.({ phase: 'complete', completedFiles: payload.manifest.files.length, totalFiles: payload.manifest.files.length })
    return { result: 'restored-isolated-state', restoreId, backupId: payload.manifest.backupId, sourceRevision: payload.manifest.sourceRevision, target: safeTarget.target, fileCount: payload.manifest.files.length, databaseIntegrity: restoredDb.integrity, migrationLedgerRows: restoredDb.migrationLedger.rowCount, includedCategories: [...new Set(payload.manifest.files.map((entry) => entry.category))].sort(), unavailableExternalReferenceCount: contentReport.externalReferences.filter((entry) => !entry.available).length, optionalServices: serviceRecovery.map(({ id, status, version, activation }) => ({ id, status, version, activation })), applicationActivated: false, journal: join(safeTarget.target, 'RESTORE_JOURNAL.json') }
  } catch (error) {
    const journalBase = await lstat(stage).catch(() => null) ? stage : renamed ? safeTarget.target : null
    if (journalBase) {
      await writeRestoreJournal(join(journalBase, 'RESTORE_JOURNAL.json'), { format: 'OFFGRID-RESTORE-JOURNAL', version: 1, status: 'incomplete', restoreId, backupId: payload.manifest.backupId, archiveSha256: await sha256File(filePath).catch(() => null), target: safeTarget.target, startedAt: new Date().toISOString(), completedAt: null, error: error.message.replace(/(?:APP_KEY|passphrase|cookie|token)\s*[:=]\s*\S+/gi, '[redacted]') }).catch(() => {})
    }
    throw error
  } finally {
    await payload.cleanup()
  }
}
