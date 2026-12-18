import { test } from '@japa/runner'
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { createHash } from 'node:crypto'
import { NativeFileManagerService } from '#services/native_file_manager_service'
import { StorageLocationsService } from '#services/storage_locations'

test('authorized directories use their assigned category and retain distinct physical locations', async ({ assert }) => {
  const base = await mkdtemp(join(tmpdir(), 'offgrid-quick-access-'))
  const internal = join(base, 'internal')
  const shared = join(base, 'shared')
  const home = join(base, 'home')
  try {
    await Promise.all([mkdir(internal, { recursive: true }), mkdir(join(shared, 'Books'), { recursive: true }), mkdir(join(home, 'storage'), { recursive: true })])
    await symlink(shared, join(home, 'storage', 'shared'))
    const storage = new StorageLocationsService(internal, join(base, 'config.json'), home)
    await storage.assignContentDirectory({ category: 'books', locationId: 'android-shared', relativePath: 'Books', label: 'Books' })
    await storage.authorizeDirectory({ locationId: 'android-shared', relativePath: 'Books', label: 'Books' })
    const roots = await new NativeFileManagerService(storage).roots()
    const books = roots.find((root) => root.relativePath === 'Books' && root.locationId === 'android-shared')
    assert.equal(books?.category, 'books')
    assert.include(books?.categories ?? [], 'books')
    assert.equal(books?.physicalVolumeKey, 'android-internal-volume')
    assert.equal(roots.filter((root) => root.locationId === 'android-shared' && root.relativePath === 'Books').length, 1)
  } finally { await rm(base, { recursive: true, force: true }) }
})

async function fixture() {
  const base = await mkdtemp(join(tmpdir(), 'nomad-files-'))
  const internal = join(base, 'internal')
  const removable = join(base, 'removable')
  const outside = join(base, 'outside')
  await Promise.all([mkdir(internal), mkdir(removable), mkdir(outside)])
  const directories = [
    {
      category: 'books',
      locationId: 'internal-shared',
      label: 'Internal',
      path: join(internal, 'Books'),
      state: 'available',
      readOnly: false,
      availableBytes: 10_000_000,
    },
    {
      category: 'downloads',
      locationId: 'removable-A1B2-C3D4',
      label: 'SD Card',
      path: join(removable, 'Downloads'),
      state: 'available',
      readOnly: false,
      availableBytes: 10_000_000,
    },
  ]
  await Promise.all(directories.map((directory) => mkdir(directory.path, { recursive: true })))
  const locations = [
    {
      id: 'internal-shared',
      label: 'Internal',
      path: internal,
      kind: 'internal',
      state: 'available',
      readOnly: false,
      totalBytes: 100,
      usedBytes: 20,
      availableBytes: 80,
      filesystem: null,
    },
    {
      id: 'removable-A1B2-C3D4',
      label: 'SD Card',
      path: removable,
      kind: 'removable',
      state: 'available',
      readOnly: false,
      totalBytes: 100,
      usedBytes: 20,
      availableBytes: 80,
      filesystem: 'exfat',
    },
  ]
  let mode: 'available' | 'disconnected' | 'read-only' = 'available'
  const storage = {
    snapshot: async () => ({
      directories: directories.map((item) => ({
        ...item,
        state:
          mode === 'disconnected' && item.locationId.includes('removable')
            ? 'disconnected'
            : item.state,
        readOnly: mode === 'read-only' && item.locationId.includes('removable'),
      })),
      locations: locations.map((item) => ({
        ...item,
        state:
          mode === 'disconnected' && item.id.includes('removable') ? 'disconnected' : 'available',
        readOnly: mode === 'read-only' && item.id.includes('removable'),
      })),
      authorizedRoots: directories.map((item) => ({
        ...item,
        state: mode === 'disconnected' && item.locationId.includes('removable') ? 'disconnected' : item.state,
        readOnly: mode === 'read-only' && item.locationId.includes('removable'),
        id: `${item.category}:${item.locationId}`,
        fileManagerId: `${item.category}:${item.locationId}`,
        volumeId: item.locationId,
        source: 'category-assignment',
      })),
    }),
  }
  return {
    base,
    internal,
    removable,
    outside,
    directories,
    storage,
    service: new NativeFileManagerService(storage as never),
    setMode: (value: typeof mode) => {
      mode = value
    },
  }
}

