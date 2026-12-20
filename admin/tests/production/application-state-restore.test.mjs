import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink, stat, rename } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash, createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto'
import Database from 'better-sqlite3'
import { createBackup, inspectRestore, restoreBackup, targetCompatibilityProfile, verifyBackup } from '../../scripts/backup-engine.mjs'

const passphrase = 'synthetic-independent-restore-passphrase'
let root
let runtime
let protectedProduction
let fixtureVault
let isolatedRoot
let backupPath
let targetRuntime
let verified

function sha256(data) { return createHash('sha256').update(data).digest('hex') }

function octal(value, width) { return Buffer.from(`${value.toString(8).padStart(width - 1, '0')}\0`) }
function tarEntry(name, type = '0', link = '') {
  const block = Buffer.alloc(512)
  block.write(name, 0, 100, 'utf8')
  octal(0o600, 8).copy(block, 100)
  octal(0, 8).copy(block, 108)
  octal(0, 8).copy(block, 116)
  octal(0, 12).copy(block, 124)
  octal(0, 12).copy(block, 136)
  block.fill(0x20, 148, 156)
  block[156] = type.charCodeAt(0)
  block.write(link, 157, 100, 'utf8')
  block.write('ustar\0', 257, 6, 'binary')
  block.write('00', 263, 2, 'ascii')
  const checksum = block.reduce((sum, byte) => sum + byte, 0)
  octal(checksum, 8).copy(block, 148)
  return Buffer.concat([block, Buffer.alloc(1024)])
}
function sealTar(tarData, destination) {
  const header = { formatVersion: 1, cipher: 'AES-256-GCM', kdf: 'PBKDF2-HMAC-SHA256', kdfIterations: 600_000, saltHex: randomBytes(16).toString('hex'), nonceHex: randomBytes(12).toString('hex') }
  const aad = Buffer.from(JSON.stringify(header), 'utf8')
  const prefix = Buffer.alloc(12)
  Buffer.from('OFFGRIDB').copy(prefix)
  prefix.writeUInt32BE(aad.length, 8)
  const key = pbkdf2Sync(passphrase, Buffer.from(header.saltHex, 'hex'), header.kdfIterations, 32, 'sha256')
  const cipher = createCipheriv('aes-256-gcm', key, Buffer.from(header.nonceHex, 'hex'))
  cipher.setAAD(aad)
  const encrypted = Buffer.concat([cipher.update(tarData), cipher.final(), cipher.getAuthTag()])
  key.fill(0)
  return writeFile(destination, Buffer.concat([prefix, aad, encrypted]))
}

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'offgrid-restore-test-'))
  runtime = join(root, 'source-runtime')
  protectedProduction = join(root, 'production')
  fixtureVault = join(root, 'vault')
  isolatedRoot = join(root, 'isolated')
  for (const path of [runtime, protectedProduction, fixtureVault, isolatedRoot]) await mkdir(path)
  const databasePath = join(runtime, 'data', 'nomad.db')
  await mkdir(join(runtime, 'data'))
  const db = new Database(databasePath)
  db.exec(`
    CREATE TABLE adonis_schema (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
    CREATE TABLE settings (id INTEGER PRIMARY KEY, key TEXT NOT NULL, value TEXT NOT NULL);
    CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT, body TEXT);
    CREATE TABLE custom_service_cards (id INTEGER PRIMARY KEY, title TEXT, href TEXT);
    INSERT INTO adonis_schema(name) VALUES ('001_initial'), ('002_notes');
    INSERT INTO users(email) VALUES ('fixture@example.invalid');
    INSERT INTO settings(key,value) VALUES ('theme','dark');
    INSERT INTO notes(title,body) VALUES ('Recovery note','synthetic content');
    INSERT INTO custom_service_cards(title,href) VALUES ('Fixture card','/fixture');
  `)
  db.close()

  const configRoot = join(runtime, 'config')
  await mkdir(configRoot)
  const key = 'synthetic-app-key-value-at-least-32-bytes'
  const registry = { assignments: { books: join(root, 'external-books'), maps: join(root, 'missing-maps') } }
  await mkdir(registry.assignments.books)
  const stateFiles = []
  for (const [category, name, content] of [
    ['app-key', 'app-key', key],
    ['runtime-env', '.nomad_env', `APP_KEY=${key}\nAPP_ENV=isolated-fixture\n`],
    ['storage-registry', 'storage-locations.json', JSON.stringify(registry)],
    ['auth-config', 'administrator', 'synthetic-auth-hash-and-policy'],
    ['notes-attachment', 'user-created.txt', 'synthetic-user-file'],
  ]) {
    const path = join(configRoot, name)
    await writeFile(path, content, { mode: 0o600 })
    stateFiles.push({ category, path })
  }
  backupPath = join(fixtureVault, 'fixture.ogb')
  const created = await createBackup({
    runtimeRoot: runtime, databasePath, stateFiles, destination: fixtureVault, authorizedRoot: fixtureVault,
    applicationRoot: runtime, passphrase, sourceRevision: 'synthetic-restore-revision', runtimeArchitecture: process.arch,
    backupId: 'restore-fixture-0001', tempRoot: root, authConfigAbsent: false,
    serviceInventory: Object.fromEntries(['kiwix','maps','cyberchef','ai','emulatorjs','translation','books','notes','file-manager','copyparty','plex','redis','kolibri'].map((id) => [id, { installed: false }])),
    externalReferences: [{ category: 'books', path: registry.assignments.books }, { category: 'maps', path: registry.assignments.maps }],
  })
  assert.ok(created.bytes > 0)
  backupPath = join(fixtureVault, created.fileName)
  verified = await verifyBackup({ filePath: backupPath, passphrase, tempRoot: root })
  targetRuntime = {
    platform: verified.runtime.platform, architecture: verified.runtime.architecture,
    nodeMajor: Number(verified.runtime.nodeVersion.replace(/^v/, '').split('.')[0]),
    nativeModuleAbi: verified.runtime.nativeModuleAbi, revision: verified.sourceRevision,
    databaseUserVersion: verified.database.userVersion,
    migrationLedgerRows: verified.database.migrationLedger.rowCount,
    migrationLedgerSha256: verified.database.migrationLedger.sha256,
  }
})

