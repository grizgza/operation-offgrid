import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink, realpath, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { Worker } from 'node:worker_threads'
import Database from 'better-sqlite3'
import { backupAccessAllowed, destinations, archivePath, listArchives, importArchive } from '../../scripts/backup-workspace.mjs'
import { createBackup, verifyBackup, planBackupCompatibility, targetCompatibilityProfile } from '../../scripts/backup-engine.mjs'

const phrase = 'synthetic-recovery-phrase-123'
async function fixture() {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'offgrid-browser-backup-')))
  const runtime = join(root, 'runtime'), dest = join(root, 'destination')
  await mkdir(join(runtime, 'config'), { recursive: true })
  await mkdir(dest)
  const databasePath = join(runtime, 'database.sqlite')
  const db = new Database(databasePath)
  db.exec("CREATE TABLE adonis_schema (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO adonis_schema(name) VALUES ('001'); CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT); INSERT INTO notes(body) VALUES ('synthetic');")
  db.close()
  const stateFiles = []
  for (const [category, value] of [
    ['app-key', 'synthetic-effective-key-12345678901234567890'],
    ['runtime-env', 'APP_KEY=synthetic-effective-key-12345678901234567890\n'],
    ['storage-registry', '{}'],
  ]) {
    const path = join(runtime, 'config', category)
    await writeFile(path, value, { mode: 0o600 })
    stateFiles.push({ category, path })
  }
  const options = { runtimeRoot: runtime, databasePath, stateFiles, authConfigAbsent: true,
    destination: dest, authorizedRoot: dest, applicationRoot: runtime, termuxHome: runtime,
    tempRoot: root, passphrase: phrase, sourceRevision: 'abcdef1234567' }
  return { root, runtime, dest, databasePath, options }
}

test('requires a valid admin session or a local peer when passwordless', () => {
  assert.equal(backupAccessAllowed({ authEnabled: true, expectedRevision: 'r', sessionRevision: 'r', localPeer: false }), true)
  assert.equal(backupAccessAllowed({ authEnabled: true, expectedRevision: 'r', sessionRevision: 'old', localPeer: true }), false)
  assert.equal(backupAccessAllowed({ authEnabled: false, localPeer: false }), false)
  assert.equal(backupAccessAllowed({ authEnabled: false, localPeer: true }), true)
})

test('destinations and archive names fail closed on protected paths and symlinks', async () => {
  const f = await fixture()
  try {
    const config = join(f.root, 'destinations.json')
    await symlink(f.dest, join(f.root, 'alias'))
    await writeFile(config, JSON.stringify([
      { id: 'safe', label: 'Safe', path: f.dest },
      { id: 'protected', label: 'Private', path: f.runtime },
      { id: 'alias', label: 'Alias', path: join(f.root, 'alias') },
    ]), { mode: 0o600 })
    const roots = await destinations(config, [f.runtime])
    assert.equal(roots[0].path, f.dest)
    assert.equal(roots[1].path, null)
    assert.equal(roots[2].path, null)
    await assert.rejects(archivePath(f.dest, '../runtime/database.sqlite'))
    await symlink(f.databasePath, join(f.dest, 'bad.ogb'))
    await assert.rejects(archivePath(f.dest, 'bad.ogb'))
    assert.deepEqual(await listArchives(roots), [])
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('encrypted creation, authentication, inspection and read-only planning', async () => {
  const f = await fixture()
  try {
    const backup = await createBackup(f.options)
    const filePath = await archivePath(f.dest, backup.fileName)
    const verified = await verifyBackup({ filePath, passphrase: phrase, tempRoot: f.root })
    assert.equal(verified.databaseIntegrity, 'ok')
    assert.equal(verified.tableCounts.notes, 1)
    assert.ok(verified.serviceCoverage.some(s => s.id === 'kolibri' && s.status === 'unsupported'))
    await assert.rejects(verifyBackup({ filePath, passphrase: 'incorrect-passphrase', tempRoot: f.root }))
    const targetRuntime = await targetCompatibilityProfile({ databasePath: f.databasePath, revision: 'abcdef1234567' })
    const plan = await planBackupCompatibility({ filePath, passphrase: phrase, tempRoot: f.root, targetRuntime })
    assert.equal(plan.result, 'compatibility-verified')
    assert.equal('confirmation' in plan, false)
    const mismatch = await planBackupCompatibility({ filePath, passphrase: phrase, tempRoot: f.root, targetRuntime: { ...targetRuntime, revision: 'different' } })
    assert.equal(mismatch.result, 'compatibility-review-required')
    assert.equal((await listArchives([{ id: 'dest', path: f.dest }])).length, 1)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('imports only bounded encrypted files and removes failed temporary uploads', async () => {
  const f = await fixture()
  const imports = join(f.root, 'imports')
  try {
    await assert.rejects(importArchive(Readable.from([Buffer.from('plain text')]), imports, 1024))
    await assert.rejects(importArchive(Readable.from([Buffer.concat([Buffer.from('OFFGRIDB'), Buffer.alloc(200)])]), imports, 100))
    assert.deepEqual(await readdir(imports), [])
    const backup = await createBackup(f.options)
    const bytes = await readFile(join(f.dest, backup.fileName))
    const imported = await importArchive(Readable.from([bytes.subarray(0, 3), bytes.subarray(3)]), imports, bytes.length + 1)
    const verified = await verifyBackup({ filePath: join(imports, imported.name), passphrase: phrase, tempRoot: f.root })
    assert.equal(verified.sha256, backup.sha256)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('cancelled creation never publishes a backup', async () => {
  const f = await fixture()
  try {
    const controller = new AbortController()
    controller.abort()
    await assert.rejects(createBackup({ ...f.options, signal: controller.signal }))
    assert.deepEqual(await readdir(f.dest), [])
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('interruption during encryption leaves no published archive or partial output', async () => {
  const f = await fixture()
  try {
    const controller = new AbortController()
    await assert.rejects(createBackup({ ...f.options, signal: controller.signal,
      onProgress: event => { if (event.phase === 'encrypt') controller.abort() } }))
    assert.deepEqual(await readdir(f.dest), [])
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('worker authenticates without command arguments or secret output', async () => {
  const f = await fixture()
  try {
    const backup = await createBackup(f.options)
    const messages = []
    const worker = new Worker(new URL('../../scripts/backup-workspace-worker.mjs', import.meta.url), {
      workerData: { action: 'verify', options: { filePath: join(f.dest, backup.fileName), passphrase: 'wrong-passphrase-123', tempRoot: f.root } },
      stdout: true, stderr: true,
    })
    worker.on('message', message => messages.push(message))
    await new Promise((resolve, reject) => { worker.once('exit', resolve); worker.once('error', reject) })
    assert.equal(messages.at(-1).type, 'failed')
    assert.match(messages.at(-1).message, /authentication failed/)
    assert.doesNotMatch(JSON.stringify(messages), /wrong-passphrase/)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})
