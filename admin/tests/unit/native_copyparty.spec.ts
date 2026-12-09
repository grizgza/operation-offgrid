import { test } from '@japa/runner'
import { mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { allowsRemoteFileSharing, NativeCopypartyService, COPYPARTY_SHA256 } from '#services/native_copyparty_service'
import { applicationRoot } from '#config/runtime'

async function port() {
  const server = createServer()
  await new Promise<void>((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject))
  const value = (server.address() as { port: number }).port
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  return value
}

test('remote file sharing follows authentication or explicitly confirmed passwordless LAN policy', ({ assert }) => {
  assert.isTrue(allowsRemoteFileSharing({ authEnabled: true, lanEnabled: false, unauthenticatedLanConfirmed: false }))
  assert.isTrue(allowsRemoteFileSharing({ authEnabled: false, lanEnabled: true, unauthenticatedLanConfirmed: true }))
  assert.isFalse(allowsRemoteFileSharing({ authEnabled: false, lanEnabled: true, unauthenticatedLanConfirmed: false }))
  assert.isFalse(allowsRemoteFileSharing({ authEnabled: false, lanEnabled: false, unauthenticatedLanConfirmed: true }))
  assert.isFalse(allowsRemoteFileSharing({ authEnabled: false, lanEnabled: null, unauthenticatedLanConfirmed: false }))
})

test('Copyparty verifies its pinned artifact and manages an isolated local service lifecycle', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-copyparty-service-'))
  const shared = `${root}-shared`
  const outside = `${root}-outside`
  const service = new NativeCopypartyService(
    root,
    shared,
    join(applicationRoot, 'resources', 'native', 'copyparty', 'copyparty-sfx-v1.20.29.py'),
    await port(),
    process.env.PYTHON ?? 'python3'
  )
  try {
    await writeFile(outside, 'private sentinel')
    assert.equal((await service.status()).status, 'not-installed')
    await assert.rejects(() => service.validateStoragePath('/'))
    await assert.rejects(() => service.validateStoragePath(root))
    await service.install()
    let status = await service.status()
    assert.equal(status.status, 'running')
    assert.equal(status.enabled, true)
    assert.equal(status.version, '1.20.29')
    const firstPid = service.managedProcessId
    assert.ok(firstPid)
    await service.start()
    assert.equal(service.managedProcessId, firstPid, 'repeated start reuses the active managed process')
    const duplicate = new NativeCopypartyService(root, shared, join(applicationRoot, 'resources', 'native', 'copyparty', 'copyparty-sfx-v1.20.29.py'), status.port)
    await assert.rejects(() => duplicate.start(), /already in use/)
    await service.assertProxyAllowed('127.0.0.1', 'http://nomad.test', 'nomad.test', 'PUT')
    assert.equal((await readFile(join(service.installationRoot, 'copyparty-sfx.py'))).length > 1_000_000, true)
    for (const name of ['Documents', 'Music', 'Videos', 'Photos', 'ROMs', 'Software', 'Downloads']) {
      assert.equal((await stat(join(shared, name))).isDirectory(), true)
    }

    const rootResponse = await fetch(`http://127.0.0.1:${status.port}/file-manager/`)
    assert.equal(rootResponse.status, 200)
    const payload = Buffer.from('copyparty file transfer regression')
    const uploaded = await fetch(`http://127.0.0.1:${status.port}/file-manager/Downloads/test.txt`, { method: 'PUT', body: payload })
    assert.ok(uploaded.status === 200 || uploaded.status === 201)
    const downloaded = await fetch(`http://127.0.0.1:${status.port}/file-manager/Downloads/test.txt`)
    assert.equal(Buffer.from(await downloaded.arrayBuffer()).toString(), payload.toString())
    const ranged = await fetch(`http://127.0.0.1:${status.port}/file-manager/Downloads/test.txt`, { headers: { Range: 'bytes=0-6' } })
    assert.equal(ranged.status, 206)
    assert.equal(await ranged.text(), 'copypar')

    await symlink(outside, join(shared, 'escape'))
    const escaped = await fetch(`http://127.0.0.1:${status.port}/file-manager/escape`)
    assert.notEqual(escaped.status, 200)

    await service.stop()
    status = await service.status()
    assert.equal(status.status, 'stopped')
    assert.equal(status.enabled, false)
    await service.restart()
    assert.equal((await service.status()).status, 'running')
    assert.equal((await service.status()).enabled, true)
    await service.restart()
    assert.equal((await service.status()).status, 'running')
    assert.equal(await service.version(), '1.20.29')
    await service.update()
    assert.equal((await service.status()).status, 'running')
    assert.equal(await service.installed(), true)
    assert.equal(COPYPARTY_SHA256, '2adc153759cd50f83e0a5ffb4d027122271aa2a52bc0e930a339821fd1cd17d2')
    await service.remove()
    assert.equal((await service.status()).status, 'not-installed')
    assert.equal(await readFile(outside, 'utf8'), 'private sentinel')
    assert.equal(await readFile(join(shared, 'Downloads', 'test.txt'), 'utf8'), payload.toString())
  } finally {
    await service.shutdown()
    await rm(root, { recursive: true, force: true })
    await rm(shared, { recursive: true, force: true })
    await rm(outside, { force: true })
  }
}).timeout(30_000)