after(async () => { await rm(root, { recursive: true, force: true }) })

function restoreOptions(target) {
  return { filePath: backupPath, passphrase, target, authorizedRoot: isolatedRoot, protectedRoots: [protectedProduction], targetRuntime, tempRoot: root }
}

test('plans and independently restores identity, config, database, records and included user files', async () => {
  const target = join(isolatedRoot, 'restored-offgrid-fixture')
  const unavailableSource = join(root, 'source-runtime-unavailable')
  await rename(runtime, unavailableSource)
  const plan = await inspectRestore(restoreOptions(target))
  assert.equal(plan.result, 'restore-plan-ready')
  assert.equal(plan.databaseIntegrity, 'ok')
  assert.equal(plan.migrationLedger.rowCount, 2)
  assert.equal(plan.externalReferenceCount, 2)
  assert.equal(JSON.stringify(plan).includes('synthetic-app-key-value'), false)

  const result = await restoreBackup({ ...restoreOptions(target), confirmation: plan.confirmation })
  await rename(unavailableSource, runtime)
  assert.equal(result.result, 'restored-isolated-state')
  assert.equal(result.applicationActivated, false)
  assert.equal(result.databaseIntegrity, 'ok')
  assert.equal(result.migrationLedgerRows, 2)
  assert.equal(result.unavailableExternalReferenceCount, 1)

  const key = (await readFile(join(target, 'config/app-key'), 'utf8')).trim()
  const env = await readFile(join(target, 'runtime.env'), 'utf8')
  assert.equal(key, 'synthetic-app-key-value-at-least-32-bytes')
  assert.match(env, /APP_KEY=synthetic-app-key-value-at-least-32-bytes/)
  assert.equal((await stat(join(target, 'config/app-key'))).mode & 0o777, 0o600)
  assert.equal(await readFile(join(target, 'config/storage-locations.json'), 'utf8'), await readFile(join(runtime, 'config/storage-locations.json'), 'utf8'))
  assert.equal(await readFile(join(target, 'config/auth/administrator'), 'utf8'), 'synthetic-auth-hash-and-policy')
  assert.equal(await readFile(join(target, 'recovered-files/notes-attachment/user-created.txt'), 'utf8'), 'synthetic-user-file')
  assert.equal(sha256(await readFile(join(target, 'recovered-files/notes-attachment/user-created.txt'))), sha256(Buffer.from('synthetic-user-file')))
  const db = new Database(join(target, 'data/nomad.db'), { readonly: true })
  assert.deepEqual(db.pragma('integrity_check').map((row) => Object.values(row)[0]), ['ok'])
  assert.equal(db.prepare('SELECT email FROM users').get().email, 'fixture@example.invalid')
  assert.equal(db.prepare('SELECT value FROM settings WHERE key=?').get('theme').value, 'dark')
  assert.equal(db.prepare('SELECT title FROM notes').get().title, 'Recovery note')
  assert.equal(db.prepare('SELECT title FROM custom_service_cards').get().title, 'Fixture card')
  assert.deepEqual(db.prepare('SELECT name FROM adonis_schema ORDER BY id').all().map((row) => row.name), ['001_initial', '002_notes'])
  db.close()
  const connections = JSON.parse(await readFile(join(target, 'content-reconnection.json'), 'utf8'))
  assert.equal(connections.assignmentStatus.find((entry) => entry.category === 'books').available, true)
  assert.equal(connections.assignmentStatus.find((entry) => entry.category === 'maps').available, false)
  assert.equal(connections.externalReferences.filter((entry) => entry.available).length, 1)
  const journal = JSON.parse(await readFile(result.journal, 'utf8'))
  assert.equal(journal.status, 'complete')
  assert.equal(JSON.stringify(result).includes(passphrase), false)
  assert.equal(JSON.stringify(journal).includes('synthetic-app-key-value'), false)
})

