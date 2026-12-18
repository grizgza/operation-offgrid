import { test } from '@japa/runner'
import { mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NativeNotesService, NotesConflictError, buildNotesFtsQuery, markdownFilename, parseMarkdownFile, safeNoteTags, safeNoteTitle, serializeMarkdownFile } from '#services/native_notes_service'
import { notesPolicy } from '#controllers/native_notes_controller'
import type { CategoryDirectory, StorageLocation } from '#services/storage_locations'
import { applicationRoot } from '#config/runtime'

function createStorage(root: string, state: StorageLocation['state'] = 'available') {
  const directory: CategoryDirectory = { category: 'notes', locationId: 'internal-shared', label: 'Internal Notes', path: join(root, 'Notes'), state, readOnly: false, availableBytes: 1024 ** 3 }
  const location: StorageLocation = { id: 'internal-shared', label: 'Internal Shared', path: root, kind: 'internal', state, readOnly: state !== 'available', totalBytes: 1024 ** 3, usedBytes: 0, availableBytes: 1024 ** 3, filesystem: null }
  return { directory, location, storage: { snapshot: async () => ({ directories: [directory], locations: [location] }) } }
}

test('native Notes create, update, search, tag, rename, persist and rebuild FTS from Markdown', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-notes-crud-'))
  const storage = createStorage(root)
  const service = new NativeNotesService(join(root, 'nomad.db'), storage.storage)
  try {
    const initialStatus = await service.status()
    assert.isTrue(initialStatus.available, JSON.stringify(initialStatus))
    const created = await service.create({ title: 'Field Guide', content: 'A quiet desert walk.', tags: ['field', 'Ideas'], locationId: 'internal-shared' })
    assert.match(created.id, /^[\da-f-]{36}$/i)
    assert.equal((await service.list({ search: 'desert' })).total, 1)
    assert.equal((await service.list({ tag: 'IDEAS' })).total, 1)
    assert.equal((await service.scan()).unchanged, 1)
    const files = await readdir(storage.directory.path)
    assert.equal(files.length, 1)
    assert.match(files[0], /^Field-Guide-[\da-f]{8}\.md$/)
    assert.include(await readFile(join(storage.directory.path, files[0]), 'utf8'), 'id:')

    const updated = await service.update(created.id, { title: 'Desert Notes', content: '# Evening\n\n**Keep walking.**', tags: ['travel'], expectedRevision: created.revision })
    assert.isNotNull(updated)
    const titleOnly = await service.update(created.id, { title: 'Desert Notes', content: null, tags: ['travel'], expectedRevision: updated!.revision })
    assert.equal(titleOnly?.content, '# Evening\n\n**Keep walking.**')
    assert.equal((await service.list({ search: 'walking' })).total, 1)
    assert.equal((await service.list({ search: 'quiet' })).total, 0)
    assert.equal((await readdir(storage.directory.path)).join(''), markdownFilename('Desert Notes', created.id))
    const reopened = await service.read(created.id)
    assert.isTrue(Boolean(reopened && 'content' in reopened))
    if (reopened && 'content' in reopened) assert.equal(reopened.content, '# Evening\n\n**Keep walking.**')

    const restarted = new NativeNotesService(join(root, 'nomad.db'), storage.storage)
    assert.equal((await restarted.list({ tag: 'travel' })).total, 1)
    await restarted.reindex()
    assert.equal((await restarted.list({ search: 'Evening' })).total, 1)
    assert.isNotNull(updated)
    assert.isTrue(await restarted.remove(created.id, titleOnly!.revision))
    assert.equal((await restarted.list()).total, 0)
    await restarted.resetForTests()
  } finally { await service.resetForTests(); await rm(root, { recursive: true, force: true }) }
})

