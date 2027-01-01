import { test } from '@japa/runner'
import { mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { StorageLocationsService, STORAGE_CATEGORIES, physicalVolumeForPath, storageAliasHome } from '#services/storage_locations'

test('Termux aliases use the verified Termux home instead of the private runtime HOME', async ({ assert }) => {
  const prefix = '/data/data/com.termux/files/usr'
  assert.equal(storageAliasHome({ platform: 'linux', prefix, termuxVersion: 'fixture', home: '/private/runtime' }), '/data/data/com.termux/files/home')
  assert.equal(storageAliasHome({ platform: 'android', prefix, home: '/private/runtime' }), '/data/data/com.termux/files/home')
  assert.isNull(storageAliasHome({ platform: 'android', prefix: '/untrusted/usr', home: '/private/runtime' }))
  assert.equal(storageAliasHome({ platform: 'darwin', home: '/fixture/home' }), '/fixture/home')
})

test('backup discovery uses Termux aliases and rejects disconnected or protected folders', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-backup-discovery-'))
  const runtime = join(root, 'private-home')
  const termuxHome = join(root, 'termux-home')
  const shared = join(root, 'shared')
  const card = join(root, 'A1B2-C3D4', 'Android', 'data', 'com.termux', 'files')
  try {
    await Promise.all([mkdir(runtime), mkdir(join(termuxHome, 'storage'), { recursive: true }),
      mkdir(join(shared, 'Backup'), { recursive: true }), mkdir(card, { recursive: true }),
      mkdir(join(root, 'A1B2-C3D4', 'Backup'), { recursive: true })])
    await symlink(shared, join(termuxHome, 'storage', 'shared'))
    await symlink(card, join(termuxHome, 'storage', 'external-1'))
    const service = new StorageLocationsService(join(runtime, 'shared'), join(root, 'config.json'), termuxHome)
    const snapshot = await service.snapshot({ readOnly: true })
    assert.isTrue(snapshot.locations.some(location => location.id === 'android-shared' && !location.readOnly))
    assert.isTrue(snapshot.locations.some(location => location.id === 'removable-A1B2-C3D4' && !location.readOnly))
    const selected = await service.resolveBackupDirectory({ locationId: 'android-shared', relativePath: 'Backup', area: 'volume' })
    const removable = await service.resolveBackupDirectory({ locationId: 'removable-A1B2-C3D4', relativePath: 'Backup', area: 'volume' })
    assert.equal(removable.path, await realpath(join(root, 'A1B2-C3D4', 'Backup')))
    assert.equal(selected.path, await realpath(join(shared, 'Backup')))
    const enginePath = '../../scripts/backup-engine.mjs'
    const engine = await import(enginePath)
    const databasePath = join(runtime, 'fixture.sqlite')
    const db = new Database(databasePath)
    db.exec("CREATE TABLE adonis_schema (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO adonis_schema(name) VALUES ('001'); CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT); INSERT INTO notes(body) VALUES ('synthetic')")
    db.close()
    const keyPath = join(runtime, 'app-key')
    const envPath = join(runtime, 'runtime.env')
    const registryPath = join(runtime, 'storage.json')
    const syntheticKey = 'synthetic-test-key-12345678901234567890'
    await Promise.all([writeFile(keyPath, syntheticKey, { mode: 0o600 }),
      writeFile(envPath, 'APP_KEY=' + syntheticKey, { mode: 0o600 }), writeFile(registryPath, '{}', { mode: 0o600 })])
    const backup = await engine.createBackup({
      runtimeRoot: runtime, databasePath, destination: selected.path, authorizedRoot: selected.path,
      applicationRoot: runtime, termuxHome, tempRoot: root, passphrase: 'synthetic-test-passphrase',
      sourceRevision: 'abcdef1234567', authConfigAbsent: true,
      stateFiles: [{ category: 'app-key', path: keyPath }, { category: 'runtime-env', path: envPath },
        { category: 'storage-registry', path: registryPath }],
    })
    const filePath = join(selected.path, backup.fileName)
    const verified = await engine.verifyBackup({ filePath, passphrase: 'synthetic-test-passphrase', tempRoot: root })
    assert.equal(verified.databaseIntegrity, 'ok')
    assert.equal(verified.tableCounts.notes, 1)
    const targetRuntime = await engine.targetCompatibilityProfile({ databasePath, revision: 'abcdef1234567' })
    const plan = await engine.planBackupCompatibility({ filePath, passphrase: 'synthetic-test-passphrase', tempRoot: root, targetRuntime })
    assert.equal(plan.result, 'compatibility-verified')
    await symlink(runtime, join(shared, 'escape'))
    await assert.rejects(() => service.resolveBackupDirectory({ locationId: 'android-shared', relativePath: 'escape', area: 'volume' }))
    await assert.rejects(() => service.resolveBackupDirectory({ locationId: 'android-shared', relativePath: 'Android', area: 'volume' }))
    await assert.rejects(() => service.resolveBackupDirectory({ locationId: 'unknown', relativePath: 'Backup', area: 'volume' }))
    await rm(join(termuxHome, 'storage', 'external-1'))
    await assert.rejects(() => service.resolveBackupDirectory({ locationId: 'removable-A1B2-C3D4', relativePath: 'Backup', area: 'volume' }))
    const privateOnly = new StorageLocationsService(join(runtime, 'shared'), join(root, 'config.json'), join(root, 'missing'))
    assert.isFalse((await privateOnly.snapshot({ readOnly: true })).locations.some(location => location.id === 'android-shared'))
  } finally { await rm(root, { recursive: true, force: true }) }
})
import { planCopypartyExternalVolumes } from '#services/native_copyparty_service'

