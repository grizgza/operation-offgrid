import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { copyFile, mkdir, readFile, realpath, writeFile, chmod, symlink, stat } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { statfs } from 'node:fs/promises'
import Database from 'better-sqlite3'
import { createBackup, estimateBackup, inspectRestore, restoreBackup, targetCompatibilityProfile, verifyBackup } from './backup-engine.mjs'

const home = process.env.HOME
const production = resolve(home, 'nomad-m2b')
const isolated = resolve(home, 'offgrid-5j4a-isolated-f41bb00')
const releaseRevision = 'f41bb001bf52d0323294116a832ebfe74887face'
const release = resolve(isolated, 'releases', releaseRevision)
const id = `${Date.now()}-${randomBytes(4).toString('hex')}`
const source = resolve(isolated, 'tmp', `6c2c1-source-${id}`)
const authorizedRoot = resolve(home, `offgrid-6c2c1-restores-${id}`)
const target = resolve(authorizedRoot, 'restored-state')
const sdAuthorizedRoot = await realpath(resolve(home, 'storage/external-1'))
const archiveRoot = resolve(sdAuthorizedRoot, `offgrid-6c2c1-${id}`)
const scratch = resolve(isolated, 'tmp', `6c2c1-scratch-${id}`)
const output = '/storage/emulated/0/Download/offgrid-6c2c1-core-drill.json'
const report = { milestone: '6C.2C.1', drillId: id, isolatedRoot: isolated, sourceRoot: source, restoreRoot: target, productionTouched: false, results: {} }
let appStarted = false