test('Markdown scanner discovers external edits and protects concurrent saves with revisions', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-notes-conflict-'))
  const storage = createStorage(root)
  const service = new NativeNotesService(join(root, 'nomad.db'), storage.storage)
  try {
    const note = await service.create({ title: 'Shared', content: 'Original text', tags: [], locationId: 'internal-shared' })
    const filename = (await readdir(storage.directory.path))[0]
    const original = await readFile(join(storage.directory.path, filename), 'utf8')
    await writeFile(join(storage.directory.path, filename), original.replace('Original text', 'Changed outside editor'))
    let conflict: unknown
    try { await service.update(note.id, { title: note.title, content: 'My edit', tags: [], expectedRevision: note.revision }) } catch (cause) { conflict = cause }
    assert.instanceOf(conflict, NotesConflictError)
    assert.equal((conflict as NotesConflictError).current.content, 'Changed outside editor')
    const scan = await service.scan()
    assert.equal(scan.updated, 1)
    assert.equal((await service.list({ search: 'outside' })).total, 1)
    assert.equal((await service.reindex()).updated, 0)
    const movedName = 'Moved shared note.md'
    await rename(join(storage.directory.path, filename), join(storage.directory.path, movedName))
    await service.scan()
    assert.equal((await service.list({ search: 'outside' })).items[0].id, note.id)
  } finally { await service.resetForTests(); await rm(root, { recursive: true, force: true }) }
})

test('Notes storage does not fall back when configured storage disconnects and rejects symlink escapes', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-notes-isolation-'))
  const outside = await mkdtemp(join(tmpdir(), 'nomad-notes-outside-'))
  const available = createStorage(root)
  const service = new NativeNotesService(join(root, 'nomad.db'), available.storage)
  try {
    const note = await service.create({ title: 'Private', content: 'Only in selected storage', tags: [], locationId: 'internal-shared' })
    const disconnected = createStorage(root, 'disconnected')
    const unavailableService = new NativeNotesService(join(root, 'nomad.db'), disconnected.storage)
    assert.equal((await unavailableService.status()).total, 1)
    assert.equal((await unavailableService.status()).accessible, 0)
    const unavailableList = await unavailableService.list()
    assert.equal(unavailableList.items.length, 0)
    assert.equal(unavailableList.total, 0)
    await assert.rejects(() => unavailableService.create({ title: 'No fallback', content: '', tags: [], locationId: 'internal-shared' }), /unavailable or read-only/)
    const escaped = join(root, 'Notes', 'escape.md')
    await writeFile(join(outside, 'secret.md'), 'secret')
    await symlink(join(outside, 'secret.md'), escaped)
    const scan = await service.scan()
    assert.isAtLeast(scan.skipped, 1)
    assert.isNull(await service.read('../secret'))
    assert.equal(await readFile(join(outside, 'secret.md'), 'utf8'), 'secret')
    await unavailableService.resetForTests()
    const restored = await service.read(note.id)
    assert.isTrue(Boolean(restored && 'content' in restored))
    if (restored && 'content' in restored) assert.equal(restored.content, 'Only in selected storage')
  } finally {
    await service.resetForTests()
    await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true })
  }
})

test('Notes remain unified across internal and removable storage and recover after the volume returns', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-notes-multi-'))
  const sdRoot = await mkdtemp(join(tmpdir(), 'nomad-notes-sd-'))
  const internal = createStorage(root)
  const removable: StorageLocation = { ...internal.location, id: 'removable-A1B2-C3D4', label: 'Removable SD', path: sdRoot, kind: 'removable' }
  const sdDirectory: CategoryDirectory = { ...internal.directory, locationId: removable.id, label: removable.label, path: join(sdRoot, 'NOMAD-Shared', 'Notes') }
  const state = { connected: true }
  const storage = { snapshot: async () => ({ locations: [internal.location, { ...removable, state: state.connected ? 'available' as const : 'disconnected' as const, readOnly: !state.connected }], directories: [internal.directory, { ...sdDirectory, state: state.connected ? 'available' as const : 'disconnected' as const, readOnly: !state.connected }] }) }
  const service = new NativeNotesService(join(root, 'nomad.db'), storage)
  try {
    const local = await service.create({ title: 'Local note', content: 'Internal content', tags: [], locationId: 'internal-shared' })
    const external = await service.create({ title: 'SD note', content: 'Removable content', tags: [], locationId: removable.id })
    assert.equal((await service.list()).total, 2)
    state.connected = false
    const disconnected = await service.status()
    assert.equal(disconnected.total, 2)
    assert.equal(disconnected.accessible, 1)
    assert.equal((await service.list()).total, 1)
    const unavailable = await service.read(external.id)
    assert.isTrue(Boolean(unavailable && 'unavailable' in unavailable))
    state.connected = true
    assert.equal((await service.scan()).unchanged, 2)
    const restored = await service.list({ search: 'removable' })
    assert.equal(restored.total, 1)
    assert.equal(restored.items[0].id, external.id)
    assert.equal((await service.read(local.id) as { content: string }).content, 'Internal content')
  } finally { await service.resetForTests(); await rm(root, { recursive: true, force: true }); await rm(sdRoot, { recursive: true, force: true }) }
})

