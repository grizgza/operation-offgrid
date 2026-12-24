import { test } from '@japa/runner'
import { mkdtemp, mkdir, writeFile, rm, symlink, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { verifyRuntimeIdentity } from '../../app/services/runtime_identity.js'

test('runtime identity accepts an existing paired runtime', async ({ assert }) => {
  const fixture = await mkdtemp(join(tmpdir(), 'offgrid-runtime-identity-'))
  try {
    const root = join(fixture, 'runtime')
    await mkdir(root)
    const environment = join(fixture, 'runtime.env')
    const database = join(root, 'nomad.db')
    await writeFile(environment, 'synthetic')
    await writeFile(database, 'synthetic database')
    await verifyRuntimeIdentity({ root, environment, database })
    assert.isTrue(true)
  } finally { await rm(fixture, { recursive: true, force: true }) }
})

test('runtime identity fails closed for missing, empty and escaped databases', async ({ assert }) => {
  const fixture = await mkdtemp(join(tmpdir(), 'offgrid-runtime-identity-'))
  try {
    const root = join(fixture, 'runtime')
    await mkdir(root)
    const environment = join(fixture, 'runtime.env')
    const database = join(root, 'nomad.db')
    await writeFile(environment, 'synthetic')
    await assert.rejects(() => verifyRuntimeIdentity({ root, environment, database }))
    await assert.rejects(() => stat(database))
    await writeFile(database, '')
    await assert.rejects(() => verifyRuntimeIdentity({ root, environment, database }))
    const outside = join(fixture, 'outside.db')
    await writeFile(outside, 'synthetic database')
    const linked = join(root, 'linked.db')
    await symlink(outside, linked)
    await assert.rejects(() => verifyRuntimeIdentity({ root, environment, database: linked }))
    await assert.rejects(() => verifyRuntimeIdentity({ root, database: outside }))
  } finally { await rm(fixture, { recursive: true, force: true }) }
})
