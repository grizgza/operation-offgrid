#!/usr/bin/env node
// Prepare a synthetic application-state backup on a separate disposable Termux profile.
// The managed source must already be stopped. This program never restores or starts it.
import { createRequire } from 'node:module'
import { lstat, realpath, readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { readSecret } from './backup-prompt.mjs'
import { createBackup, verifyBackup } from './backup-engine.mjs'

const revision = 'a35452f499538117374483e21d0d40764a9324a6'
const assert = (ok, message) => { if (!ok) throw new Error(message) }
try {
  const home = await realpath(process.env.HOME)
  const root = resolve(process.argv[2] || '/invalid')
  assert(process.platform === 'android' && process.arch === 'arm64' && process.env.PREFIX, 'ARM64 Termux required')
  assert(root === await realpath(root) && root.startsWith(home + '/offgrid-recovery-') && !root.slice(home.length + 1).includes('/'), 'New isolated runtime required')
  assert(!(await lstat(join(home, 'nomad-m2b')).catch(() => null)) && !(await lstat(join(home, '.nomad_env')).catch(() => null)), 'Production Termux detected')
  assert((await readFile(join(root, '.offgrid-recovery-isolated'), 'utf8')).trim() === 'OFFGRID-RECOVERY-ISOLATED', 'Isolated marker required')
  assert(JSON.parse(await readFile(join(root, 'current/release.json'), 'utf8')).gitRevision === revision, 'Unexpected release')
  const envPath = join(root, 'config/runtime.env')
  const env = await readFile(envPath, 'utf8')
  const key = env.match(/^export APP_KEY='([a-f0-9]{64})'$/m)?.[1]
  assert(key, 'Fresh installer key not found')
  const url = env.match(/^export PORT='(\d+)'$/m)?.[1]
  assert(url && Number(url) >= 18080, 'Use an isolated high port')
  const running = await fetch('http://127.0.0.1:' + url + '/api/health', { signal: AbortSignal.timeout(1500) }).then(() => true, () => false)
  assert(!running, 'Stop the isolated managed source before preparing the backup')
  const passphrase = await readSecret('Synthetic backup passphrase (12+ bytes)')
  assert(passphrase === await readSecret('Confirm synthetic passphrase'), 'Passphrases did not match')
  delete process.env.APP_KEY
  const require = createRequire(join(root, 'current/package.json'))
  const Database = require('better-sqlite3')
  const dbPath = join(root, 'data/nomad.db')
  const registry = join(root, 'config/storage-locations.json')
  assert((await lstat(registry)).isFile(), 'Fresh isolated storage registry missing')
  const keyPath = join(root, 'config/app-key')
  await writeFile(keyPath, key, { mode: 0o600, flag: 'wx' })
  const fixture = join(root, 'synthetic-content')
  await mkdir(fixture, { mode: 0o700 })
  const content = join(fixture, 'fixture.txt')
  await writeFile(content, 'OFFGRID disposable recovery fixture\n', { mode: 0o600, flag: 'wx' })
  const id = randomUUID()
  const db = new Database(dbPath, { fileMustExist: true })
  try {
    const now = new Date().toISOString()
    db.prepare('INSERT INTO kv_store (key,value,created_at,updated_at) VALUES (?,?,?,?)').run('recovery-drill.' + id, 'synthetic', now, now)
  } finally { db.close() }
  const vault = join(home, 'offgrid-recovery-drill-backup-' + id)
  await mkdir(vault, { mode: 0o700 })
  const created = await createBackup({ runtimeRoot: root, databasePath: dbPath, applicationRoot: join(root, 'current'),
    destination: vault, authorizedRoot: vault, tempRoot: root, passphrase, sourceRevision: revision,
    stateFiles: [{ category: 'app-key', path: keyPath }, { category: 'runtime-env', path: envPath },
      { category: 'storage-registry', path: registry }, { category: 'synthetic-content-fixture', path: content }],
    externalReferences: [{ category: 'synthetic-content', path: fixture }], authConfigAbsent: true })
  const verified = await verifyBackup({ filePath: join(vault, created.fileName), passphrase, tempRoot: root })
  assert(verified.databaseIntegrity === 'ok' && verified.pairedConfigurationVerified, 'Synthetic archive verification failed')
  console.log(JSON.stringify({ result: 'synthetic-backup-ready', archive: join(vault, created.fileName),
    sha256: created.sha256, bytes: created.bytes, fixtureId: id, restorationExecuted: false }, null, 2))
} catch (error) {
  console.error('Disposable preparation stopped:', error.message)
  process.exitCode = 1
}
