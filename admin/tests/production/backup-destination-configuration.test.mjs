import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm, symlink, stat, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerBackupDestination, destinations } from '../../scripts/backup-workspace.mjs'

test('authorizes a verified independent folder without replacing existing entries', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'offgrid-destination-')))
  try {
    const runtime = join(root, 'runtime'), dest = join(root, 'shared'), config = join(root, 'destinations.json')
    await mkdir(runtime); await mkdir(dest)
    await writeFile(config, JSON.stringify([{ id: 'existing', label: 'Existing', path: join(root, 'offline') }]), { mode: 0o600 })
    const id = await registerBackupDestination(config, dest, 'microSD / Backups', [runtime])
    assert.equal(await registerBackupDestination(config, dest, 'Another label', [runtime]), id)
    const entries = JSON.parse(await readFile(config, 'utf8'))
    assert.equal(entries.length, 2); assert.equal(entries[0].id, 'existing'); assert.equal(entries[1].path, dest)
    assert.equal((await stat(config)).mode & 0o077, 0)
    assert.deepEqual(await readdir(dest), [])
    assert.equal((await destinations(config, [runtime]))[1].path, dest)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('rejects protected paths, symlinks and unsafe configuration without modifying them', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'offgrid-destination-deny-')))
  try {
    const runtime = join(root, 'runtime'), dest = join(root, 'shared'), config = join(root, 'destinations.json')
    await mkdir(runtime); await mkdir(dest); await symlink(dest, join(root, 'alias'))
    await assert.rejects(registerBackupDestination(config, runtime, 'Private', [runtime]))
    await assert.rejects(registerBackupDestination(config, root, 'Parent', [runtime]))
    await assert.rejects(registerBackupDestination(config, join(root, 'alias'), 'Alias', [runtime]))
    await writeFile(config, 'invalid json', { mode: 0o600 })
    await assert.rejects(registerBackupDestination(config, dest, 'Shared', [runtime]))
    assert.equal(await readFile(config, 'utf8'), 'invalid json')
    assert.deepEqual(await readdir(dest), [])
    await rm(config); await symlink(join(runtime, 'other'), config)
    await assert.rejects(registerBackupDestination(config, dest, 'Shared', [runtime]))
  } finally { await rm(root, { recursive: true, force: true }) }
})
