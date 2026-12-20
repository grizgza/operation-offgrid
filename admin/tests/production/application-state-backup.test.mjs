import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, readdir, stat, rm, symlink, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import Database from 'better-sqlite3'
import { createBackup, estimateBackup, verifyBackup, adapterReport } from '../../scripts/backup-engine.mjs'

const passphrase = 'synthetic-fixture-recovery-passphrase'
let root
let runtime
let destination
let outside
let dbPath
let sourceFiles
let options
let firstBackup

function digest(bytes) { return createHash('sha256').update(bytes).digest('hex') }

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'offgrid-backup-test-'))
  runtime = join(root, 'runtime')
  destination = join(root, 'authorized-backups')
  outside = join(root, 'outside')
  await Promise.all([mkdir(runtime), mkdir(destination), mkdir(outside)])
  dbPath = join(runtime, 'data', 'nomad.db')
  await mkdir(join(runtime, 'data'))
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.exec("CREATE TABLE adonis_schema (id INTEGER PRIMARY KEY, name TEXT NOT NULL); CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT, body TEXT); INSERT INTO adonis_schema(name) VALUES ('001_initial'); INSERT INTO notes(title,body) VALUES ('Synthetic note','fixture body');")
  db.close()
  sourceFiles = []
  for (const [category, name, content] of [
    ['app-key', 'app-key', 'synthetic-effective-key-bytes-42'],
    ['runtime-env', 'runtime.env', 'APP_KEY=synthetic-effective-key-bytes-42\nAPP_ENV=fixture\n'],
    ['storage-registry', 'storage-locations.json', '{"Books":"/synthetic/external/Books"}\n'],
    ['auth-config', 'administrator', 'synthetic-password-hash-and-auth-settings'],
  ]) {
    const path = join(runtime, 'config', name)
    await mkdir(join(runtime, 'config'), { recursive: true })
    await writeFile(path, content, { mode: 0o600 })
    sourceFiles.push({ category, path })
  }
  options = { runtimeRoot: runtime, databasePath: dbPath, stateFiles: sourceFiles, destination, authorizedRoot: destination, applicationRoot: runtime, passphrase, sourceRevision: 'fixture-revision', runtimeArchitecture: 'fixture-arm64', serviceInventory: Object.fromEntries(adapterReport().map((item) => [item.id, { installed: false }])) }
  const external = join(outside, 'external-books.bin')
  await writeFile(external, Buffer.alloc(128 * 1024, 0x5a))
  options.externalReferences = [{ category: 'books', path: external }]
  options.tempRoot = root
})

after(async () => { await rm(root, { recursive: true, force: true }) })

test('creates an encrypted versioned bundle and verifies core state, schema and ledger', async () => {
  const progressPhases = new Set()
  firstBackup = await createBackup({ ...options, onProgress: (event) => progressPhases.add(event.phase) })
  assert.equal(firstBackup.completeness, 'core-only')
  assert.equal(firstBackup.database.integrity, 'ok')
  assert.equal(firstBackup.database.migrationLedgerRows, 1)
  assert.ok(firstBackup.bytes > 1024)
  const archive = await readFile(join(destination, firstBackup.fileName))
  assert.equal(archive.subarray(0, 8).toString(), 'OFFGRIDB')
  assert.equal(archive.includes(Buffer.from('synthetic-effective-key-bytes-42')), false)
  assert.equal(archive.includes(Buffer.from('APP_KEY=synthetic-effective-key-bytes-42')), false)
  const verified = await verifyBackup({ filePath: join(destination, firstBackup.fileName), passphrase, tempRoot: root })
  assert.equal(verified.result, 'core-only-verified')
  assert.equal(verified.databaseIntegrity, 'ok')
  assert.equal(verified.migrationLedgerRows, 1)
  assert.equal(verified.tableCounts.notes, 1)
  assert.equal(verified.fileCount, 5)
  assert.equal(verified.externalReferenceCount, 1)
  assert.equal(verified.pairedConfigurationVerified, true)
  for (const phase of ['preflight-complete', 'sqlite-snapshot', 'archive-assembly', 'encrypt', 'verify', 'complete']) assert.ok(progressPhases.has(phase), `missing progress phase ${phase}`)
})

