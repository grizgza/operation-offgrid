import { test } from '@japa/runner'
import { mkdtemp, mkdir, readFile, realpath, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StorageLocationsService, STORAGE_CATEGORIES } from '#services/storage_locations'

test('storage registry discovers removable volumes, persists category assignments and reports capacity', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-storage-registry-'))
  const internal = join(root, 'internal')
  const home = join(root, 'home')
  const storage = join(home, 'storage')
  const card = join(storage, 'external-1')
  const cardFiles = join(root, 'storage-mounts', 'A1B2-C3D4', 'Android', 'data', 'com.termux', 'files')
  const config = join(root, 'config', 'storage-locations.json')
  await Promise.all([mkdir(internal, { recursive: true }), mkdir(storage, { recursive: true }), mkdir(cardFiles, { recursive: true })])
  await symlink(cardFiles, card)
  const service = new StorageLocationsService(internal, config, home)
  try {
    const initial = await service.snapshot()
    const removable = initial.locations.find((location) => location.id === 'removable-A1B2-C3D4')
    assert.isDefined(removable)
    assert.equal(removable!.state, 'available')
    assert.isAbove(removable!.totalBytes ?? 0, 0)
    assert.isAbove(removable!.availableBytes ?? 0, 0)

    const assignments = Object.fromEntries(STORAGE_CATEGORIES.map((category) => [category, category === 'roms' ? ['internal-shared', removable!.id] : ['internal-shared']]))
    const updated = await service.setAssignments(assignments)
    assert.deepEqual(updated.assignments.roms, ['internal-shared', removable!.id])
    assert.equal(updated.directories.filter((directory) => directory.category === 'roms').length, 2)
    const externalRomPath = join(card, 'NOMAD-Shared', 'ROMs')
    assert.equal(updated.directories.find((directory) => directory.locationId === removable!.id)?.path, externalRomPath)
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
    await service.setAssignments(ids)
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
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('discovers an existing removable ROMS folder case-insensitively without changing saved category assignments', async ({ assert }) => {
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
    assert.deepEqual(state.assignments.roms, ['internal-shared'])
    assert.equal(state.romDirectories.length, 1)
    assert.equal(state.romDirectories[0].path, await realpath(existingRoms))
    assert.include(state.romDirectories[0].label, 'existing /ROMS')
    assert.equal(state.romDirectories[0].state, 'available')
    assert.isFalse(state.directories.some((directory) => directory.path === existingRoms))
    assert.deepEqual(JSON.parse(await readFile(join(root, 'config', 'storage-locations.json'), 'utf8').catch(() => '{}')), {})
  } finally { await rm(root, { recursive: true, force: true }) }
})
