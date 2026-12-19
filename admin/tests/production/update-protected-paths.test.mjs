import assert from 'node:assert/strict'
import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { resolveDeclaredPath } from '../../app/services/declared_path.ts'

test('declared protected paths resolve absent tails from their nearest canonical ancestor', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'offgrid-protected-path-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const runtime = join(temp, 'isolated-runtime')
  const storage = join(temp, 'storage')
  await mkdir(runtime, { mode: 0o700 })
  await mkdir(storage, { mode: 0o700 })

  const canonicalStorage = await realpath(storage)
  assert.equal(await resolveDeclaredPath(join(storage, 'Books')), resolve(canonicalStorage, 'Books'))
  assert.equal(await resolveDeclaredPath(storage), canonicalStorage)

  const alias = join(temp, 'storage-alias')
  await symlink(runtime, alias)
  assert.equal(await resolveDeclaredPath(join(alias, 'not-created')), resolve(await realpath(runtime), 'not-created'))

  const dangling = join(temp, 'dangling')
  await symlink(join(runtime, 'missing-target'), dangling)
  await assert.rejects(resolveDeclaredPath(dangling), /dangling symlink/)

  const nonDirectory = join(temp, 'file')
  await writeFile(nonDirectory, 'fixture')
  await assert.rejects(resolveDeclaredPath(join(nonDirectory, 'child')))
})