test('Markdown metadata, titles, tags and FTS syntax remain bounded and safe', ({ assert }) => {
  assert.equal(safeNoteTitle('../secrets'), '../secrets')
  assert.throws(() => safeNoteTitle('bad\u0000title'), /visible characters/)
  assert.deepEqual(safeNoteTags([' ideas ', 'ideas', 'work']), ['ideas', 'work'])
  assert.throws(() => safeNoteTags(['x'.repeat(51)]), /visible characters/)
  assert.equal(markdownFilename('../../Notes/unsafe', '12345678-1234-4234-8234-123456789abc'), 'Notesunsafe-12345678.md')
  assert.equal(buildNotesFtsQuery('*** !!!'), '')
  const markdown = serializeMarkdownFile({ id: '12345678-1234-4234-8234-123456789abc', title: 'Portable', tags: ['one'], created: '2026-01-01T00:00:00.000Z', updated: '2026-01-01T00:00:00.000Z' }, '## Body')
  assert.equal(parseMarkdownFile(markdown, 'portable.md', 'internal-shared').content, '## Body')
})

test('Notes editor assets stay local, WYSIWYG-only and responsive under the Notes CSP', async ({ assert }) => {
  const [page, css, layout] = await Promise.all([
    readFile(join(applicationRoot, 'inertia/pages/notes.tsx'), 'utf8'),
    readFile(join(applicationRoot, 'inertia/pages/notes.css'), 'utf8'),
    readFile(join(applicationRoot, 'inertia/layouts/AppLayout.tsx'), 'utf8'),
  ])
  assert.include(page, "suppressHtmlProcessing")
  assert.include(page, "linkPlugin({ validateUrl: safeLink })")
  assert.include(page, 'https://nomad-note.invalid/${target.id}')
  assert.include(page, 'https:\\/\\/nomad-note\\.invalid\\/')
  assert.include(page, "options={['Bold','Italic']}")
  assert.include(page, "options={['bullet','number','check']}")
  assert.include(page, "router.on('before'")
  assert.include(page, 'beforeunload')
  assert.include(layout, 'min-h-[76px]')
  assert.include(layout, '<main className="min-w-0 flex-1 w-full bg-page">')
  assert.notInclude(page, 'diffSourcePlugin')
  assert.notInclude(page, 'imagePlugin')
  assert.notInclude(page, 'document.execCommand')
  assert.include(css, 'flex-wrap: wrap')
  assert.include(css, '@media (max-width: 640px)')
  assert.include(css, 'min-width: 0')
  assert.include(css, "li[role='checkbox']")
  assert.include(css, 'margin-inline: 0')
  assert.include(css, 'padding-inline: 1.625rem 0')
  assert.include(css, 'width: 1rem')
  assert.include(notesPolicy, "script-src 'self'")
  assert.include(notesPolicy, "connect-src 'self'")
  assert.include(notesPolicy, "object-src 'none'")
  assert.include(notesPolicy, "frame-src 'none'")
})
