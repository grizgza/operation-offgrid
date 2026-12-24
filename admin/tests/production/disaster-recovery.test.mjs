import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { createBackup, freshRecoveryProfile, inspectRestore } from '../../scripts/backup-engine.mjs'

test('fresh schema recovery planning accepts ledger metadata differences and rejects incompatible targets', async () => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-6d-test-'))
  try {
    const source = join(root, 'source'), fresh = join(root, 'fresh'), vault = join(root, 'vault')
    for (const path of [source, fresh, vault, join(source, 'data'), join(source, 'config')]) await mkdir(path)
    const sourceDb = join(source, 'data', 'nomad.db'), freshDb = join(fresh, 'nomad.db')
    for (const [path, batch] of [[sourceDb, 'old'], [freshDb, 'new']]) {
      const db = new Database(path)
      db.exec('CREATE TABLE adonis_schema (id INTEGER PRIMARY KEY, name TEXT NOT NULL, batch TEXT); CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT);')
      db.prepare('INSERT INTO adonis_schema(name,batch) VALUES (?,?)').run('001_initial', batch)
      if (batch === 'old') db.prepare('INSERT INTO notes(title) VALUES (?)').run('fixture')
      db.close()
    }
    const stateFiles = []
    for (const category of ['app-key', 'runtime-env', 'storage-registry']) {
      const path = join(source, 'config', category)
      await writeFile(path, category === 'storage-registry' ? '{"assignments":{}}' : 'synthetic-fixture-key-at-least-32-bytes-long', { mode: 0o600 })
      stateFiles.push({ category, path })
    }
    const passphrase = 'synthetic-test-passphrase'
    const created = await createBackup({ runtimeRoot: source, databasePath: sourceDb, stateFiles,
      destination: vault, authorizedRoot: vault, applicationRoot: source, tempRoot: root,
      sourceRevision: 'fixture-revision', passphrase, authConfigAbsent: true })
    const filePath = join(vault, created.fileName)
    const options = { filePath, passphrase, tempRoot: root, databasePath: freshDb, revision: 'fixture-revision' }
    const { profile, checks } = await freshRecoveryProfile(options)
    assert.equal(checks.schemaIdentical, true)
    const target = join(root, 'restored')
    const plan = await inspectRestore({ filePath, passphrase, tempRoot: root, target, authorizedRoot: root,
      protectedRoots: [source, fresh], targetRuntime: profile })
    assert.equal(plan.result, 'restore-plan-ready')
    await assert.rejects(access(target))
    await assert.rejects(freshRecoveryProfile({ ...options, passphrase: 'incorrect-passphrase' }))
    await assert.rejects(freshRecoveryProfile({ ...options, revision: 'wrong-revision' }), /revision/)
    const db = new Database(freshDb)
    db.exec("UPDATE adonis_schema SET name='different'"); db.close()
    await assert.rejects(freshRecoveryProfile(options), /migration identities/)
    const altered = new Database(freshDb)
    altered.exec("UPDATE adonis_schema SET name='001_initial'; ALTER TABLE notes ADD COLUMN extra TEXT"); altered.close()
    await assert.rejects(freshRecoveryProfile(options), /schema or migration/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
