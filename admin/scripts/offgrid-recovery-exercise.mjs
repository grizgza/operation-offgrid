#!/usr/bin/env node
// Prepare a disposable recovery exercise. This program never restores or starts a service.
import { mkdir, writeFile } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import Database from 'better-sqlite3'
import { readSecret } from './backup-prompt.mjs'
import { createBackup, freshRecoveryProfile, inspectRestore } from './backup-engine.mjs'

const root = process.argv[2]
if (!root || !isAbsolute(root) || process.argv.length !== 3) {
  console.error('Usage: node offgrid-recovery-exercise.mjs NEW_ABSOLUTE_PRIVATE_DIRECTORY')
  process.exit(1)
}
try {
  // Exclusive creation prevents touching an existing runtime.
  await mkdir(root, { mode: 0o700 })
  const source = join(root, 'synthetic-source')
  const fresh = join(root, 'fresh-schema')
  const vault = join(root, 'encrypted')
  for (const path of [source, fresh, vault, join(source, 'data'), join(source, 'config')]) await mkdir(path, { mode: 0o700 })
  const passphrase = await readSecret('Synthetic backup passphrase (12+ bytes)')
  if (passphrase !== await readSecret('Confirm synthetic passphrase')) throw new Error('Passphrases did not match')
  for (const [path, timestamp] of [[join(source, 'data', 'nomad.db'), 'old'], [join(fresh, 'nomad.db'), 'new']]) {
    const db = new Database(path)
    try {
      db.exec('CREATE TABLE adonis_schema (id INTEGER PRIMARY KEY, name TEXT NOT NULL, batch TEXT); CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT);')
      db.prepare('INSERT INTO adonis_schema(name,batch) VALUES (?,?)').run('001_fixture', timestamp)
      if (timestamp === 'old') db.prepare('INSERT INTO notes(title) VALUES (?)').run('Synthetic recovery note')
    } finally { db.close() }
  }
  const key = randomBytes(32).toString('hex')
  const stateFiles = []
  for (const [category, name, content] of [
    ['app-key', 'app-key', key],
    ['runtime-env', 'runtime.env', 'APP_ENV=synthetic-recovery\n'],
    ['storage-registry', 'storage-locations.json', '{"assignments":{}}'],
  ]) {
    const path = join(source, 'config', name)
    await writeFile(path, content, { mode: 0o600, flag: 'wx' })
    stateFiles.push({ category, path })
  }
  const revision = 'synthetic-recovery-exercise'
  const created = await createBackup({ runtimeRoot: source, databasePath: join(source, 'data', 'nomad.db'),
    stateFiles, destination: vault, authorizedRoot: vault, applicationRoot: source, tempRoot: root,
    sourceRevision: revision, passphrase, authConfigAbsent: true })
  const filePath = join(vault, created.fileName)
  const profile = await freshRecoveryProfile({ filePath, passphrase, tempRoot: root, databasePath: join(fresh, 'nomad.db'), revision })
  const plan = await inspectRestore({ filePath, passphrase, tempRoot: root, target: join(root, 'restored'),
    authorizedRoot: root, protectedRoots: [source, fresh], targetRuntime: profile.profile })
  for (const [name, data] of [['profile.json', profile], ['plan.json', plan]])
    await writeFile(join(root, name), JSON.stringify(data, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  console.log('Synthetic archive and read-only recovery plan prepared. No restoration or service startup was performed.')
  console.log('Keep the synthetic passphrase privately for any separately approved restoration.')
} catch (error) {
  console.error('Exercise preparation failed:', error.message)
  process.exitCode = 1
}