function assert(condition, message) { if (!condition) throw new Error(message) }
function hash(bytes) { return createHash('sha256').update(bytes).digest('hex') }
function bytesFree(path) { return statfs(path).then((s) => s.bavail * s.bsize) }
function run(command, args, env = process.env, timeout = 60_000) {
  const result = spawnSync(command, args, { encoding: 'utf8', env, timeout, maxBuffer: 4 * 1024 * 1024 })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} exit ${result.status}: ${(result.stderr || result.stdout || '').slice(-1500)}`)
  return result.stdout
}
async function health(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(2500) })
  const body = await response.text()
  return { status: response.status, body: body.slice(0, 100) }
}
function counts(path) {
  const db = new Database(path, { readonly: true, fileMustExist: true })
  try {
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((row) => row.name))
    const rowCount = (name) => tables.has(name) ? db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get().n : 0
    return {
      integrity: db.pragma('integrity_check', { simple: true }),
      userVersion: db.pragma('user_version', { simple: true }),
      ledgerRows: rowCount('adonis_schema'),
      notes: rowCount('native_notes'), notesTags: rowCount('native_notes_tags'),
      customCards: rowCount('custom_service_cards'), kvRows: rowCount('kv_store'),
    }
  } finally { db.close() }
}
function absolutePaths(value, found = new Set()) {
  if (typeof value === 'string' && value.startsWith('/')) found.add(value)
  else if (Array.isArray(value)) value.forEach((item) => absolutePaths(item, found))
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => absolutePaths(item, found))
  return found
}

try {
  delete process.env.APP_KEY
  assert(await realpath(isolated) === isolated, 'Retained isolated root identity failed')
  assert(await realpath(production) === production, 'Production root identity failed')
  assert(!(source.startsWith(`${production}/`) || production.startsWith(`${source}/`)), 'Source overlaps production')
  assert((await realpath(release)).startsWith(`${isolated}/releases/`), 'Compatible release escaped isolated root')
  assert((await readFile(join(release, 'release.json'), 'utf8')).includes(releaseRevision), 'Release revision mismatch')
  assert(await realpath(join(isolated, 'data/nomad.db')) !== await realpath(join(production, 'data/nomad.db')), 'Isolated DB aliases production')
  assert(await health('http://127.0.0.1:8080/api/health').then((x) => x.status === 200), 'Production health preflight failed')
  assert(await health('http://127.0.0.1:18080/api/health').then((x) => x.status === 200), 'Isolated baseline health failed')

  const [sourceKey, productionKey] = await Promise.all([
    readFile(join(isolated, 'config/app-key')),
    readFile(join(production, 'config/app-key')),
  ])
  assert(sourceKey.length >= 32 && !timingSafeEqual(sourceKey, productionKey), 'Isolated APP_KEY is not distinct from production')
  const baseline = counts(join(isolated, 'data/nomad.db'))
  assert(baseline.integrity === 'ok' && baseline.ledgerRows === 33, 'Isolated baseline database failed integrity/ledger check')
  const freeBefore = { internal: await bytesFree(home), microSD: await bytesFree(resolve(home, 'storage/external-1')) }
  assert(freeBefore.internal > 10 * 1024 ** 3 && freeBefore.microSD > 10 * 1024 ** 3, 'Storage below 10 GiB guard')
  report.storageBeforeBytes = freeBefore
  report.productionHealthBefore = await health('http://127.0.0.1:8080/api/health')
  report.baseline = { revision: releaseRevision, node: process.version, architecture: process.arch, database: baseline, appKeyDistinctFromProduction: true }
  report.results.backup = 'started'

  await mkdir(join(source, 'data'), { recursive: true, mode: 0o700 })
  await mkdir(join(source, 'config'), { recursive: true, mode: 0o700 })
  await mkdir(join(source, 'content-fixtures'), { recursive: true, mode: 0o700 })
  const srcDb = new Database(join(isolated, 'data/nomad.db'), { readonly: true, fileMustExist: true })
  try { await srcDb.backup(join(source, 'data/nomad.db')) } finally { srcDb.close() }
  await copyFile(join(isolated, 'config/app-key'), join(source, 'config/app-key'))
  await copyFile(join(isolated, 'config/storage-locations.json'), join(source, 'config/storage-locations.json'))
  await chmod(join(source, 'config/app-key'), 0o600)
  await chmod(join(source, 'config/storage-locations.json'), 0o600)
  const runtimeEnv = [
    `export NOMAD_HOME='${source}'`, `export NOMAD_STORAGE_PATH='${source}/data'`,
    `export DB_FILENAME='${source}/data/nomad.db'`, `export NOMAD_CONFIG_PATH='${source}/config'`,
    `export NOMAD_LOG_PATH='${source}/logs'`, "export HOST='127.0.0.1'", "export PORT='18100'",
    "export REDIS_HOST='127.0.0.1'", "export REDIS_PORT='16400'", 'export NOMAD_SERVICE_BACKEND=native',
  ].join('\n') + '\n'
  await writeFile(join(source, 'runtime.env'), runtimeEnv, { mode: 0o600, flag: 'wx' })
  const fixture = Buffer.from(`Synthetic 6C.2C.1 recovery fixture ${id}\n`)
  await writeFile(join(source, 'content-fixtures/recovery-fixture.txt'), fixture, { mode: 0o600, flag: 'wx' })
  const sharingConfig = Buffer.from(JSON.stringify({ enabled: false, storagePath: `${source}/shared` }, null, 2) + '\n')
  await writeFile(join(source, 'config/file-sharing.json'), sharingConfig, { mode: 0o600, flag: 'wx' })

  const fixtureDb = new Database(join(source, 'data/nomad.db'))
  try {
    const now = Date.now()
    fixtureDb.transaction(() => {
      fixtureDb.prepare('INSERT INTO native_notes (id,location_id,relative_path,title,tags_json,created_at,updated_at,revision,size_bytes,mtime_ms,ctime_ms,available) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(`synthetic-${id}`, 'internal-shared', `6c2c-test-${id}/recovery-fixture.md`, 'Synthetic recovery note', '["recovery","fixture"]', now, now, `rev-${id}`, fixture.length, now, now, 1)
      fixtureDb.prepare('INSERT INTO native_notes_tags (note_id,tag) VALUES (?,?)').run(`synthetic-${id}`, 'recovery')
      fixtureDb.prepare('INSERT INTO custom_service_cards (name,description,url,port,icon,accent_color,open_in_new_tab,availability_indicator,display_order,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
        .run(`Recovery fixture ${id}`, 'Synthetic only', 'http://127.0.0.1:18101/', 18101, 'IconWorld', '#4D5530', 1, 0, 999, new Date(now).toISOString(), new Date(now).toISOString())
      fixtureDb.prepare('INSERT INTO kv_store (key,value,created_at,updated_at) VALUES (?,?,?,?)')
        .run(`6c2c.synthetic.${id}`, 'preserved', new Date(now).toISOString(), new Date(now).toISOString())
    })()
  } finally { fixtureDb.close() }
  const srcCounts = counts(join(source, 'data/nomad.db'))
  assert(srcCounts.integrity === 'ok' && srcCounts.ledgerRows === baseline.ledgerRows && srcCounts.notes === 1 && srcCounts.notesTags === 1 && srcCounts.customCards === 1, 'Synthetic source fixtures failed checks')
  const registry = JSON.parse(await readFile(join(source, 'config/storage-locations.json'), 'utf8'))
  const externalReferences = [...absolutePaths(registry)].map((path) => ({ category: 'assigned-content', path }))
  const stateFiles = [
    { category: 'app-key', path: join(source, 'config/app-key') },
    { category: 'runtime-env', path: join(source, 'runtime.env') },
    { category: 'storage-registry', path: join(source, 'config/storage-locations.json') },
    { category: 'file-sharing-config', path: join(source, 'config/file-sharing.json') },
    { category: 'synthetic-content-fixture', path: join(source, 'content-fixtures/recovery-fixture.txt') },
  ]
  const plan = await estimateBackup({ databasePath: join(source, 'data/nomad.db'), stateFiles, externalReferences })
  await mkdir(scratch, { recursive: false, mode: 0o700 })
  const internalNeed = plan.privateTemporaryBytes + srcCounts.ledgerRows * 0 + (await stat(join(source, 'data/nomad.db'))).size * 2 + 8 * 1024 ** 2
  assert(freeBefore.internal > internalNeed && freeBefore.microSD > plan.estimatedArchiveBytes + 1024 * 1024, 'Estimated backup peak does not fit available storage')
  await mkdir(archiveRoot, { recursive: false, mode: 0o700 })
  const passphrase = randomBytes(32).toString('base64url')
  const created = await createBackup({
    runtimeRoot: source, databasePath: join(source, 'data/nomad.db'), destination: archiveRoot,
    authorizedRoot: sdAuthorizedRoot, applicationRoot: source, tempRoot: scratch,
    sourceRevision: releaseRevision, stateFiles, authConfigAbsent: true, externalReferences,
    serviceInventory: { redis: { installed: true, running: false, status: 'partial' }, kolibri: { installed: false }, qdrant: { installed: false }, copyparty: { installed: false } },
    passphrase,
  })
  const archivePath = join(archiveRoot, created.fileName)
  const verified = await verifyBackup({ filePath: archivePath, passphrase, tempRoot: scratch })
  assert(verified.databaseIntegrity === 'ok' && verified.migrationLedgerRows === 33 && verified.pairedConfigurationVerified, 'Encrypted bundle verification failed')
  report.backup = { fileName: created.fileName, bytes: created.bytes, sha256: created.sha256, integrity: verified.databaseIntegrity, migrationLedgerRows: verified.migrationLedgerRows, pairedConfigurationVerified: verified.pairedConfigurationVerified, externalReferences: externalReferences.length, estimate: { applicationStateBytes: plan.applicationStateBytes, estimatedArchiveBytes: plan.estimatedArchiveBytes, privateTemporaryBytes: plan.privateTemporaryBytes } }

  await mkdir(authorizedRoot, { recursive: false, mode: 0o700 })
  const targetProfile = await targetCompatibilityProfile({ databasePath: join(source, 'data/nomad.db'), revision: releaseRevision })
  const protectedRoots = [production, resolve(home, 'nomad-src-ai-a35452f'), isolated]
  const restorePlan = await inspectRestore({ filePath: archivePath, passphrase, tempRoot: scratch, target, authorizedRoot, protectedRoots, targetRuntime: targetProfile })
  assert(restorePlan.result === 'restore-plan-ready' && restorePlan.databaseIntegrity === 'ok', 'Restore plan failed')
  const restored = await restoreBackup({ filePath: archivePath, passphrase, tempRoot: scratch, target, authorizedRoot, protectedRoots, targetRuntime: targetProfile, confirmation: restorePlan.confirmation })
  assert(restored.result === 'restored-isolated-state' && restored.applicationActivated === false, 'Restore operation failed or activated unexpectedly')
  const restoredCounts = counts(join(target, 'data/nomad.db'))
  assert(JSON.stringify(restoredCounts) === JSON.stringify(srcCounts), 'Restored logical database content/counts differ')
  const restoredKey = await readFile(join(target, 'config/app-key'))
  assert(sourceKey.length === restoredKey.length && timingSafeEqual(sourceKey, restoredKey), 'APP_KEY preservation failed')
  const restoredRegistry = await readFile(join(target, 'config/storage-locations.json'))
  const sourceRegistry = await readFile(join(source, 'config/storage-locations.json'))
  assert(hash(sourceRegistry) === hash(restoredRegistry), 'Storage assignments did not restore byte-for-byte')
  const fileChecks = {}
  for (const relative of ['runtime.env', 'recovered-files/file-sharing-config/file-sharing.json', 'recovered-files/synthetic-content-fixture/recovery-fixture.txt']) {
    const restoredPath = join(target, relative)
    const sourcePath = relative === 'recovered-files/synthetic-content-fixture/recovery-fixture.txt' ? join(source, 'content-fixtures/recovery-fixture.txt')
      : relative === 'recovered-files/file-sharing-config/file-sharing.json' ? join(source, 'config/file-sharing.json')
        : join(source, relative)
    fileChecks[relative] = hash(await readFile(restoredPath)) === hash(await readFile(sourcePath))
    assert(fileChecks[relative], `${relative} fixture failed hash comparison`)
  }
  const reconnection = JSON.parse(await readFile(join(target, 'content-reconnection.json'), 'utf8'))
  assert(hash(Buffer.from(JSON.stringify(reconnection.assignments))) === hash(Buffer.from(JSON.stringify(registry))), 'External assignment metadata did not restore')
  const journal = JSON.parse(await readFile(join(target, 'RESTORE_JOURNAL.json'), 'utf8'))
  assert(journal.status === 'complete' && journal.backupId === created.backupId, 'Restore journal did not record complete transaction')
  report.restore = { result: restored.result, database: restoredCounts, appKeyPreserved: true, registryPreserved: true, fileChecks, restoreJournal: journal.status, externalAssignmentReportCount: reconnection.assignmentStatus.length, externalContentCopied: false }

  const installDir = join(target, 'install')
  await mkdir(installDir, { recursive: true, mode: 0o700 })
  await copyFile('/storage/emulated/0/Download/termux_core.sh', join(installDir, 'termux_core.sh'))
  await copyFile('/storage/emulated/0/Download/start_termux.sh', join(installDir, 'start_termux.sh'))
  await copyFile('/storage/emulated/0/Download/stop_termux.sh', join(installDir, 'stop_termux.sh'))
  const adminDir = join(target, 'admin')
  await mkdir(adminDir, { recursive: true, mode: 0o700 })
  await symlink(join(release, 'build'), join(adminDir, 'build'))
  await symlink(join(release, 'node_modules'), join(adminDir, 'node_modules'))
  await mkdir(join(target, 'config'), { recursive: true, mode: 0o700 })
  const launchEnv = [
    `export NOMAD_HOME='${target}'`, `export NOMAD_ENV_FILE='${target}/config/runtime.env'`,
    `export NOMAD_STORAGE_PATH='${target}/data'`, `export DB_FILENAME='${target}/data/nomad.db'`,
    `export NOMAD_CONFIG_PATH='${target}/config'`, `export NOMAD_LOG_PATH='${target}/logs'`,
    `export NOMAD_SHARED_FILES_PATH='${target}/shared'`, `export NOMAD_SUPERVISOR_PATH='${installDir}/termux_core.sh'`,
    "export HOST='127.0.0.1'", "export PORT='18100'", "export REDIS_HOST='127.0.0.1'", "export REDIS_PORT='16400'",
    'export NOMAD_SERVICE_BACKEND=native', 'export NOMAD_START_WORKER=false',
  ].join('\n') + '\n'
  await writeFile(join(target, 'config/runtime.env'), launchEnv, { mode: 0o600, flag: 'wx' })
  appStarted = true
  run('bash', [join(installDir, 'start_termux.sh')], { ...process.env, HOME: home, PREFIX: process.env.PREFIX, TERMUX_VERSION: process.env.TERMUX_VERSION }, 90_000)
  const testHealth = await health('http://127.0.0.1:18100/api/health')
  assert(testHealth.status === 200 && JSON.parse(testHealth.body).status === 'ok', 'Restored application health failed')
  const rootResponse = await fetch('http://127.0.0.1:18100/', { signal: AbortSignal.timeout(3000) })
  assert(rootResponse.status >= 200 && rootResponse.status < 400, 'Restored application root route failed')
  report.runtime = { managedStart: 'PASS', health: testHealth.status, rootRoute: rootResponse.status, loopbackUrl: 'http://127.0.0.1:18100', workerStarted: false, managedStop: 'pending' }
  run('bash', [join(installDir, 'stop_termux.sh')], { ...process.env, HOME: home, PREFIX: process.env.PREFIX, TERMUX_VERSION: process.env.TERMUX_VERSION }, 60_000)
  appStarted = false
  let stopped = false
  try { await health('http://127.0.0.1:18100/api/health') } catch { stopped = true }
  assert(stopped, 'Restored isolated app still answers after managed stop')
  report.runtime.managedStop = 'PASS'
  report.results.backupRestore = 'PASS'
  report.storageAfterBytes = { internal: await bytesFree(home), microSD: await bytesFree(resolve(home, 'storage/external-1')) }
  report.productionHealthAfter = await health('http://127.0.0.1:8080/api/health')
  assert(report.productionHealthAfter.status === 200, 'Production health changed')
  report.productionDatabaseAfter = counts(join(production, 'data/nomad.db'))
  assert(report.productionDatabaseAfter.integrity === 'ok', 'Production SQLite integrity failed')
  report.productionDatabaseTouched = false
  report.productionHealthAfter = { status: report.productionHealthAfter.status, body: report.productionHealthAfter.body }
  report.completedAt = new Date().toISOString()
  await writeFile(output, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 })
  console.log(JSON.stringify({ drillId: id, backupBytes: created.bytes, backupSha256: created.sha256, restore: restored.result, databaseIntegrity: restoredCounts.integrity, migrationLedgerRows: restoredCounts.ledgerRows, appKeyPreserved: true, fixtureChecks: fileChecks, appHealth: testHealth.status, managedStop: 'PASS', productionHealth: report.productionHealthAfter.status }))
} catch (error) {
  if (appStarted) {
    try { run('bash', [join(target, 'install/stop_termux.sh')], { ...process.env, HOME: home, PREFIX: process.env.PREFIX, TERMUX_VERSION: process.env.TERMUX_VERSION }, 60_000) } catch {}
  }
  report.results.backupRestore = 'FAIL'
  report.error = String(error?.message ?? error).replace(/(?:APP_KEY|passphrase|cookie|token)\s*[:=]\s*\S+/gi, '[redacted]')
  report.completedAt = new Date().toISOString()
  await writeFile(output, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 }).catch(() => {})
  console.error(`6C.2C.1 drill failed: ${report.error}`)
  process.exitCode = 1
}
