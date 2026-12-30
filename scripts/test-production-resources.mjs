import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, copyFile, symlink, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { requiredResources, verifyProductionResources } from './verify-production-resources.mjs'

test('maintenance resource closure and workspace loading', async () => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-resource-test-'))
  try {
    const build = join(root, 'build')
    await mkdir(build)
    const workspace = join(build, 'resources/backup/backup-workspace.mjs')
    // The production service imports this exact path when source scripts are absent.
    await assert.rejects(import(pathToFileURL(workspace).href), { code: 'ERR_MODULE_NOT_FOUND' })
    await assert.rejects(verifyProductionResources(build), /Missing or unsafe/)
    for (const [group, names] of Object.entries(requiredResources)) {
      await mkdir(join(build, 'resources', group), { recursive: true })
      for (const name of names) await writeFile(join(build, 'resources', group, name), 'fixture')
    }
    await verifyProductionResources(build)
    await rm(workspace)
    await symlink(resolve('admin/scripts/backup-workspace.mjs'), workspace)
    await assert.rejects(verifyProductionResources(build), /Missing or unsafe/)
    await rm(workspace)
    await copyFile(resolve('admin/scripts/backup-workspace.mjs'), workspace)
    await verifyProductionResources(build)
    const mod = await import(pathToFileURL(workspace).href)
    assert.equal(mod.backupAccessAllowed({authEnabled:true, expectedRevision:'test', sessionRevision:'test', localPeer:false}), true)
    assert.equal(mod.backupAccessAllowed({authEnabled:true, expectedRevision:'test', sessionRevision:'wrong', localPeer:true}), false)
    assert.equal(mod.backupAccessAllowed({authEnabled:false, localPeer:false}), false)
  } finally { await rm(root, {recursive:true, force:true}) }
})

test('bundled backup engine and worker load with production dependencies', {
  skip: !process.env.OFFGRID_TEST_NODE_MODULES && 'Set OFFGRID_TEST_NODE_MODULES to a compatible installed dependency tree',
}, async () => {
  const { Worker } = await import('node:worker_threads')
  const { once } = await import('node:events')
  const root = await mkdtemp(join(tmpdir(), 'offgrid-backup-worker-test-'))
  try {
    const dir = join(root, 'resources/backup')
    await mkdir(dir, { recursive: true })
    await symlink(resolve(process.env.OFFGRID_TEST_NODE_MODULES), join(root, 'node_modules'), 'dir')
    for (const name of requiredResources.backup) await copyFile(resolve('admin/scripts', name), join(dir, name))
    const engine = await import(pathToFileURL(join(dir, 'backup-engine.mjs')).href)
    assert.equal(typeof engine.verifyBackup, 'function')
    const worker = new Worker(join(dir, 'backup-workspace-worker.mjs'), {
      workerData: { action: 'verify', options: { filePath: join(root, 'absent.offgrid'), passphrase: 'synthetic-test-only' } },
    })
    const messages = []
    worker.on('message', message => messages.push(message))
    const [code] = await once(worker, 'exit')
    assert.equal(code, 0)
    assert.equal(messages.at(-1)?.type, 'failed')
    assert.ok(!JSON.stringify(messages).includes(root))
  } finally { await rm(root, { recursive: true, force: true }) }
})