test('target compatibility profile reports only schema/runtime fingerprints', async () => {
  const profile = await targetCompatibilityProfile({ databasePath: join(runtime, 'data/nomad.db'), revision: 'synthetic-restore-revision' })
  assert.equal(profile.revision, 'synthetic-restore-revision')
  assert.equal(profile.migrationLedgerRows, 2)
  assert.match(profile.migrationLedgerSha256, /^[0-9a-f]{64}$/)
  assert.equal(JSON.stringify(profile).includes('fixture@example.invalid'), false)
})

test('stages version-matched Kolibri state inactive and rejects version or device identity mismatch', async () => {
  const captureRoot = join(root, 'kolibri-capture-fixture')
  await mkdir(captureRoot)
  const dump = join(captureRoot, 'kolibri-fixture.dump')
  const optionsFile = join(captureRoot, 'options.ini')
  const secretFile = join(captureRoot, 'secretkey.txt')
  await writeFile(dump, 'synthetic Kolibri database dump with learner progress')
  await writeFile(optionsFile, '[Deployment]\nCONTENT_DIR=/fixture/content\n', { mode: 0o600 })
  await writeFile(secretFile, 'synthetic Kolibri key material', { mode: 0o600 })
  const deviceIdentitySha256 = sha256(Buffer.from('synthetic Kolibri device identity'))
  const serviceSnapshots = [{
    id: 'kolibri', installed: true, version: '0.20.0-beta1', status: 'staged', captureRoot,
    capture: { method: 'kolibri-manage-dbbackup', serviceStopped: true, stopConfirmedBy: 'offgrid-managed-service', observedAt: '2026-01-01T00:00:00.000Z', sameDeviceRestore: true },
    deviceIdentitySha256,
    components: [
      { name: 'database-dump', path: dump, required: true },
      { name: 'options', path: optionsFile, required: true },
      { name: 'secret-config', path: secretFile, required: true },
    ],
    excluded: ['Kolibri educational content directory'],
    externalReferences: [{ category: 'kolibri-content', path: join(root, 'external-kolibri-content'), required: true }],
  }]
  const serviceInventory = Object.fromEntries(['kiwix','maps','cyberchef','ai','emulatorjs','translation','books','notes','file-manager','copyparty','plex','redis'].map((id) => [id, { installed: false }]))
  serviceInventory.kolibri = { installed: true, running: false, version: '0.20.0-beta1' }
  const created = await createBackup({
    runtimeRoot: runtime, databasePath: join(runtime, 'data/nomad.db'), stateFiles: [
      { category: 'app-key', path: join(runtime, 'config/app-key') },
      { category: 'runtime-env', path: join(runtime, 'config/.nomad_env') },
      { category: 'storage-registry', path: join(runtime, 'config/storage-locations.json') },
      { category: 'auth-config', path: join(runtime, 'config/administrator') },
    ],
    destination: fixtureVault, authorizedRoot: fixtureVault, applicationRoot: runtime, passphrase,
    sourceRevision: 'synthetic-restore-revision', runtimeArchitecture: process.arch,
    backupId: 'kolibri-restore-fixture', tempRoot: root, serviceInventory, serviceSnapshots,
  })
  const kolibriBundle = join(fixtureVault, created.fileName)
  const serviceOptions = { ...restoreOptions(join(isolatedRoot, 'kolibri-matched-target')), filePath: kolibriBundle }
  await assert.rejects(() => inspectRestore(serviceOptions), /exact-version kolibri target profile/i)
  await assert.rejects(() => inspectRestore({ ...serviceOptions, targetServices: { kolibri: { version: '0.19.5', deviceIdentitySha256 } } }), /exact-version/i)
  await assert.rejects(() => inspectRestore({ ...serviceOptions, targetServices: { kolibri: { version: '0.20.0-beta1', deviceIdentitySha256: sha256(Buffer.from('different device')) } } }), /same verified device identity/i)
  const targetServices = { kolibri: { version: '0.20.0-beta1', deviceIdentitySha256 } }
  const plan = await inspectRestore({ ...serviceOptions, targetServices })
  assert.equal(plan.optionalServices[0].status, 'staged-inactive')
  assert.equal(plan.optionalServices[0].activation, false)
  const result = await restoreBackup({ ...serviceOptions, targetServices, confirmation: plan.confirmation })
  const restoredDump = join(result.target, 'recovered-services/kolibri/database-dump/kolibri-fixture.dump')
  assert.equal(await readFile(restoredDump, 'utf8'), 'synthetic Kolibri database dump with learner progress')
  assert.equal((await stat(restoredDump)).mode & 0o777, 0o600)
  assert.equal(await readFile(join(result.target, 'recovered-services/kolibri/options/options.ini'), 'utf8'), '[Deployment]\nCONTENT_DIR=/fixture/content\n')
  assert.equal(await readFile(join(result.target, 'recovered-services/kolibri/secret-config/secretkey.txt'), 'utf8'), 'synthetic Kolibri key material')
  const recovery = JSON.parse(await readFile(join(result.target, 'optional-services-reconnection.json'), 'utf8'))
  assert.equal(recovery[0].activation, false)
  assert.equal(recovery[0].sameDeviceOnly, true)
  assert.deepEqual(recovery[0].requiredComponents.sort(), ['database-dump', 'options', 'secret-config'])
  assert.equal(result.applicationActivated, false)
})

