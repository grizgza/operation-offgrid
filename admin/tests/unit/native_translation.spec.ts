import { test } from '@japa/runner'
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { NativeTranslationService } from '#services/native_translation_service'
import { storageLocations } from '#services/storage_locations'

function fakeStorage(path: string, state: 'available' | 'disconnected' = 'available', availableBytes = 1024 ** 3) {
  const directory = { category: 'translation_models' as const, locationId: 'test-volume', label: 'Test volume', path, state, readOnly: false, availableBytes }
  return { snapshot: async () => ({ locations: [], directories: [directory], romDirectories: [], assignments: {} }) } as unknown as typeof storageLocations
}

async function waitForOperation(service: NativeTranslationService, id: string) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const operation = service.operation(id)
    if (operation && !['running', 'cancelling'].includes(operation.state)) return operation
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('translation operation timed out')
}

test('translation engine assets install from the pinned bundle and persist in configured storage', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-translation-install-'))
  const models = join(root, 'Translation Models')
  const db = join(root, 'nomad.db')
  const resources = join(process.cwd(), 'resources/native/translation')
  await mkdir(models)
  const service = new NativeTranslationService(db, fakeStorage(models), resources)
  try {
    const start = await service.installEngine('test-volume', 'install', true) as { operation: string }
    const operation = await waitForOperation(service, start.operation)
    assert.equal(operation.state, 'complete')
    const status = await service.status()
    assert.isTrue(status.engine.installed)
    assert.equal(status.engine.locationId, 'test-volume')
    assert.isAbove(status.engine.sizeBytes, 5 * 1024 ** 2)
    const jsAsset = await service.asset('engine', 'translator.js')
    assert.isNotNull(jsAsset)
    const wasmAsset = await service.asset('engine', 'worker/bergamot-translator-worker.wasm')
    assert.equal(wasmAsset?.type, 'application/wasm')
    const reopened = new NativeTranslationService(db, fakeStorage(models), resources)
    assert.isTrue((await reopened.status()).engine.installed)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('failed engine update keeps the previously verified engine available', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-translation-update-'))
  const models = join(root, 'Translation Models')
  const resources = join(root, 'resources')
  const db = join(root, 'nomad.db')
  await mkdir(models)
  const bundled = join(process.cwd(), 'resources/native/translation')
  const service = new NativeTranslationService(db, fakeStorage(models), bundled)
  try {
    const result = await service.installEngine('test-volume', 'install', true) as { operation: string }
    assert.equal((await waitForOperation(service, result.operation)).state, 'complete')
    await mkdir(join(resources, 'bergamot', 'worker'), { recursive: true })
    await writeFile(join(resources, 'bergamot', 'translator.js'), 'tampered')
    const update = await new NativeTranslationService(db, fakeStorage(models), resources).installEngine('test-volume', 'update', true) as { operation: string }
    assert.equal((await waitForOperation(new NativeTranslationService(db, fakeStorage(models), resources), update.operation)).state, 'failed')
    const status = await service.status()
    assert.isTrue(status.engine.installed)
    const asset = await service.asset('engine', 'translator.js')
    assert.isNotNull(asset)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('language download cancellation releases the operation lock and allows a retry', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-translation-retry-'))
  const models = join(root, 'Translation Models')
  await mkdir(models)
  let attempts = 0
  const downloader = async ({ signal }: { signal?: AbortSignal }) => {
    attempts++
    if (attempts === 1) await new Promise<never>((_resolve, reject) => signal?.addEventListener('abort', () => reject(new Error('Download aborted')), { once: true }))
    throw new Error('Simulated retry network failure')
  }
  const resources = join(process.cwd(), 'resources/native/translation')
  const service = new NativeTranslationService(join(root, 'nomad.db'), fakeStorage(models), resources, downloader as never)
  try {
    const engine = await service.installEngine('test-volume', 'install', true) as { operation: string }
    assert.equal((await waitForOperation(service, engine.operation)).state, 'complete')
    const first = await service.downloadPack('enes', 'test-volume')
    for (let attempt = 0; attempt < 200 && attempts === 0; attempt++) await new Promise((resolve) => setTimeout(resolve, 5))
    assert.equal(attempts, 1)
    await service.cancelOperation(first.operation)
    assert.equal((await waitForOperation(service, first.operation)).state, 'cancelled')
    const retry = await service.downloadPack('enes', 'test-volume')
    assert.equal((await waitForOperation(service, retry.operation)).state, 'failed')
    assert.equal(attempts, 2)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('translation management refuses disconnected storage without redirecting to internal files', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-translation-disconnected-'))
  const models = join(root, 'Translation Models')
  await mkdir(models)
  const service = new NativeTranslationService(join(root, 'nomad.db'), fakeStorage(models, 'disconnected'))
  try {
    const status = await service.status()
    assert.equal(status.storage[0].state, 'disconnected')
    try { await service.installEngine('test-volume', 'install', true); assert.fail('Expected disconnected storage refusal') }
    catch (error) { assert.include((error as Error).message, 'not redirected') }
    assert.isFalse((await service.status()).engine.installed)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('engine installation reports insufficient storage before creating managed files', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-translation-space-'))
  const models = join(root, 'Translation Models')
  await mkdir(models)
  const service = new NativeTranslationService(join(root, 'nomad.db'), fakeStorage(models, 'available', 1024))
  try {
    try { await service.installEngine('test-volume', 'install', true); assert.fail('Expected a storage capacity error') }
    catch (error) { assert.include((error as Error).message, 'Not enough free space') }
    assert.deepEqual(await service.status().then((status) => status.engine.installed), false)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('translation model serving rejects paths outside the configured storage root', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-translation-isolation-'))
  const models = join(root, 'Translation Models')
  const outside = join(root, 'outside')
  await Promise.all([mkdir(models), mkdir(outside)])
  const dbPath = join(root, 'nomad.db')
  const db = new Database(dbPath)
  db.exec(`CREATE TABLE translation_engine_installations (engine_id TEXT PRIMARY KEY,version TEXT,location_id TEXT,relative_path TEXT,manifest_sha256 TEXT,installed_at TEXT);
    CREATE TABLE translation_language_packs (direction TEXT PRIMARY KEY,version TEXT,engine_version TEXT,location_id TEXT,relative_path TEXT,size_bytes INTEGER,manifest_sha256 TEXT,installed_at TEXT);`)
  await symlink(outside, join(models, 'escape'))
  db.prepare('INSERT INTO translation_engine_installations VALUES (?,?,?,?,?,?)').run('bergamot', '0.4.9', 'test-volume', 'escape', '0'.repeat(64), new Date().toISOString())
  db.close()
  const service = new NativeTranslationService(dbPath, fakeStorage(models))
  try {
    const asset = await service.asset('engine', 'translator.js')
    assert.isNull(asset)
    assert.isFalse((await service.status()).engine.installed)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('offline import rejects archives without the pinned translation manifest', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-translation-import-'))
  const models = join(root, 'Translation Models')
  const uploaded = join(root, 'invalid.zip')
  const source = join(process.cwd(), 'resources/native/translation/bergamot/main.js')
  await mkdir(models)
  await copyFile(source, join(root, 'copied.js'))
  await writeFile(uploaded, 'not a zip')
  const service = new NativeTranslationService(join(root, 'nomad.db'), fakeStorage(models))
  try {
    try { await service.importPack('test-volume', uploaded); assert.fail('Expected invalid package rejection') }
    catch (error) { assert.isTrue((error as Error).message.length > 0) }
    assert.deepEqual(await service.status().then((status) => status.directions.filter((item) => item.installed)), [])
  } finally { await rm(root, { recursive: true, force: true }) }
})
