import { test } from '@japa/runner'
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StorageLocationsService, STORAGE_CATEGORIES } from '#services/storage_locations'

test('initializes only authorized folders, preserves content and assignments across restart', async ({
  assert,
}) => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-initialize-'))
  const privateRoot = join(root, 'private', 'shared')
  const shared = join(root, 'android-shared')
  const home = join(root, 'termux-home')
  const card = join(root, 'A1B2-C3D4', 'Android', 'data', 'com.termux', 'files')
  const config = join(root, 'config.json')
  try {
    await Promise.all([
      mkdir(privateRoot, { recursive: true }),
      mkdir(shared),
      mkdir(join(home, 'storage'), { recursive: true }),
      mkdir(card, { recursive: true }),
    ])
    await symlink(shared, join(home, 'storage', 'shared'))
    await symlink(card, join(home, 'storage', 'external-1'))
    const service = new StorageLocationsService(privateRoot, config, home)
    const fresh = await service.snapshot({ readOnly: true })
    assert.equal(fresh.directories.find((item) => item.category === 'books')?.status, 'missing')
    assert.isFalse(fresh.directories.find((item) => item.category === 'books')?.readOnly)
    assert.equal(fresh.locations.find((item) => item.id === 'android-shared')?.status, 'writable')
    await assert.rejects(() =>
      service.initializeFolders({
        locationId: 'android-shared',
        categories: ['books'],
        confirmed: false,
        useForCategories: true,
      })
    )
    await assert.rejects(() => lstat(join(shared, 'NOMAD-Shared')))
    await mkdir(join(shared, 'NOMAD-Shared', 'Books'), { recursive: true })
    await writeFile(join(shared, 'NOMAD-Shared', 'Books', 'existing.txt'), 'keep')
    const initialized = await service.initializeFolders({
      locationId: 'android-shared',
      categories: [...STORAGE_CATEGORIES],
      confirmed: true,
      useForCategories: true,
    })
    assert.equal(
      await readFile(join(shared, 'NOMAD-Shared', 'Books', 'existing.txt'), 'utf8'),
      'keep'
    )
    const entries = await readdir(join(shared, 'NOMAD-Shared', 'Books'))
    assert.deepEqual(entries.sort(), ['existing.txt'])
    assert.deepEqual(initialized.assignments.books, ['android-shared'])
    assert.equal(
      initialized.directories.find(
        (item) => item.category === 'books' && item.volumeId === 'android-shared'
      )?.status,
      'writable'
    )
    assert.isFalse(initialized.authorizedRoots.some((item) => item.volumeId === 'android-shared'))
    const authorized = await service.authorizeDirectory({
      locationId: 'android-shared',
      relativePath: 'NOMAD-Shared/Books',
      label: 'Books',
    })
    assert.isTrue(
      authorized.authorizedRoots.some(
        (item) => item.volumeId === 'android-shared' && item.relativePath === 'NOMAD-Shared/Books'
      )
    )
    const restarted = await new StorageLocationsService(privateRoot, config, home).snapshot({
      readOnly: true,
    })
    assert.deepEqual(restarted.assignments, initialized.assignments)
    await service.initializeFolders({
      locationId: 'removable-A1B2-C3D4',
      categories: ['roms'],
      confirmed: true,
      useForCategories: true,
    })
    assert.equal(
      await readFile(join(shared, 'NOMAD-Shared', 'Books', 'existing.txt'), 'utf8'),
      'keep'
    )
    const romFolder = await lstat(join(card, 'NOMAD-Shared', 'ROMs'))
    assert.isTrue(romFolder.isDirectory())
    await rm(join(home, 'storage', 'external-1'))
    const disconnected = await service.snapshot({ readOnly: true })
    assert.equal(
      disconnected.locations.find((item) => item.id === 'removable-A1B2-C3D4')?.status,
      'disconnected'
    )
    await assert.rejects(() =>
      service.initializeFolders({
        locationId: 'removable-A1B2-C3D4',
        categories: ['roms'],
        confirmed: true,
        useForCategories: true,
      })
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('rejects protected, linked, invalid and unconfirmed destinations without writing outside storage', async ({
  assert,
}) => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-initialize-security-'))
  const privateRoot = join(root, 'private')
  const shared = join(root, 'shared')
  const home = join(root, 'home')
  const outside = join(root, 'outside')
  try {
    await Promise.all([
      mkdir(privateRoot),
      mkdir(shared),
      mkdir(outside),
      mkdir(join(home, 'storage'), { recursive: true }),
    ])
    await symlink(shared, join(home, 'storage', 'shared'))
    await symlink(outside, join(shared, 'NOMAD-Shared'))
    const service = new StorageLocationsService(privateRoot, join(root, 'config.json'), home)
    const request = {
      locationId: 'android-shared',
      categories: ['books'],
      confirmed: true,
      useForCategories: false,
    }
    await assert.rejects(() => service.initializeFolders(request), /link|outside/)
    await assert.rejects(() => service.initializeFolders({ ...request, locationId: '../outside' }))
    await assert.rejects(() =>
      service.initializeFolders({ ...request, categories: ['../outside'] })
    )
    assert.deepEqual(await readdir(outside), [])
    await rm(join(shared, 'NOMAD-Shared'))
    await mkdir(join(shared, 'NOMAD-Shared'))
    await symlink(outside, join(shared, 'NOMAD-Shared', 'Books'))
    await assert.rejects(() => service.initializeFolders(request), /link|outside/)
    assert.deepEqual(await readdir(outside), [])
    await rm(join(shared, 'NOMAD-Shared', 'Books'))
    await mkdir(join(shared, 'NOMAD-Shared', 'Books'))
    await chmod(join(shared, 'NOMAD-Shared', 'Books'), 0o555)
    const state = await service.snapshot({ readOnly: true })
    assert.equal(state.locations.find((item) => item.id === 'android-shared')?.status, 'writable')
    const readonly = await service.assignContentDirectory({
      category: 'books',
      locationId: 'android-shared',
      relativePath: 'NOMAD-Shared/Books',
      label: 'Books',
    })
    assert.equal(
      readonly.directories.find(
        (item) => item.category === 'books' && item.source === 'explicit-directory'
      )?.status,
      'read-only'
    )
    await chmod(join(shared, 'NOMAD-Shared', 'Books'), 0o700)
  } finally {
    await chmod(join(shared, 'NOMAD-Shared', 'Books'), 0o700).catch(() => {})
    await rm(root, { recursive: true, force: true })
  }
})

test('preserves saved and populated private assignments and reports permission denial', async ({
  assert,
}) => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-initialize-permissions-'))
  const privateRoot = join(root, 'private')
  const shared = join(root, 'shared')
  const home = join(root, 'home')
  try {
    await Promise.all([
      mkdir(join(privateRoot, 'Books'), { recursive: true }),
      mkdir(shared),
      mkdir(join(home, 'storage'), { recursive: true }),
    ])
    await writeFile(join(privateRoot, 'Books', 'book.txt'), 'existing')
    await symlink(shared, join(home, 'storage', 'shared'))
    const service = new StorageLocationsService(privateRoot, join(root, 'config.json'), home)
    const state = await service.initializeFolders({
      locationId: 'android-shared',
      categories: ['books'],
      confirmed: true,
      useForCategories: true,
    })
    assert.deepEqual(state.assignments.books, ['internal-shared', 'android-shared'])
    assert.equal(await readFile(join(privateRoot, 'Books', 'book.txt'), 'utf8'), 'existing')
    await chmod(shared, 0o000)
    const denied = await service.snapshot({ readOnly: true })
    assert.equal(
      denied.locations.find((item) => item.id === 'android-shared')?.status,
      'permission-required'
    )
    await assert.rejects(() =>
      service.initializeFolders({
        locationId: 'android-shared',
        categories: ['music'],
        confirmed: true,
        useForCategories: true,
      })
    )
    await chmod(shared, 0o700)
  } finally {
    await chmod(shared, 0o700).catch(() => {})
    await rm(root, { recursive: true, force: true })
  }
})