test('uses SQLite backup during active WAL writes and returns an integrity-checked snapshot', async () => {
  const writer = new Database(dbPath)
  const insert = writer.prepare('INSERT INTO notes(title,body) VALUES (?,?)')
  let keepWriting = true
  let count = 0
  const writerTask = (async () => { while (keepWriting) { insert.run(`active-${count}`, `body-${count}`); count++; await new Promise((resolvePromise) => setTimeout(resolvePromise, 2)) } })()
  try {
    const backup = await createBackup({ ...options, backupId: 'active-wal-fixture' })
    const verified = await verifyBackup({ filePath: join(destination, backup.fileName), passphrase, tempRoot: root })
    assert.equal(verified.databaseIntegrity, 'ok')
    assert.ok(verified.tableCounts.notes >= 1)
    assert.ok(verified.tableCounts.notes <= count + 1)
    assert.ok(count > 0)
  } finally { keepWriting = false; await writerTask; writer.close() }
})

test('external libraries are recorded as excluded and are not copied into the state bundle', async () => {
  const estimate = await estimateBackup(options)
  const librarySize = (await stat(options.externalReferences[0].path)).size
  assert.ok(estimate.externalReferences[0].available)
  assert.equal(estimate.externalReferences[0].included, false)
  assert.ok(estimate.estimatedArchiveBytes < librarySize)
  assert.ok(firstBackup.bytes < librarySize)
})

test('unassessed optional-service adapters force partial rather than complete classification', async () => {
  const backup = await createBackup({ ...options, serviceInventory: {} , backupId: 'partial-adapter-fixture' })
  assert.equal(backup.completeness, 'partial')
  const verified = await verifyBackup({ filePath: join(destination, backup.fileName), passphrase, tempRoot: root })
  assert.equal(verified.result, 'partial')
  const kolibri = adapterReport({ kolibri: { installed: true, version: '0.20.0-beta1', running: true } }).find((x) => x.id === 'kolibri')
  assert.equal(kolibri.status, 'metadata-only')
  assert.equal(kolibri.pauseRequired, true)
})

test('rejects incorrect passphrases and authenticated archive tampering', async () => {
  const filePath = join(destination, firstBackup.fileName)
  await assert.rejects(() => verifyBackup({ filePath, passphrase: 'incorrect-passphrase', tempRoot: root }), /authentication failed/i)
  const changed = join(root, 'tampered.ogb')
  await copyFile(filePath, changed)
  const bytes = await readFile(changed)
  bytes[bytes.length - 1] ^= 0x80
  await writeFile(changed, bytes)
  await assert.rejects(() => verifyBackup({ filePath: changed, passphrase, tempRoot: root }), /authentication failed/i)
})

test('rejects unsupported outer format versions and damaged manifests/payloads', async () => {
  const filePath = join(destination, firstBackup.fileName)
  const changed = join(root, 'unsupported.ogb')
  const bytes = await readFile(filePath)
  const headerSize = bytes.readUInt32BE(8)
  const headerStart = 12
  const header = JSON.parse(bytes.subarray(headerStart, headerStart + headerSize).toString())
  header.formatVersion = 9
  const headerBytes = Buffer.from(JSON.stringify(header))
  const prefix = Buffer.alloc(12)
  Buffer.from('OFFGRIDB').copy(prefix)
  prefix.writeUInt32BE(headerBytes.length, 8)
  await writeFile(changed, Buffer.concat([prefix, headerBytes, bytes.subarray(headerStart + headerSize)]))
  await assert.rejects(() => verifyBackup({ filePath: changed, passphrase, tempRoot: root }), /unsupported backup format version/i)
  await assert.rejects(() => verifyBackup({ filePath: join(root, 'missing.ogb'), passphrase, tempRoot: root }))
})

test('fails closed for missing paired identity/configuration and insufficient storage', async () => {
  await assert.rejects(() => createBackup({ ...options, stateFiles: sourceFiles.filter((item) => item.category !== 'app-key'), backupId: 'missing-key-fixture' }), /app-key/i)
  await assert.rejects(() => createBackup({ ...options, stateFiles: sourceFiles.filter((item) => item.category !== 'auth-config'), backupId: 'missing-auth-fixture' }), /authentication configuration/i)
  const passwordless = await createBackup({ ...options, stateFiles: sourceFiles.filter((item) => item.category !== 'auth-config'), authConfigAbsent: true, backupId: 'passwordless-fixture' })
  assert.equal(passwordless.completeness, 'core-only')
  await assert.rejects(() => createBackup({ ...options, availableBytes: 1, backupId: 'space-fixture' }), /insufficient destination storage/i)
  await assert.rejects(() => createBackup({ ...options, tempAvailableBytes: 1, backupId: 'temp-space-fixture' }), /insufficient private temporary storage/i)
  assert.equal((await readdir(destination)).some((name) => name.includes('space-fixture')), false)
})

