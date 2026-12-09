import { test } from '@japa/runner'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { NativeModelManagerService, NATIVE_MODEL_CATALOG } from '#services/native_model_manager_service'
import { validateGgufHeader } from '../../app/utils/gguf.js'

function validHeader() {
  const key = Buffer.from('general.architecture')
  const value = Buffer.from('llama')
  const buffer = Buffer.alloc(24 + 8 + key.length + 4 + 8 + value.length + 1)
  buffer.write('GGUF', 0, 'ascii')
  buffer.writeUInt32LE(3, 4)
  buffer.writeBigUInt64LE(1n, 8)
  buffer.writeBigUInt64LE(1n, 16)
  let offset = 24
  buffer.writeBigUInt64LE(BigInt(key.length), offset); offset += 8
  key.copy(buffer, offset); offset += key.length
  buffer.writeUInt32LE(8, offset); offset += 4
  buffer.writeBigUInt64LE(BigInt(value.length), offset); offset += 8
  value.copy(buffer, offset)
  return buffer
}

async function until(predicate: () => boolean | Promise<boolean>, assert: (message: string) => never) {
  for (let i = 0; i < 100; i++) {
    if (await predicate()) return
    await delay(10)
  }
  assert('Timed out waiting for the local model management task.')
}

test('GGUF validation checks magic, version, and structural counts', ({ assert }) => {
  assert.equal(validateGgufHeader(validHeader()).version, 3)
  assert.throws(() => validateGgufHeader(Buffer.alloc(24)), /valid GGUF header/)
  const corrupt = validHeader()
  corrupt.writeUInt32LE(99, 4)
  assert.throws(() => validateGgufHeader(corrupt), /unsupported structural values/)
})