test('legacy removable ROM roots use a short storage label in File Manager', async ({ assert }) => {
  const state = await fixture()
  try {
    const snapshot = await state.storage.snapshot()
    const legacy = {
      ...snapshot.authorizedRoots[1], category: 'roms', source: 'explicit-directory',
      externalVolumeChild: true, relativePath: 'ROMS', label: 'Removable microSD (Termux app-specific storage) · /ROMS',
      fileManagerId: 'roms:legacy',
    }
    const service = new NativeFileManagerService({ snapshot: async () => ({ ...snapshot, authorizedRoots: [legacy] }) } as never)
    const roots = await service.roots()
    assert.equal(roots[0].folderLabel, 'ROMS')
    assert.equal(roots[0].volumeLabel, 'microSD Card')
  } finally { await rm(state.base, { recursive: true, force: true }) }
})

test('native File Manager streams multi-megabyte uploads and verifies cross-volume copies before moves', async ({
  assert,
}) => {
  const state = await fixture()
  try {
    const roots = await state.service.roots()
    assert.equal(roots.length, 2)
    assert.isFalse('path' in roots[0], 'server filesystem paths are not sent to the browser')
    const payload = Buffer.alloc(4 * 1024 * 1024, 0x4e)
    const digest = createHash('sha256').update(payload).digest('hex')
    await state.service.upload(
      'books:internal-shared',
      '',
      'field guide.bin',
      Readable.from(payload),
      payload.length
    )
    assert.equal(
      createHash('sha256')
        .update(await readFile(join(state.internal, 'Books', 'field guide.bin')))
        .digest('hex'),
      digest
    )

    await state.service.transfer({
      rootId: 'books:internal-shared',
      sourcePath: 'field guide.bin',
      destinationRootId: 'downloads:removable-A1B2-C3D4',
      destinationPath: '',
      mode: 'copy',
    })
    assert.equal(
      createHash('sha256')
        .update(await readFile(join(state.removable, 'Downloads', 'field guide.bin')))
        .digest('hex'),
      digest
    )
    assert.equal(
      await readFile(join(state.internal, 'Books', 'field guide.bin')).then(
        (value) => value.length
      ),
      payload.length
    )

    await state.service
      .transfer({
        rootId: 'books:internal-shared',
        sourcePath: 'field guide.bin',
        destinationRootId: 'downloads:removable-A1B2-C3D4',
        destinationPath: '',
        mode: 'move',
      })
      .then(
        () => assert.fail('collision should be rejected'),
        (error) => assert.match(error.message, /already contains/)
      )
    await rm(join(state.removable, 'Downloads', 'field guide.bin'))
    await state.service.transfer({
      rootId: 'books:internal-shared',
      sourcePath: 'field guide.bin',
      destinationRootId: 'downloads:removable-A1B2-C3D4',
      destinationPath: '',
      mode: 'move',
    })
    let originalMissing = false
    try {
      await readFile(join(state.internal, 'Books', 'field guide.bin'))
    } catch {
      originalMissing = true
    }
    assert.isTrue(originalMissing)
    assert.equal(
      createHash('sha256')
        .update(await readFile(join(state.removable, 'Downloads', 'field guide.bin')))
        .digest('hex'),
      digest
    )
  } finally {
    await rm(state.base, { recursive: true, force: true })
  }
})

test('native File Manager opens author folders with commas and Unicode', async ({ assert }) => {
  const state = await fixture()
  try {
    const author = 'Brontë, Emily'
    await mkdir(join(state.internal, 'Books', author))
    await writeFile(join(state.internal, 'Books', author, 'Reading.epub'), 'fixture')
    const query = new URLSearchParams({ rootId: 'books:internal-shared', path: author })
    assert.include(query.toString(), '%2C')
    const listing = await state.service.list({
      rootId: query.get('rootId'),
      path: query.get('path'),
    })
    assert.equal(listing.entries[0].name, 'Reading.epub')
  } finally {
    await rm(state.base, { recursive: true, force: true })
  }
})

