import { test } from '@japa/runner'
import { stat } from 'node:fs/promises'
import { resolveRuntimePaths, initializeRuntimeDirectories, paths } from '#config/runtime'
import { resolveServiceManager } from '#services/service_manager'
import { DockerService } from '#services/docker_service'
import { loadAppKey } from '#services/local_credentials'

test('Termux paths follow HOME and PREFIX; explicit data and database paths win', ({ assert }) => {
  const native = resolveRuntimePaths({ home: '/example/home', prefix: '/example/usr' })
  assert.equal(native.database, '/example/home/nomad/data/nomad.db')
  assert.equal(native.binaries, '/example/usr/bin')
  assert.equal(native.models, '/example/home/nomad/data/models')
  const custom = resolveRuntimePaths({
    home: '/example/home', storage: '/mnt/nomad-media', database: '/private/existing.db',
  })
  assert.equal(custom.zim, '/mnt/nomad-media/zim')
  assert.equal(custom.database, '/private/existing.db')
})

test('initialization creates writable private state directories', async ({ assert }) => {
  await initializeRuntimeDirectories()
  for (const directory of [paths.data, paths.config, paths.logs, paths.temp, paths.backups, paths.cache, paths.models]) {
    const entry = await stat(directory)
    assert.isTrue(entry.isDirectory())
    assert.equal(entry.mode & 0o077, 0)
  }
})

test('application secrets survive repeated and concurrent initialization', async ({ assert }) => {
  const [first, second] = await Promise.all([loadAppKey(), loadAppKey()])
  assert.equal(first, second)
  assert.equal(first, await loadAppKey())
  await assert.rejects(() => loadAppKey('0'.repeat(64)), /persisted key/)
})

test('native service manager has no Docker runtime requirement', async ({ assert }) => {
  const manager = resolveServiceManager(new DockerService())
  const statuses = await manager.status()
  const supportedNativeServices = ['nomad_ollama', 'nomad_file_sharing', 'nomad_kiwix_server']
  assert.deepEqual(statuses.filter((status) => !supportedNativeServices.includes(status.service_name)), [])
  const fileSharing = statuses.find((status) => status.service_name === 'nomad_file_sharing')
  if (!fileSharing) throw new Error('Native file sharing must appear in service status.')
  assert.ok(['not-installed', 'stopped', 'running', 'failed'].includes(fileSharing.status))
  const runtime = statuses.find((status) => status.service_name === 'nomad_ollama')
  if (runtime) assert.equal(runtime.status, 'stopped')
  assert.equal(await manager.health('nomad_kiwix'), 'unsupported')
  assert.isFalse((await manager.install('nomad_kiwix')).success)
  assert.isFalse((await manager.control('nomad_kiwix', 'restart')).success)
  assert.isNull(await manager.version('nomad_kiwix'))
})