test('stages Qdrant collection snapshots inactive and rejects an incompatible engine version', async () => {
  const captureRoot = join(root, 'qdrant-capture-fixture')
  await mkdir(captureRoot)
  const snapshotFile = join(captureRoot, 'nomad_knowledge_base-fixture.snapshot')
  await writeFile(snapshotFile, 'synthetic qdrant vector and payload snapshot')
  const serviceSnapshots = [{
    id: 'qdrant', installed: true, version: '1.16.2', status: 'staged', captureRoot,
    capture: { method: 'qdrant-collection-snapshot', topology: 'single-node', aliasesIncluded: false, observedAt: '2026-01-01T00:00:00.000Z' },
    components: [{ name: 'collection-snapshot', collectionName: 'nomad_knowledge_base', path: snapshotFile, required: true }],
    excluded: ['Qdrant binary and runtime configuration'],
    externalReferences: [{ category: 'rag-source-documents', path: join(root, 'external-rag-documents') }],
  }]
  const serviceInventory = Object.fromEntries(['kiwix','maps','cyberchef','ai','emulatorjs','translation','books','notes','file-manager','copyparty','plex','redis','kolibri'].map((id) => [id, { installed: false }]))
  serviceInventory.qdrant = { installed: true, running: false, version: '1.16.2' }
  const created = await createBackup({
    runtimeRoot: runtime, databasePath: join(runtime, 'data/nomad.db'), stateFiles: [
      { category: 'app-key', path: join(runtime, 'config/app-key') },
      { category: 'runtime-env', path: join(runtime, 'config/.nomad_env') },
      { category: 'storage-registry', path: join(runtime, 'config/storage-locations.json') },
      { category: 'auth-config', path: join(runtime, 'config/administrator') },
    ],
    destination: fixtureVault, authorizedRoot: fixtureVault, applicationRoot: runtime, passphrase,
    sourceRevision: 'synthetic-restore-revision', runtimeArchitecture: process.arch,
    backupId: 'qdrant-restore-fixture', tempRoot: root, serviceInventory, serviceSnapshots,
  })
  const qdrantBundle = join(fixtureVault, created.fileName)
  const targetServices = { qdrant: { version: '1.16.2' } }
  const qdrantOptions = { ...restoreOptions(join(isolatedRoot, 'qdrant-matched-target')), filePath: qdrantBundle, targetServices }
  await assert.rejects(() => inspectRestore({ ...qdrantOptions, targetServices: { qdrant: { version: '1.16.1' } } }), /exact-version qdrant target profile/i)
  const plan = await inspectRestore(qdrantOptions)
  assert.equal(plan.optionalServices.find((item) => item.id === 'qdrant').activation, false)
  const result = await restoreBackup({ ...qdrantOptions, confirmation: plan.confirmation })
  const restoredSnapshot = join(result.target, 'recovered-services/qdrant/collections/nomad_knowledge_base/nomad_knowledge_base-fixture.snapshot')
  assert.equal(await readFile(restoredSnapshot, 'utf8'), 'synthetic qdrant vector and payload snapshot')
  assert.equal((await stat(restoredSnapshot)).mode & 0o777, 0o600)
  assert.equal(result.applicationActivated, false)
  assert.equal(result.optionalServices.find((item) => item.id === 'qdrant').activation, false)
})