test('File Manager preserves spaces, Unicode, percent signs, apostrophes and parentheses across file operations', async ({ assert }) => {
  const state = await fixture()
  try {
    const originalName = "Brontë's 50% field guide (édition).txt"
    const renamedName = "O’Connor's 25% notes (Δ).txt"
    const content = 'special-name fixture'
    await writeFile(join(state.internal, 'Books', originalName), content)

    const query = new URLSearchParams({ rootId: 'books:internal-shared', path: originalName })
    assert.match(query.toString(), /%25/)
    const listing = await state.service.list({ rootId: query.get('rootId'), path: '' })
    assert.ok(listing.entries.some((entry) => entry.name === query.get('path')))

    const download = await state.service.download('books:internal-shared', query.get('path'))
    const chunks: Buffer[] = []
    for await (const chunk of download.stream) chunks.push(Buffer.from(chunk))
    assert.equal(download.name, originalName)
    assert.equal(Buffer.concat(chunks).toString('utf8'), content)

    await state.service.rename('books:internal-shared', originalName, renamedName)
    assert.equal(await readFile(join(state.internal, 'Books', renamedName), 'utf8'), content)
    assert.deepEqual((await state.service.list({ rootId: 'books:internal-shared' })).entries.map((entry) => entry.name), [renamedName])

    await state.service.remove('books:internal-shared', renamedName, true)
    await assert.rejects(() => readFile(join(state.internal, 'Books', renamedName)))
  } finally {
    await rm(state.base, { recursive: true, force: true })
  }
})

test('native File Manager rejects traversal and symlink escapes, preserves unavailable assignments and requires confirmed deletion', async ({
  assert,
}) => {
  const state = await fixture()
  try {
    await writeFile(join(state.outside, 'secret.txt'), 'private')
    await writeFile(join(state.internal, 'Books', '.env'), 'fixture')
    await writeFile(join(state.internal, 'Books', 'private.key'), 'fixture')
    await symlink(join(state.outside, 'secret.txt'), join(state.internal, 'Books', 'escape.txt'))
    const listing = await state.service.list({ rootId: 'books:internal-shared' })
    assert.isFalse(listing.entries.some((entry) => entry.name === '.env' || entry.name === 'private.key'))
    await assert.rejects(() => state.service.download('books:internal-shared', '.env'), /not valid/)
    await assert.rejects(() => state.service.download('books:internal-shared', 'private.key'), /not valid/)
    assert.equal(listing.entries.find((entry) => entry.name === 'escape.txt')?.type, 'link')
    await assert.rejects(
      () => state.service.download('books:internal-shared', 'escape.txt'),
      /Symbolic links/
    )
    await assert.rejects(
      () => state.service.list({ rootId: 'books:internal-shared', path: '../outside' }),
      /not valid/
    )
    await state.service.createFolder('books:internal-shared', '', 'Temporary')
    await assert.rejects(
      () => state.service.remove('books:internal-shared', 'Temporary', false),
      /Confirm permanent deletion/
    )
    await state.service.remove('books:internal-shared', 'Temporary', true)
    state.setMode('disconnected')
    await assert.rejects(
      () => state.service.list({ rootId: 'downloads:removable-A1B2-C3D4' }),
      /disconnected/
    )
    const roots = await state.service.roots()
    assert.equal(
      roots.find((root) => root.id === 'downloads:removable-A1B2-C3D4')?.state,
      'disconnected'
    )
  } finally {
    await rm(state.base, { recursive: true, force: true })
  }
})

test('native File Manager sorts, searches and bounds directory pagination', async ({ assert }) => {
  const state = await fixture()
  try {
    for (let index = 0; index < 235; index++)
      await writeFile(
        join(state.internal, 'Books', `Book ${String(index).padStart(3, '0')}.txt`),
        'x'.repeat((index % 80) + 1)
      )
    const first = await state.service.list({
      rootId: 'books:internal-shared',
      page: 1,
      sort: 'name',
    })
    const second = await state.service.list({
      rootId: 'books:internal-shared',
      page: 2,
      sort: 'name',
    })
    assert.equal(first.entries.length, 100)
    assert.equal(first.total, 235)
    assert.equal(second.entries.length, 100)
    const filtered = await state.service.list({
      rootId: 'books:internal-shared',
      search: 'Book 234',
    })
    assert.equal(filtered.entries.length, 1)
    assert.equal(filtered.entries[0].name, 'Book 234.txt')
  } finally {
    await rm(state.base, { recursive: true, force: true })
  }
})