test('rejects an environment APP_KEY that does not match the persisted key without printing either value', async () => {
  const runtimeEnv = sourceFiles.find((item) => item.category === 'runtime-env').path
  const original = await readFile(runtimeEnv)
  await writeFile(runtimeEnv, 'APP_KEY=synthetic-different-key-that-must-not-be-output\n', { mode: 0o600 })
  try {
    await assert.rejects(() => createBackup({ ...options, backupId: 'mismatched-key-fixture' }), /could not be verified/i)
  } finally { await writeFile(runtimeEnv, original, { mode: 0o600 }) }
})

test('rejects configuration changes across the database/config capture boundary', async () => {
  const runtimeEnv = sourceFiles.find((item) => item.category === 'runtime-env').path
  const original = await readFile(runtimeEnv)
  let changed = false
  try {
    await assert.rejects(() => createBackup({ ...options, backupId: 'config-race-fixture', onProgress: (event) => {
      if (!changed && event.phase === 'sqlite-snapshot') {
        changed = true
        writeFileSync(runtimeEnv, original.toString() + '# synthetic concurrent edit\n', { mode: 0o600 })
      }
    } }), /changed during backup capture/i)
    assert.equal(changed, true)
    assert.equal((await readdir(destination)).some((name) => name.includes('config-race-fixture')), false)
  } finally { await writeFile(runtimeEnv, original, { mode: 0o600 }) }
})

test('rejects destination escapes, symlinks, app-private locations and output collisions', async () => {
  await assert.rejects(() => createBackup({ ...options, destination: outside, authorizedRoot: destination, backupId: 'escape-fixture' }), /escapes/i)
  const link = join(root, 'backup-link')
  await symlink(outside, link)
  await assert.rejects(() => createBackup({ ...options, destination: link, authorizedRoot: root, backupId: 'symlink-fixture' }), /symlink/i)
  await assert.rejects(() => createBackup({ ...options, destination: runtime, authorizedRoot: runtime, applicationRoot: runtime, backupId: 'inside-app-fixture' }), /outside the application/i)
  await assert.rejects(() => createBackup({ ...options, destination: root, authorizedRoot: root, termuxHome: root, backupId: 'inside-termux-fixture' }), /outside termux private/i)
  const collisionId = 'collision-fixture'
  await writeFile(join(destination, `offgrid-state-${collisionId}.ogb`), 'protected existing archive')
  await assert.rejects(() => createBackup({ ...options, backupId: collisionId }), /collision/i)
  assert.equal(await readFile(join(destination, `offgrid-state-${collisionId}.ogb`), 'utf8'), 'protected existing archive')
  const brokenLinkId = 'broken-link-fixture'
  const brokenLink = join(destination, `offgrid-state-${brokenLinkId}.ogb`)
  await symlink(join(root, 'missing-target'), brokenLink)
  await assert.rejects(() => createBackup({ ...options, backupId: brokenLinkId }), /collision/i)
  assert.equal((await stat(brokenLink).catch(() => null)), null)
})

test('interrupted creation leaves no valid-looking final or task partial archive', async () => {
  const controller = new AbortController()
  const interrupt = setTimeout(() => controller.abort(), 1)
  await assert.rejects(() => createBackup({ ...options, signal: controller.signal, backupId: 'interrupted-fixture' }), /interrupted|abort/i)
  clearTimeout(interrupt)
  assert.equal((await readdir(destination)).some((name) => name.includes('interrupted-fixture')), false)
})

test('does not leak the recovery passphrase in returned summaries', async () => {
  const result = await verifyBackup({ filePath: join(destination, firstBackup.fileName), passphrase, tempRoot: root })
  assert.equal(JSON.stringify(result).includes(passphrase), false)
  assert.equal(JSON.stringify(result).includes('synthetic-effective-key-bytes-42'), false)
})

test('CLI rejects command-line passphrases and does not echo the supplied synthetic value', () => {
  const cli = resolve(new URL('../../scripts/offgrid-backup.mjs', import.meta.url).pathname)
  const child = spawnSync(process.execPath, [cli, 'verify', '--file', '/tmp/fixture.ogb', '--passphrase', 'synthetic-cli-test-only'], { encoding: 'utf8' })
  assert.equal(child.status, 1)
  assert.match(child.stdout, /never as command-line arguments/i)
  assert.equal(child.stdout.includes('synthetic-cli-test-only'), false)
})