test('physical volume association follows canonical boundaries across logical aliases', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-volume-alias-'))
  const internal = join(root, 'internal')
  const home = join(root, 'home')
  const card = join(root, 'mounts', 'A1B2-C3D4')
  const files = join(card, 'Android', 'data', 'com.termux', 'files')
  const shared = join(card, 'user-content')
  try {
    await Promise.all([mkdir(internal, { recursive: true }), mkdir(files, { recursive: true }),
      mkdir(join(shared, 'Books'), { recursive: true }), mkdir(join(home, 'storage'), { recursive: true })])
    await symlink(files, join(home, 'storage', 'external-1'))
    await symlink(shared, join(home, 'storage', 'shared'))
    const service = new StorageLocationsService(internal, join(root, 'config.json'), home)
    const state = await service.assignContentDirectory({ category: 'books', locationId: 'android-shared', relativePath: 'Books', label: 'Books' })
    assert.equal(state.locations.find((location) => location.id === 'android-shared')?.physicalVolumeId, 'removable-A1B2-C3D4')
    assert.equal(state.directories.find((directory) => directory.category === 'books' && directory.volumeId === 'android-shared')?.physicalVolumeId, 'removable-A1B2-C3D4')
    assert.include(state.volumes.find((volume) => volume.id === 'removable-A1B2-C3D4')!.locationIds, 'android-shared')
    assert.equal(physicalVolumeForPath(join(root, 'mounts', 'A1B2-C3D4-other', 'Books'), [{ id: 'removable-A1B2-C3D4', path: card }]), 'android-internal-volume')
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('selects an existing Android shared Books folder without changing managed folders or authorizing File Manager', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-books-selection-'))
  const internal = join(root, 'offgrid')
  const shared = join(root, 'shared')
  const home = join(root, 'home')
  try {
    await Promise.all([mkdir(internal, { recursive: true }), mkdir(join(shared, 'Books', 'Écrivain', 'Volume 1'), { recursive: true }), mkdir(join(shared, 'NOMAD-Shared', 'Books'), { recursive: true }), mkdir(join(home, 'storage'), { recursive: true })])
    await symlink(shared, join(home, 'storage', 'shared'))
    const service = new StorageLocationsService(internal, join(root, 'config.json'), home)
    const listing = await service.browseDirectories('android-shared')
    assert.isTrue(listing.directories.some((directory) => directory.relativePath === 'Books'))
    const before = await service.snapshot()
    const after = await service.assignContentDirectory({ category: 'books', locationId: 'android-shared', relativePath: 'Books', label: 'Books' })
    const assigned = after.directories.find((directory) => directory.category === 'books' && directory.relativePath === 'Books' && directory.volumeId === 'android-shared')
    assert.equal(assigned?.path, await realpath(join(shared, 'Books')))
    assert.equal(assigned?.source, 'explicit-directory')
    assert.equal(after.authorizedRoots.length, before.authorizedRoots.length)
    const plan = await planCopypartyExternalVolumes(after, internal)
    assert.isFalse(plan.args.some((argument) => argument.includes(join(shared, 'Books'))), 'service selection must not expand Copyparty exposure')
    const authorized = await service.authorizeDirectory({ locationId: 'android-shared', relativePath: 'Books', label: 'Books' })
    assert.isTrue(authorized.authorizedRoots.some((directory) => directory.path === assigned?.path && directory.fileManagerId.startsWith('shared:')))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('storage registry discovers removable volumes, persists category assignments and reports capacity', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-storage-registry-'))
  const internal = join(root, 'internal')
  const home = join(root, 'home')
  const storage = join(home, 'storage')
  const card = join(storage, 'external-1')
  const sharedAlias = join(storage, 'shared')
  const androidShared = join(root, 'android-shared')
  const cardFiles = join(root, 'storage-mounts', 'A1B2-C3D4', 'Android', 'data', 'com.termux', 'files')
  const config = join(root, 'config', 'storage-locations.json')
  await Promise.all([mkdir(internal, { recursive: true }), mkdir(storage, { recursive: true }), mkdir(cardFiles, { recursive: true }), mkdir(androidShared, { recursive: true })])
  await symlink(cardFiles, card)
  await symlink(androidShared, sharedAlias)
  const service = new StorageLocationsService(internal, config, home)
  try {
    const initial = await service.snapshot()
    const removable = initial.locations.find((location) => location.id === 'removable-A1B2-C3D4')
    assert.isDefined(removable)
    assert.equal(removable!.state, 'available')
    assert.isAbove(removable!.totalBytes ?? 0, 0)
    assert.isAbove(removable!.availableBytes ?? 0, 0)
    assert.equal(initial.volumes.filter((volume) => volume.id === 'android-internal-volume').length, 1)
    assert.deepEqual(initial.volumes.find((volume) => volume.id === 'android-internal-volume')?.locationIds, ['internal-shared', 'android-shared'])

    const assignments = Object.fromEntries(STORAGE_CATEGORIES.map((category) => [category, category === 'roms' ? ['internal-shared', removable!.id] : ['internal-shared']]))
    const updated = await service.setAssignments(assignments, true)
    assert.deepEqual(updated.assignments.roms, ['internal-shared', removable!.id])
    assert.equal(updated.directories.filter((directory) => directory.category === 'roms').length, 2)
    const externalRomPath = join(card, 'NOMAD-Shared', 'ROMs')
    assert.equal(updated.directories.find((directory) => directory.locationId === removable!.id)?.path, await realpath(externalRomPath))
    assert.deepEqual(JSON.parse(await readFile(config, 'utf8')).assignments.roms, ['internal-shared', removable!.id])

    const outside = join(root, 'outside')
    await mkdir(outside)
    await symlink(outside, join(externalRomPath, 'escape'))
    const reread = await service.snapshot()
    assert.equal(reread.directories.find((directory) => directory.locationId === removable!.id)?.state, 'available')
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('disconnected removable storage is reported without redirecting category paths', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-storage-disconnect-'))
  const internal = join(root, 'internal')
  const home = join(root, 'home')
  const storage = join(home, 'storage')
  const card = join(storage, 'external-1')
  const cardFiles = join(root, 'storage-mounts', 'A1B2-C3D4', 'Android', 'data', 'com.termux', 'files')
  const replacementFiles = join(root, 'storage-mounts', 'D4E5-F6A7', 'Android', 'data', 'com.termux', 'files')
  await Promise.all([mkdir(internal, { recursive: true }), mkdir(storage, { recursive: true }), mkdir(cardFiles, { recursive: true })])
  await symlink(cardFiles, card)
  const service = new StorageLocationsService(internal, join(root, 'config.json'), home)
  try {
    const ids = Object.fromEntries(STORAGE_CATEGORIES.map((category) => [category, category === 'roms' ? ['removable-A1B2-C3D4'] : ['internal-shared']]))
    await service.setAssignments(ids, true)
    await rm(card, { recursive: true, force: true })
    await mkdir(replacementFiles, { recursive: true })
    await symlink(replacementFiles, card)
    const state = await service.snapshot()
    const romDirectory = state.directories.find((directory) => directory.category === 'roms')
    assert.equal(romDirectory?.state, 'disconnected')
    assert.equal(romDirectory?.path, join(card, 'NOMAD-Shared', 'ROMs'))
    assert.isFalse(romDirectory?.path.includes('/internal/'))
    assert.deepEqual(state.assignments.roms, ['removable-A1B2-C3D4'])
    assert.equal(state.locations.find((location) => location.id === 'removable-D4E5-F6A7')?.state, 'available')
    await rm(card)
    await symlink(cardFiles, card)
    const reconnected = await service.snapshot()
    assert.deepEqual(reconnected.assignments.roms, ['removable-A1B2-C3D4'])
    assert.equal(reconnected.locations.find((location) => location.id === 'removable-A1B2-C3D4')?.state, 'available')
    assert.equal(reconnected.directories.find((directory) => directory.category === 'roms')?.path,
      await realpath(join(card, 'NOMAD-Shared', 'ROMs')))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('migrates a legacy removable ROMS folder to an explicit persistent assignment without changing its identity', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-storage-existing-roms-'))
  const internal = join(root, 'internal')
  const home = join(root, 'home')
  const storage = join(home, 'storage')
  const alias = join(storage, 'external-1')
  const volumeRoot = join(root, 'mounts', 'A1B2-C3D4')
  const cardFiles = join(volumeRoot, 'Android', 'data', 'com.termux', 'files')
  const existingRoms = join(volumeRoot, 'ROMS')
  await Promise.all([mkdir(internal, { recursive: true }), mkdir(cardFiles, { recursive: true }), mkdir(existingRoms, { recursive: true }), mkdir(storage, { recursive: true })])
  await symlink(cardFiles, alias)
  const service = new StorageLocationsService(internal, join(root, 'config', 'storage-locations.json'), home)
  try {
    const state = await service.snapshot()
    assert.deepEqual(state.assignments.roms, ['internal-shared', 'removable-A1B2-C3D4-existing-roms-1a92d2b8'])
    assert.equal(state.romDirectories.length, 1)
    assert.equal(state.romDirectories[0].path, await realpath(existingRoms))
    assert.include(state.romDirectories[0].label, '/ROMS')
    assert.equal(state.romDirectories[0].state, 'available')
    const canonicalExistingRoms = await realpath(existingRoms)
    assert.equal(state.directories.find((directory) => directory.path === canonicalExistingRoms)?.source, 'explicit-directory')
    assert.equal(state.volumes.filter((volume) => volume.id === 'android-internal-volume').length, 1)
    assert.isTrue(state.authorizedRoots.some((directory) => directory.path === canonicalExistingRoms && directory.fileManagerId === 'roms:removable-A1B2-C3D4-existing-roms-1a92d2b8'))
    const firstConfig = JSON.parse(await readFile(join(root, 'config', 'storage-locations.json'), 'utf8'))
    assert.equal(firstConfig.explicitDirectories.length, 1)
    assert.isTrue(firstConfig.legacyRomMigrationComplete)
    const again = await service.snapshot()
    assert.deepEqual(again.assignments.roms, state.assignments.roms)
    assert.equal(JSON.parse(await readFile(join(root, 'config', 'storage-locations.json'), 'utf8')).explicitDirectories.length, 1)

    const removed = { ...again.assignments, roms: ['internal-shared'] }
    const afterRemoval = await service.setAssignments(removed)
    assert.isFalse(afterRemoval.directories.some((directory) => directory.path === existingRoms), 'unassigned ROMS root is not silently scanned')
    assert.equal(afterRemoval.romDirectories[0].assigned, false, 'saved directory remains available to explicitly reassign')
    assert.isTrue(afterRemoval.authorizedRoots.some((directory) => directory.path === canonicalExistingRoms), 'File Manager authorization is independent of service assignment')
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('supports multiple content directories on one volume without granting File Manager access automatically', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-storage-multiple-roots-'))
  const internal = join(root, 'internal')
  const home = join(root, 'home')
  const storage = join(home, 'storage')
  const alias = join(storage, 'external-1')
  const volumeRoot = join(root, 'mounts', 'A1B2-C3D4')
  const cardFiles = join(volumeRoot, 'Android', 'data', 'com.termux', 'files')
  await Promise.all([mkdir(internal, { recursive: true }), mkdir(cardFiles, { recursive: true }), mkdir(storage, { recursive: true })])
  await symlink(cardFiles, alias)
  const extra = join(cardFiles, 'NOMAD-Shared', 'ROMs', 'Indie')
  await mkdir(extra, { recursive: true })
  const service = new StorageLocationsService(internal, join(root, 'config', 'storage-locations.json'), home)
  try {
    const initial = await service.snapshot()
    const updated = await service.assignContentDirectory({ category: 'roms', locationId: 'removable-A1B2-C3D4', relativePath: 'NOMAD-Shared/ROMs/Indie', label: 'Indie ROMs' })
    const indie = updated.directories.find((directory) => directory.label === 'Indie ROMs')
    assert.equal(indie?.volumeId, 'removable-A1B2-C3D4')
    assert.equal(indie?.path, await realpath(extra))
    assert.isTrue(updated.assignments.roms.includes(indie!.locationId))
    assert.isFalse(updated.authorizedRoots.some((directory) => directory.path === indie?.path), 'service assignments do not implicitly authorize File Manager exposure')
    assert.equal(updated.volumes.find((volume) => volume.id === 'android-internal-volume')?.locationIds.length, 1)
    assert.equal(initial.assignments.roms.includes(indie!.locationId), false)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('an explicitly authorized shared root remains browsable independently of its service assignment', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-storage-authorized-root-'))
  const internal = join(root, 'internal')
  const home = join(root, 'home')
  await mkdir(join(internal, 'Personal'), { recursive: true })
  const service = new StorageLocationsService(internal, join(root, 'config', 'storage-locations.json'), home)
  try {
    const state = await service.authorizeDirectory({ locationId: 'internal-shared', relativePath: 'Personal', label: 'Personal files' })
    const personal = state.authorizedRoots.find((directory) => directory.label === 'Personal files')
    assert.isDefined(personal)
    assert.equal(personal?.path, await realpath(join(internal, 'Personal')))
    assert.isFalse(state.directories.some((directory) => directory.path === personal?.path))
    await assert.rejects(() => service.authorizeDirectory({ locationId: 'internal-shared', relativePath: '../outside', label: 'Escape' }), /permitted shared user-content folder/)
    const repeated = await service.authorizeDirectory({ locationId: 'internal-shared', relativePath: 'Personal', label: 'Personal files' })
    assert.equal(repeated.authorizedRoots.filter((directory) => directory.label === 'Personal files').length, 1)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('picker browses permitted card folders without granting file-sharing access', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-storage-picker-'))
  const internal = join(root, 'internal')
  const home = join(root, 'home')
  const storage = join(home, 'storage')
  const alias = join(storage, 'external-1')
  const volumeRoot = join(root, 'mounts', 'A1B2-C3D4')
  const cardFiles = join(volumeRoot, 'Android', 'data', 'com.termux', 'files')
  const outside = join(root, 'outside')
  await Promise.all([mkdir(join(internal, 'Personal', 'Photos'), { recursive: true }), mkdir(outside, { recursive: true }), mkdir(join(cardFiles, 'NOMAD-Shared', 'Books'), { recursive: true }), mkdir(join(cardFiles, 'usr'), { recursive: true }), mkdir(storage, { recursive: true })])
  await mkdir(join(internal, '.hist'))
  await mkdir(join(cardFiles, 'NOMAD-Shared', '.ssh'))
  await mkdir(join(volumeRoot, 'Books'), { recursive: true })
  await mkdir(join(volumeRoot, 'XYZ', 'Manuals'), { recursive: true })
  await mkdir(join(volumeRoot, 'ROMS'), { recursive: true })
  await symlink(outside, join(volumeRoot, 'Escape'))
  await symlink(cardFiles, alias)
  await symlink(outside, join(internal, 'Personal', 'Escape'))
  const service = new StorageLocationsService(internal, join(root, 'config', 'storage-locations.json'), home)
  try {
    const initial = await service.browseDirectories('internal-shared')
    assert.deepEqual(initial.directories.map((item) => item.name), ['Personal'])
    assert.isFalse((await service.snapshot()).authorizedRoots.some((item) => item.relativePath === 'Personal'))
    const nested = await service.browseDirectories('internal-shared', 'Personal')
    assert.deepEqual(nested.directories.map((item) => item.name), ['Photos'])
    assert.isTrue(nested.canSelect)

    const selected = await service.resolveBackupDirectory({ locationId: 'removable-A1B2-C3D4', relativePath: 'XYZ/Manuals', area: 'volume' })
    assert.equal(selected.path, await realpath(join(volumeRoot, 'XYZ', 'Manuals')))
    await assert.rejects(() => service.resolveBackupDirectory({ locationId: 'removable-A1B2-C3D4', relativePath: 'Escape', area: 'volume' }))
    await assert.rejects(() => service.resolveBackupDirectory({ locationId: 'removable-A1B2-C3D4', relativePath: '../outside', area: 'volume' }))
    await assert.rejects(() => service.resolveBackupDirectory({ locationId: 'removable-A1B2-C3D4', relativePath: 'Android', area: 'volume' }))
    await assert.rejects(() => service.resolveBackupDirectory({ locationId: 'removable-A1B2-C3D4', relativePath: 'NOMAD-Shared/Books', area: 'managed' }))

    const card = await service.browseDirectories('removable-A1B2-C3D4')
    assert.deepEqual(card.directories.map((item) => item.name), ['Books', 'ROMS', 'XYZ'])
    const managed = await service.browseDirectories('removable-A1B2-C3D4', 'NOMAD-Shared', 'managed')
    assert.deepEqual(managed.directories.map((item) => item.name), ['Books'])
    const nestedCard = await service.browseDirectories('removable-A1B2-C3D4', 'XYZ')
    assert.deepEqual(nestedCard.directories.map((item) => item.name), ['Manuals'])
    const before = await service.snapshot()
    const assigned = await service.assignContentDirectory({ category: 'books', locationId: 'removable-A1B2-C3D4', relativePath: 'Books', label: 'Books' })
    assert.equal(assigned.directories.find((item) => item.category === 'books' && item.volumeId === 'removable-A1B2-C3D4' && item.relativePath === 'Books')?.path, await realpath(join(volumeRoot, 'Books')))
    const other = await service.assignContentDirectory({ category: 'music', locationId: 'removable-A1B2-C3D4', relativePath: 'XYZ/Manuals', label: 'Manuals' })
    assert.equal(other.authorizedRoots.length, before.authorizedRoots.length)
    assert.isFalse((await planCopypartyExternalVolumes(other, internal)).args.some((arg) => arg.includes(join(volumeRoot, 'Books'))))
    await assert.rejects(() => service.browseDirectories('removable-A1B2-C3D4', 'Android'), /outside permitted/)
    await assert.rejects(() => service.browseDirectories('removable-A1B2-C3D4', 'Escape'), /safely opened/)
    await assert.rejects(() => service.assignContentDirectory({ category: 'books', locationId: 'removable-A1B2-C3D4', relativePath: '../outside', label: 'bad' }), /permitted/)
    await assert.rejects(() => service.browseDirectories('internal-shared', '.hist'), /outside permitted/)
    await assert.rejects(() => service.browseDirectories('removable-A1B2-C3D4', 'NOMAD-Shared/.ssh'), /outside permitted/)
    await assert.rejects(() => service.authorizeDirectory({ locationId: 'removable-A1B2-C3D4', relativePath: 'Android', label: 'System files' }), /private and system/)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('additional File Manager authorization can be explicitly revoked without changing service assignments', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-storage-revoke-'))
  const internal = join(root, 'internal')
  const home = join(root, 'home')
  await mkdir(join(internal, 'Personal'), { recursive: true })
  const service = new StorageLocationsService(internal, join(root, 'config', 'storage-locations.json'), home)
  try {
    const authorized = await service.authorizeDirectory({ locationId: 'internal-shared', relativePath: 'Personal', label: 'Personal' })
    const additional = authorized.authorizedRoots.find((item) => item.fileManagerId.startsWith('shared:'))!
    await assert.rejects(() => service.revokeAdditionalAuthorization(additional.fileManagerId, false), /Confirm/)
    const revoked = await service.revokeAdditionalAuthorization(additional.fileManagerId, true)
    assert.isFalse(revoked.authorizedRoots.some((item) => item.fileManagerId === additional.fileManagerId))
    assert.deepEqual(revoked.assignments, authorized.assignments)
    await assert.rejects(() => service.revokeAdditionalAuthorization('documents:internal-shared', true), /Built-in/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