test('restores Copyparty config inactive and records Redis clean reinitialization without restoring live queue files', async () => {
  const configRoot = join(runtime, 'config')
  const fileSharingPath = join(configRoot, 'file-sharing.json')
  const fileSharing = JSON.stringify({ enabled: true, storagePath: join(root, 'external-share') })
  await writeFile(fileSharingPath, fileSharing, { mode: 0o600 })
  const queueStates = ['waiting', 'active', 'delayed', 'paused', 'failed', 'completed', 'waiting-children', 'prioritized', 'repeat']
  const queueCounts = Object.fromEntries(['downloads', 'model-downloads', 'file-embeddings', 'benchmarks', 'system', 'service-updates'].map((name) => [name, Object.fromEntries(queueStates.map((state) => [state, 0]))]))
  const serviceSnapshots = [
    { id: 'copyparty', installed: true, version: '1.20.29', status: 'complete', runtimeRoot: runtime, captureRoot: configRoot, capture: { method: 'offgrid-file-sharing-json', configStable: true, observedAt: '2026-12-20T20:00:00.000Z' }, components: [{ name: 'file-sharing-config', path: fileSharingPath, required: true }], externalReferences: [{ category: 'copyparty-share-root', path: join(root, 'external-share'), required: true }] },
    { id: 'redis', installed: true, version: '8.12.1', status: 'complete', capture: { method: 'bullmq-empty-quiesced', appStopped: true, workersStopped: true, observedAt: '2026-12-20T20:00:00.000Z', queueCounts, cancelSignalCount: 0, unclassifiedKeyCount: 0 } },
  ]
  const serviceInventory = Object.fromEntries(['kiwix','maps','cyberchef','ai','emulatorjs','translation','books','notes','file-manager','copyparty','plex','redis','kolibri','qdrant'].map((id) => [id, { installed: false }]))
  serviceInventory.copyparty = { installed: true, running: false, version: '1.20.29' }
  serviceInventory.redis = { installed: true, running: true, version: '8.12.1' }
  const created = await createBackup({
    runtimeRoot: runtime, databasePath: join(runtime, 'data/nomad.db'),
    stateFiles: [
      { category: 'app-key', path: join(runtime, 'config/app-key') },
      { category: 'runtime-env', path: join(runtime, 'config/.nomad_env') },
      { category: 'storage-registry', path: join(runtime, 'config/storage-locations.json') },
      { category: 'auth-config', path: join(runtime, 'config/administrator') },
    ],
    destination: fixtureVault, authorizedRoot: fixtureVault, applicationRoot: runtime, passphrase,
    sourceRevision: 'synthetic-restore-revision', runtimeArchitecture: process.arch,
    backupId: 'redis-copyparty-restore', tempRoot: root, serviceInventory, serviceSnapshots,
  })
  const archivePath = join(fixtureVault, created.fileName)
  const restoreTarget = join(isolatedRoot, 'copyparty-redis-target')
  const restoreArgs = { ...restoreOptions(restoreTarget), filePath: archivePath, targetServices: { copyparty: { version: '1.20.29' } } }
  const plan = await inspectRestore(restoreArgs)
  assert.deepEqual(plan.optionalServices.map(({ id, status, activation }) => ({ id, status, activation })), [
    { id: 'copyparty', status: 'staged-inactive', activation: false },
    { id: 'redis', status: 'clean-reinitialize', activation: false },
  ])
  await assert.rejects(() => inspectRestore({ ...restoreArgs, targetServices: { copyparty: { version: '1.20.28' } } }), /exact-version copyparty/i)
  const restored = await restoreBackup({ ...restoreArgs, confirmation: plan.confirmation })
  const restoredConfig = join(restored.target, 'recovered-services/copyparty/config/file-sharing.json')
  assert.equal(await readFile(restoredConfig, 'utf8'), fileSharing)
  assert.equal((await stat(restoredConfig)).mode & 0o777, 0o600)
  const recovery = JSON.parse(await readFile(join(restored.target, 'optional-services-reconnection.json'), 'utf8'))
  assert.match(recovery.find((item) => item.id === 'redis').instruction, /clean redis/i)
  assert.equal((await readdir(join(restored.target, 'recovered-services'))).includes('redis'), false)
  assert.equal(restored.applicationActivated, false)
})

