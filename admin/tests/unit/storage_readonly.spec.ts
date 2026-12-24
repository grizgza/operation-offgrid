import { test } from '@japa/runner'
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StorageLocationsService } from '../../app/services/storage_locations.js'

test('read-only storage diagnostics never migrate or create assignment configuration', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-storage-readonly-'))
  try {
    const config = join(root, 'config.json')
    const internal = join(root, 'internal')
    await mkdir(internal)
    const service = new StorageLocationsService(internal, config, join(root, 'home'))
    await service.snapshot({ readOnly: true })
    await assert.rejects(() => readFile(config), /ENOENT/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