test('File Manager uses explicit authorized roots independently of service assignments', async ({ assert }) => {
  const base = await mkdtemp(join(tmpdir(), 'nomad-file-manager-authorized-root-'))
  const internal = join(base, 'internal')
  const personal = join(internal, 'Personal')
  await mkdir(personal, { recursive: true })
  const storage = {
    snapshot: async () => ({
      locations: [{ id: 'internal-shared', label: 'Internal', path: internal, kind: 'internal', state: 'available', readOnly: false, totalBytes: null, usedBytes: null, availableBytes: null, filesystem: null }],
      directories: [],
      authorizedRoots: [{ id: 'shared:personal', fileManagerId: 'shared:personal', category: 'documents', locationId: 'internal-shared', volumeId: 'internal-shared', label: 'Personal files', relativePath: 'Personal', path: personal, state: 'available', readOnly: false, availableBytes: null, source: 'explicit-directory' }],
    }),
  }
  const service = new NativeFileManagerService(storage as never)
  try {
    const roots = await service.roots()
    assert.equal(roots.length, 1)
    assert.equal(roots[0].id, 'shared:personal')
    assert.equal(roots[0].folderLabel, 'Personal — Internal Storage')
    assert.isFalse('path' in roots[0])
    await service.createFolder('shared:personal', '', 'New Folder')
    assert.equal((await readdir(personal)).includes('New Folder'), true)
  } finally { await rm(base, { recursive: true, force: true }) }
})

test('native File Manager renames files and folders and copies folder trees between configured roots', async ({
  assert,
}) => {
  const state = await fixture()
  try {
    await state.service.createFolder('books:internal-shared', '', 'Field Notes')
    await writeFile(join(state.internal, 'Books', 'Field Notes', 'entry.txt'), 'camp notes')
    await state.service.rename('books:internal-shared', 'Field Notes/entry.txt', 'day-one.txt')
    await state.service.rename('books:internal-shared', 'Field Notes', 'Trip Notes')
    await state.service.transfer({
      rootId: 'books:internal-shared',
      sourcePath: 'Trip Notes',
      destinationRootId: 'downloads:removable-A1B2-C3D4',
      destinationPath: '',
      mode: 'copy',
    })

    assert.equal(
      await readFile(join(state.removable, 'Downloads', 'Trip Notes', 'day-one.txt'), 'utf8'),
      'camp notes'
    )
    assert.equal(
      await readFile(join(state.internal, 'Books', 'Trip Notes', 'day-one.txt'), 'utf8'),
      'camp notes'
    )
  } finally {
    await rm(state.base, { recursive: true, force: true })
  }
})

test('native File Manager serializes concurrent same-name uploads without replacing the first completed file', async ({
  assert,
}) => {
  const state = await fixture()
  try {
    const first = Buffer.alloc(256 * 1024, 0x41)
    const second = Buffer.alloc(256 * 1024, 0x42)
    const results = await Promise.allSettled([
      state.service.upload(
        'books:internal-shared',
        '',
        'collision.bin',
        Readable.from(first),
        first.length
      ),
      state.service.upload(
        'books:internal-shared',
        '',
        'collision.bin',
        Readable.from(second),
        second.length
      ),
    ])
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1)
    assert.equal(results.filter((result) => result.status === 'rejected').length, 1)
    const saved = await readFile(join(state.internal, 'Books', 'collision.bin'))
    assert.ok(saved.equals(first) || saved.equals(second))
    const names = await readdir(join(state.internal, 'Books'))
    assert.deepEqual(
      names.filter((name) => name.startsWith('.nomad-')),
      []
    )
  } finally {
    await rm(state.base, { recursive: true, force: true })
  }
})