test('rejects mismatched passphrase, target runtime and database compatibility before target creation', async () => {
  await assert.rejects(() => inspectRestore({ ...restoreOptions(join(isolatedRoot, 'wrong-pass-target')), passphrase: 'wrong-synthetic-passphrase' }), /authentication failed/i)
  await assert.rejects(() => inspectRestore({ ...restoreOptions(join(isolatedRoot, 'wrong-revision-target')), targetRuntime: { ...targetRuntime, revision: 'different-revision' } }), /application revision differs/i)
  await assert.rejects(() => inspectRestore({ ...restoreOptions(join(isolatedRoot, 'wrong-schema-target')), targetRuntime: { ...targetRuntime, databaseUserVersion: targetRuntime.databaseUserVersion + 1 } }), /database user_version differs/i)
  await assert.rejects(() => inspectRestore({ ...restoreOptions(join(isolatedRoot, 'wrong-ledger-target')), targetRuntime: { ...targetRuntime, migrationLedgerSha256: '0'.repeat(64) } }), /migration ledger digest differs/i)
  assert.equal((await readdir(isolatedRoot)).some((name) => name.startsWith('wrong-')), false)
})

test('rejects corrupted/unsupported bundles and invalid restore targets', async () => {
  const corrupted = join(fixtureVault, 'corrupted.ogb')
  const bytes = await readFile(backupPath)
  bytes[bytes.length - 1] ^= 1
  await writeFile(corrupted, bytes)
  await assert.rejects(() => inspectRestore({ ...restoreOptions(join(isolatedRoot, 'corrupt-target')), filePath: corrupted }), /authentication failed/i)
  await assert.rejects(() => inspectRestore({ ...restoreOptions(join(isolatedRoot, 'outside-target')), target: join(root, 'outside') }), /new child/i)
  await assert.rejects(() => inspectRestore({ ...restoreOptions(join(isolatedRoot, 'unprotected-target')), protectedRoots: [] }), /protected production/i)
  await assert.rejects(() => inspectRestore({ ...restoreOptions(protectedProduction), target: protectedProduction, authorizedRoot: root }), /protected production/i)
  await assert.rejects(() => inspectRestore({ ...restoreOptions(join(isolatedRoot, 'existing')), target: isolatedRoot }), /new child/i)
  const existing = join(isolatedRoot, 'existing-target')
  await mkdir(existing)
  await assert.rejects(() => inspectRestore(restoreOptions(existing)), /already exists/i)
  const link = join(isolatedRoot, 'linked-target')
  await symlink(protectedProduction, link)
  await assert.rejects(() => inspectRestore(restoreOptions(link), /symlink/i))
})

