import { test } from '@japa/runner'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decodeMapArchiveParam, deleteAuthorizedMapArchive, MapArchiveError } from '../../app/utils/map_archive_name.js'

test('map archive route decodes exactly once and rejects unsafe names', ({ assert }) => {
  for (const name of ['rome.pmtiles', 'firenze copy.pmtiles', 'Rome (copy).pmtiles', '100%20 Rome.pmtiles', '東京.pmtiles']) {
    assert.equal(decodeMapArchiveParam(encodeURIComponent(name)), name)
  }
  for (const name of ['../secret.pmtiles', 'a/b.pmtiles', 'a\\b.pmtiles', '.hidden.pmtiles', 'a\u0000.pmtiles', 'wrong.txt']) {
    assert.throws(() => decodeMapArchiveParam(encodeURIComponent(name)), MapArchiveError)
  }
  assert.throws(() => decodeMapArchiveParam('%ZZ.pmtiles'), MapArchiveError)
})

test('delete removes only the selected regular file under authorized map storage', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-map-delete-'))
  const storage = join(root, 'maps')
  const directory = join(storage, 'pmtiles')
  await mkdir(directory, { recursive: true })
  const names = ['standard.pmtiles', 'firenze copy.pmtiles', 'Rome (copy).pmtiles', 'legacy.pmtiles', 'v4.pmtiles']
  try {
    for (const name of names) await writeFile(join(directory, name), name)
    const outside = join(root, 'outside.pmtiles')
    await writeFile(outside, 'keep')
    await symlink(outside, join(directory, 'link.pmtiles'))
    await assert.rejects(() => deleteAuthorizedMapArchive(storage, 'link.pmtiles'), MapArchiveError)
    await assert.rejects(() => deleteAuthorizedMapArchive(storage, '../outside.pmtiles'), MapArchiveError)
    for (const name of names) {
      await deleteAuthorizedMapArchive(storage, decodeMapArchiveParam(encodeURIComponent(name)))
      await assert.rejects(() => access(join(directory, name)))
      await assert.rejects(() => deleteAuthorizedMapArchive(storage, name), MapArchiveError)
    }
    assert.equal(await readFile(outside, 'utf8'), 'keep')
    await rm(directory, { recursive: true })
    await symlink(root, directory)
    await assert.rejects(() => deleteAuthorizedMapArchive(storage, 'outside.pmtiles'), MapArchiveError)
    assert.equal(await readFile(outside, 'utf8'), 'keep')
  } finally { await rm(root, { recursive: true, force: true }) }
})