test('native downloads resume partial files, report progress, and publish atomically', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-model-resume-'))
  const full = validHeader()
  const testModel = { ...NATIVE_MODEL_CATALOG.find((model) => model.id === 'qwen2.5-3b-q4km')!,
    sizeBytes: full.length, sha256: createHash('sha256').update(full).digest('hex') }
  const calls: Array<string | null> = []
  const fetcher: typeof fetch = async (_input, init) => {
    const range = new Headers(init?.headers).get('range')
    calls.push(range)
    if (!range) return new Response(full.subarray(0, 12), { status: 200, headers: { 'content-length': String(full.length) } })
    assert.equal(range, 'bytes=12-')
    return new Response(full.subarray(12), { status: 206, headers: { 'content-range': `bytes 12-${full.length - 1}/${full.length}`, 'content-length': String(full.length - 12) } })
  }
  const manager = new NativeModelManagerService(root, fetcher, async () => 10_000_000_000, [testModel])
  try {
    const first = await manager.startDownload('qwen2.5-3b-q4km')
    await until(() => manager.publicJobs().find((job) => job.id === first.jobId)?.status === 'failed', (message) => assert.fail(message))
    assert.equal((await stat(join(root, 'qwen2.5-3b-instruct-q4_k_m.gguf.part'))).size, 12)
    const resumedManager = new NativeModelManagerService(root, fetcher, async () => 10_000_000_000, [testModel])
    const second = await resumedManager.startDownload('qwen2.5-3b-q4km')
    await until(() => resumedManager.publicJobs().find((job) => job.id === second.jobId)?.status === 'complete', (message) => assert.fail(message))
    assert.deepEqual(calls, [null, 'bytes=12-'])
    assert.deepEqual(await readFile(join(root, 'qwen2.5-3b-instruct-q4_k_m.gguf')), full)
    assert.equal((await resumedManager.installedModels()).length, 1)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('native download cancellation retains the streamed partial for later resume', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-model-cancel-'))
  const bytes = validHeader()
  let activeSignal: AbortSignal | undefined
  const fetcher: typeof fetch = async (_input, init) => {
    activeSignal = init?.signal as AbortSignal
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.subarray(0, 12))
        activeSignal?.addEventListener('abort', () => controller.error(new Error('cancelled')), { once: true })
      },
    })
    return new Response(stream, { status: 200, headers: { 'content-length': '24' } })
  }
  const manager = new NativeModelManagerService(root, fetcher, async () => 10_000_000_000,
    [{ ...NATIVE_MODEL_CATALOG.find((model) => model.id === 'qwen2.5-0.5b-q4km')!, sizeBytes: bytes.length }])
  try {
    const job = await manager.startDownload('qwen2.5-0.5b-q4km')
    await until(() => (manager.publicJobs().find((item) => item.id === job.jobId)?.downloadedBytes ?? 0) >= 12, (message) => assert.fail(message))
    await until(async () => {
      try { return (await stat(join(root, 'qwen2.5-0.5b-instruct-q4_k_m.gguf.part'))).size >= 12 } catch { return false }
    }, (message) => assert.fail(message))
    await manager.cancelDownload(job.jobId)
    await until(() => manager.publicJobs().find((item) => item.id === job.jobId)?.status === 'cancelled', (message) => assert.fail(message))
    assert.equal((await stat(join(root, 'qwen2.5-0.5b-instruct-q4_k_m.gguf.part'))).size, 12)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('native downloads fail before writing when storage is insufficient', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-model-space-'))
  const manager = new NativeModelManagerService(root, fetch, async () => 1)
  try {
    const job = await manager.startDownload('qwen2.5-0.5b-q4km')
    await until(() => manager.publicJobs().find((item) => item.id === job.jobId)?.status === 'failed', (message) => assert.fail(message))
    assert.match(manager.publicJobs().find((item) => item.id === job.jobId)?.error || '', /Not enough free storage/)
    await assert.rejects(() => stat(join(root, 'qwen2.5-0.5b-instruct-q4_k_m.gguf.part')))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('local imports reject unsafe names, invalid headers, and overwrite attempts', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-model-import-'))
  const input = join(root, 'upload.tmp')
  const offlineFetcher: typeof fetch = async () => { throw new Error('Offline import must not make a network request.') }
  const manager = new NativeModelManagerService(join(root, 'models'), offlineFetcher, async () => 10_000_000)
  try {
    await writeFile(input, Buffer.alloc(64, 0x61))
    await assert.rejects(() => manager.importFile(input, '../model.gguf'), /path components/)
    await assert.rejects(() => manager.importFile(input, 'invalid.gguf'), /valid GGUF header/)
    await writeFile(input, validHeader())
    await manager.importFile(input, 'local-Q4_K_M.gguf')
    await assert.rejects(() => manager.importFile(input, 'local-Q4_K_M.gguf'), /already exists/)
    assert.equal((await manager.installedModels())[0].details.quantization, 'Q4_K_M')
    const afterRestart = new NativeModelManagerService(join(root, 'models'), offlineFetcher, async () => 10_000_000)
    const persisted = (await afterRestart.installedModels())[0]
    assert.equal(persisted.name, 'local-Q4_K_M.gguf')
    assert.match(persisted.digest, /^[a-f0-9]{64}$/)
  } finally { await rm(root, { recursive: true, force: true }) }
})

if (process.env.NOMAD_MODEL_DOWNLOAD_SMOKE === '1') {
  test('pinned Nomic model downloads from its official Hugging Face revision and matches SHA-256', async ({ assert }) => {
    const root = await mkdtemp(join(tmpdir(), 'nomad-model-official-download-'))
    const manager = new NativeModelManagerService(root)
    try {
      const download = await manager.startDownload('nomic-embed-text-v1.5-q4km')
      for (let i = 0; i < 600; i++) {
        const job = manager.publicJobs().find((item) => item.id === download.jobId)
        if (job?.status === 'complete') {
          const model = (await manager.installedModels()).find((item) => item.name === 'nomic-embed-text-v1.5.Q4_K_M.gguf')
          assert.equal(model?.size, 84_106_624)
          assert.equal(model?.digest, 'd4e388894e09cf3816e8b0896d81d265b55e7a9fff9ab03fe8bf4ef5e11295ac')
          return
        }
        if (job?.status === 'failed') assert.fail(job.error || 'Pinned model download failed.')
        await delay(500)
      }
      assert.fail('Pinned model download did not finish within five minutes.')
    } finally { await rm(root, { recursive: true, force: true }) }
  }).timeout(300_000)
}