test('rejects authenticated archives containing traversal and symlink members before extraction', async () => {
  for (const [name, entry, expected] of [
    ['traversal', tarEntry('../outside.txt'), /unsafe archive member path/i],
    ['symlink', tarEntry('state/escape', '2', '/outside/secret'), /unsupported archive member type/i],
  ]) {
    const malicious = join(fixtureVault, `${name}.ogb`)
    await sealTar(entry, malicious)
    await assert.rejects(() => inspectRestore({ ...restoreOptions(join(isolatedRoot, `${name}-target`)), filePath: malicious }), expected)
  }
  assert.equal((await readdir(root)).some((name) => name === 'outside.txt'), false)
})

test('failed confirmation writes nothing and interrupted restore remains explicitly incomplete', async () => {
  const target = join(isolatedRoot, 'confirmation-target')
  const plan = await inspectRestore(restoreOptions(target))
  await assert.rejects(() => restoreBackup({ ...restoreOptions(target), confirmation: 'RESTORE-wrong' }), /confirmation does not match/i)
  assert.equal((await readdir(isolatedRoot)).includes('confirmation-target'), false)

  const controller = new AbortController()
  let interrupted = false
  await assert.rejects(() => restoreBackup({ ...restoreOptions(target), confirmation: plan.confirmation, signal: controller.signal, onProgress: (event) => {
    if (!interrupted && event.phase === 'staging') { interrupted = true; controller.abort() }
  } }), /interrupted/i)
  assert.equal((await readdir(isolatedRoot)).includes('confirmation-target'), false)
  const incompleteName = (await readdir(isolatedRoot)).find((name) => name.startsWith('.offgrid-restore-incomplete-'))
  assert.ok(incompleteName)
  const incompletePath = join(isolatedRoot, incompleteName)
  assert.equal(JSON.parse(await readFile(join(incompletePath, 'RESTORE_JOURNAL.json'), 'utf8')).status, 'incomplete')
  assert.equal((await stat(incompletePath)).mode & 0o777, 0o700)
})

test('refuses to write when available target storage is insufficient', async () => {
  const target = join(isolatedRoot, 'insufficient-target')
  await assert.rejects(() => inspectRestore({ ...restoreOptions(target), targetAvailableBytes: 1 }), /insufficient target storage/i)
})