test('direct microSD authorizations use the selected folder boundary for every category', async ({ assert }) => {
  const base = await mkdtemp(join(tmpdir(), 'offgrid-card-authorization-'))
  const home = join(base, 'home')
  const internal = join(base, 'internal')
  const card = join(base, 'A1B2-C3D4')
  const appFiles = join(card, 'Android', 'data', 'com.termux', 'files')
  const config = join(base, 'storage.json')
  try {
    await Promise.all([
      mkdir(appFiles, { recursive: true }),
      mkdir(join(home, 'storage'), { recursive: true }),
      mkdir(join(internal, 'Books'), { recursive: true }),
      mkdir(join(card, 'Books', 'Nested'), { recursive: true }),
      mkdir(join(card, 'ROMs'), { recursive: true }),
      mkdir(join(card, 'Music', 'Books'), { recursive: true }),
      mkdir(join(card, 'PrivateSibling'), { recursive: true }),
      mkdir(join(appFiles, 'NOMAD-Shared', 'Documents'), { recursive: true }),
    ])
    await symlink(appFiles, join(home, 'storage', 'external-1'))
    await writeFile(join(card, 'Books', 'Nested', 'sample.epub'), 'fixture')
    const storage = new StorageLocationsService(internal, config, home)
    const volume = 'removable-A1B2-C3D4'
    for (const [locationId, relativePath, area] of [
      [volume, 'Books', 'volume'], [volume, 'Books/Nested', 'volume'],
      [volume, 'Music/Books', 'volume'], [volume, 'ROMs', 'volume'],
      [volume, 'NOMAD-Shared/Documents', 'managed'], ['internal-shared', 'Books', 'volume'],
    ] as const) {
      await storage.authorizeDirectory({ locationId, relativePath, area, label: relativePath })
    }
    // No service assignment is needed for any of these authorizations.
    const restarted = new StorageLocationsService(internal, config, home)
    const service = new NativeFileManagerService(restarted)
    const roots = await service.roots()
    const direct = roots.find((root) => root.locationId === volume && root.relativePath === 'Books')!
    const nested = roots.find((root) => root.relativePath === 'Books/Nested')!
    const other = roots.find((root) => root.relativePath === 'Music/Books')!
    assert.equal(direct.folderLabel, 'Books')
    assert.equal(nested.folderLabel, 'Books/Nested')
    assert.notEqual(direct.id, other.id)
    assert.equal((await service.list({ rootId: direct.id, path: 'Nested' })).entries[0].name, 'sample.epub')
    assert.equal((await service.list({ rootId: nested.id })).entries[0].name, 'sample.epub')
    assert.equal((await service.list({ rootId: other.id })).total, 0)
    await assert.rejects(() => service.list({ rootId: direct.id, path: '../PrivateSibling' }), /boundary|valid/)
    await symlink(join(card, 'PrivateSibling'), join(card, 'Books', 'escape'))
    await assert.rejects(() => service.list({ rootId: direct.id, path: 'escape' }), /Symbolic links/)
    await assert.rejects(() => service.list({ rootId: 'shared:unregistered' }), /not authorized/)
    await restarted.revokeAdditionalAuthorization(direct.id, true)
    await assert.rejects(() => service.list({ rootId: direct.id }), /not authorized/)
    // Replacing an authorized nested path with a symlink cannot escape the card.
    await rm(join(card, 'Books', 'Nested'), { recursive: true })
    await symlink(join(card, 'PrivateSibling'), join(card, 'Books', 'Nested'))
    await assert.rejects(() => service.list({ rootId: nested.id }), /unavailable|missing|boundary|invalid|symbolic/i)
  } finally { await rm(base, { recursive: true, force: true }) }
})

test('File Manager sorts folders first with natural case-insensitive names in both directions', async ({ assert }) => {
  const state = await fixture()
  try {
    const books = join(state.internal, 'Books')
    for (const name of ['Folder 10', 'folder 2', 'Archive']) await mkdir(join(books, name))
    for (const name of ['File 10.txt', 'file 2.txt', 'Alpha.txt']) await writeFile(join(books, name), 'x')
    const names = async (direction?: string, search?: string) =>
      (await state.service.list({ rootId: 'books:internal-shared', direction, search })).entries.map((entry) => entry.name)
    assert.deepEqual(await names(), ['Archive', 'folder 2', 'Folder 10', 'Alpha.txt', 'file 2.txt', 'File 10.txt'])
    assert.deepEqual(await names('desc'), ['Folder 10', 'folder 2', 'Archive', 'File 10.txt', 'file 2.txt', 'Alpha.txt'])
    assert.deepEqual(await names('desc', 'folder'), ['Folder 10', 'folder 2'])
    const nested = await state.service.list({ rootId: 'books:internal-shared', path: 'Archive', direction: 'desc' })
    assert.equal(nested.total, 0)
    await mkdir(join(state.removable, 'Downloads', 'Folder 10'))
    await mkdir(join(state.removable, 'Downloads', 'Folder 2'))
    const other = await state.service.list({ rootId: 'downloads:removable-A1B2-C3D4' })
    assert.deepEqual(other.entries.map((entry) => entry.name), ['Folder 2', 'Folder 10'])
    const bySize = await state.service.list({ rootId: 'books:internal-shared', sort: 'size', direction: 'desc' })
    assert.isTrue(bySize.entries.slice(0, 3).every((entry) => entry.type === 'directory'))
  } finally { await rm(state.base, { recursive: true, force: true }) }
})
