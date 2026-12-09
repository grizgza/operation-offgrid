import { paths } from '#config/runtime'
import { NativeInferenceService, NativeInferenceError } from '#services/native_inference_service'
import { validateGgufHeader } from '../utils/gguf.js'
import si from 'systeminformation'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { access, mkdir, open, readFile, rename, rm, stat, statfs, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

type CatalogModel = {
  id: string
  name: string
  description: string
  task: 'chat' | 'embedding'
  filename: string
  repository: string
  revision: string
  license: string
  licenseUrl: string
  sourceUrl: string
  sizeBytes: number
  sizeLabel: string
  estimatedMemoryBytes: number
  hardware: string
  sha256: string | null
}

type DownloadState = {
  id: string
  modelId: string
  filename: string
  status: 'downloading' | 'complete' | 'cancelled' | 'failed'
  downloadedBytes: number
  totalBytes: number
  percent: number
  error?: string
  controller?: AbortController
}

const QWEN_LICENSE = 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/blob/91cad51170dc346986eccefdc2dd33a9da36ead9/LICENSE'
const NOMAD_LICENSE = 'https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF/blob/0188c9bf409793f810680a5a431e7b899c46104c/LICENSE'

export const NATIVE_MODEL_CATALOG: CatalogModel[] = [
  {
    id: 'qwen2.5-0.5b-q4km', name: 'Qwen2.5 0.5B Instruct · Q4_K_M',
    description: 'Lightweight chat model for lower-memory devices.', task: 'chat',
    filename: 'qwen2.5-0.5b-instruct-q4_k_m.gguf', repository: 'Qwen/Qwen2.5-0.5B-Instruct-GGUF',
    revision: '9217f5db79a29953eb74d5343926648285ec7e67', license: 'Apache-2.0', licenseUrl: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/blob/9217f5db79a29953eb74d5343926648285ec7e67/LICENSE',
    sourceUrl: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    sizeBytes: 491_400_032, sizeLabel: '491,400,032 bytes', estimatedMemoryBytes: 1_600_000_000,
    hardware: 'Lightweight option; allow about 1.5 GiB free RAM at 512 context.',
    sha256: '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db',
  },
  {
    id: 'qwen2.5-1.5b-q4km', name: 'Qwen2.5 1.5B Instruct · Q4_K_M',
    description: 'Recommended default for the tested Moto G Power (2026).', task: 'chat',
    filename: 'qwen2.5-1.5b-instruct-q4_k_m.gguf', repository: 'Qwen/Qwen2.5-1.5B-Instruct-GGUF',
    revision: '91cad51170dc346986eccefdc2dd33a9da36ead9', license: 'Apache-2.0', licenseUrl: QWEN_LICENSE,
    sourceUrl: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf',
    sizeBytes: 1_117_320_736, sizeLabel: '1,117,320,736 bytes', estimatedMemoryBytes: 2_400_000_000,
    hardware: 'Recommended for the tested Moto G Power (2026); benchmarked at 512 context and 2 threads.',
    sha256: '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e',
  },
  {
    id: 'qwen2.5-3b-q4km', name: 'Qwen2.5 3B Instruct · Q4_K_M',
    description: 'Higher memory and slower option for more capable devices.', task: 'chat',
    filename: 'qwen2.5-3b-instruct-q4_k_m.gguf', repository: 'Qwen/Qwen2.5-3B-Instruct-GGUF',
    revision: '7dabda4d13d513e3e842b20f0d435c732f172cbe', license: 'Qwen Research License',
    licenseUrl: 'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/blob/7dabda4d13d513e3e842b20f0d435c732f172cbe/LICENSE',
    sourceUrl: 'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/7dabda4d13d513e3e842b20f0d435c732f172cbe/qwen2.5-3b-instruct-q4_k_m.gguf',
    sizeBytes: 2_104_932_768, sizeLabel: '2,104,932,768 bytes', estimatedMemoryBytes: 3_700_000_000,
    hardware: 'Higher-memory option; the physical benchmark measured about 2.72 GiB peak RSS before app overhead.',
    sha256: '626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d',
  },
  {
    id: 'nomic-embed-text-v1.5-q4km', name: 'Nomic Embed Text v1.5 · Q4_K_M',
    description: '768-dimensional embeddings for the existing Ollama-compatible embedding contract.', task: 'embedding',
    filename: 'nomic-embed-text-v1.5.Q4_K_M.gguf', repository: 'nomic-ai/nomic-embed-text-v1.5-GGUF',
    revision: '0188c9bf409793f810680a5a431e7b899c46104c', license: 'Apache-2.0', licenseUrl: NOMAD_LICENSE,
    sourceUrl: 'https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF/resolve/0188c9bf409793f810680a5a431e7b899c46104c/nomic-embed-text-v1.5.Q4_K_M.gguf',
    sizeBytes: 84_106_624, sizeLabel: '84,106,624 bytes', estimatedMemoryBytes: 600_000_000,
    hardware: 'Small embedding model; the current N.O.M.A.D. vector contract requires 768 dimensions.',
    sha256: 'd4e388894e09cf3816e8b0896d81d265b55e7a9fff9ab03fe8bf4ef5e11295ac',
  },
]

const safeModelFilename = (filename: string) =>
  filename === basename(filename) && /^[\p{L}\p{N}_][\p{L}\p{N}_. -]{0,179}\.gguf$/iu.test(filename)

export class NativeModelManagerService {
  private static shared: NativeModelManagerService | null = null
  static instance() { return this.shared ??= new NativeModelManagerService() }

  private readonly downloads = new Map<string, DownloadState>()
  private readonly mutatingModels = new Set<string>()
  private activeDownload: string | null = null

  constructor(
    private readonly modelsDir = paths.models,
    private readonly fetcher: typeof fetch = fetch,
    private readonly freeStorage?: () => Promise<number>,
    private readonly catalog: CatalogModel[] = NATIVE_MODEL_CATALOG
  ) {}

  private modelForId(id: unknown) {
    if (typeof id !== 'string') throw new NativeInferenceError('Choose a model from the verified catalog.', 400)
    const model = this.catalog.find((entry) => entry.id === id)
    if (!model) throw new NativeInferenceError('This model is not in the pinned download catalog. Import other compatible GGUF files instead.', 400)
    return model
  }

  private modelPath(name: string) {
    if (!safeModelFilename(name)) throw new NativeInferenceError('Model filenames must be safe GGUF basenames without path components.', 400)
    const root = resolve(this.modelsDir)
    const file = resolve(root, name)
    if (!file.startsWith(root + '/') || file === root) throw new NativeInferenceError('Model path is outside the managed model directory.', 400)
    return { root, file }
  }

  private async diskAvailable() {
    if (this.freeStorage) return this.freeStorage()
    const space = await statfs(this.modelsDir)
    return Number(space.bavail) * Number(space.bsize)
  }

  private async ensureSpace(bytes: number) {
    const available = await this.diskAvailable()
    if (available < bytes) throw new NativeInferenceError(`Not enough free storage. This operation needs about ${Math.ceil(bytes / 1048576)} MiB; ${Math.floor(available / 1048576)} MiB is available.`, 507)
  }

  private async fileHash(file: string) {
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(file)) hash.update(chunk)
    return hash.digest('hex')
  }

  private async validateFile(file: string, expectedHash?: string | null) {
    const handle = await open(file, 'r')
    const header = Buffer.alloc(64 * 1024)
    try {
      const { bytesRead } = await handle.read(header, 0, header.length, 0)
      validateGgufHeader(header.subarray(0, bytesRead))
    } finally { await handle.close() }
    const digest = await this.fileHash(file)
    if (expectedHash && digest !== expectedHash) throw new NativeInferenceError('The model checksum does not match the pinned upstream checksum; the partial file was discarded.', 422)
    return digest
  }

  private async writeMetadata(file: string, record: Record<string, unknown>) {
    const metadataFile = `${file}.nomad.json`
    const temporary = `${metadataFile}.${randomUUID()}.tmp`
    const digest = typeof record.sha256 === 'string' ? record.sha256 : await this.fileHash(file)
    await writeFile(temporary, JSON.stringify({ ...record, sha256: digest, verifiedAt: new Date().toISOString() }), { mode: 0o600 })
    await rename(temporary, metadataFile)
  }

  async snapshot() {
    await mkdir(this.modelsDir, { recursive: true, mode: 0o700 })
    const [installed, availableMemoryBytes, availableStorageBytes] = await Promise.all([
      this.installedModels(), si.mem().then((value) => value.available), this.diskAvailable(),
    ])
    const byName = new Map(installed.map((model) => [model.name, model]))
    const catalog = await Promise.all(NATIVE_MODEL_CATALOG.map(async (entry) => {
      let partialBytes = 0
      try { partialBytes = (await stat(join(this.modelsDir, `${entry.filename}.part`))).size } catch {}
      return { ...entry, installed: byName.has(entry.filename), installedModel: byName.get(entry.filename) ?? null,
        partialBytes, download: this.publicJobs().find((job) => job.modelId === entry.id) ?? null }
    }))
    return { catalog, installed, jobs: this.publicJobs(), availableMemoryBytes, availableStorageBytes, modelsPath: this.modelsDir }
  }

  async installedModels() {
    await mkdir(this.modelsDir, { recursive: true, mode: 0o700 })
    const runtime = await NativeInferenceService.instance().status().catch(() => null)
    const { readdir } = await import('node:fs/promises')
    const entries = await readdir(this.modelsDir, { withFileTypes: true })
    const result = []
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.gguf')) continue
      const { file } = this.modelPath(entry.name)
      try {
        const handle = await open(file, 'r')
        const header = Buffer.alloc(64 * 1024)
        try { const { bytesRead } = await handle.read(header, 0, header.length, 0); validateGgufHeader(header.subarray(0, bytesRead)) }
        finally { await handle.close() }
      } catch { continue }
      const info = await stat(file)
      let metadata: any = null
      try { metadata = JSON.parse(await readFile(`${file}.nomad.json`, 'utf8')) } catch {}
      const catalogModel = NATIVE_MODEL_CATALOG.find((model) => model.filename === entry.name)
      const quantization = entry.name.match(/(?:^|[-_.])(Q[2345]_[Kk]_[MSL]|Q[2345]_[0-9]|Q6_K|Q8_0|F16|F32)(?:[._-]|$)/i)?.[1]?.toUpperCase() ?? 'Unknown'
      const parameterSize = entry.name.match(/(\d+(?:\.\d+)?b)/i)?.[1] ?? 'Unknown'
      result.push({ name: entry.name, size: info.size, digest: metadata?.sha256,
        details: { format: 'gguf', size_bytes: info.size, quantization, parameter_size: parameterSize,
          task: catalogModel?.task ?? (entry.name.toLowerCase().includes('embed') ? 'embedding' : 'chat'),
          state: entry.name === runtime?.model ? 'loaded' : 'available', integrity: 'GGUF header valid',
          source: metadata?.repository ?? catalogModel?.repository ?? 'local import',
          revision: metadata?.revision ?? catalogModel?.revision ?? null,
          license: metadata?.license ?? catalogModel?.license ?? 'See model author license' } })
    }
    return result.sort((a, b) => a.name.localeCompare(b.name))
  }

  publicJobs() {
    return [...this.downloads.values()].map(({ controller: _controller, ...job }) => ({ ...job }))
  }

  async startDownload(id: unknown) {
    const model = this.modelForId(id)
    const { file } = this.modelPath(model.filename)
    await mkdir(this.modelsDir, { recursive: true, mode: 0o700 })
    try { await access(file); throw new NativeInferenceError('This model is already installed.', 409) }
    catch (error) { if (error instanceof NativeInferenceError) throw error }
    if (this.activeDownload) throw new NativeInferenceError('Another model download is already using the download slot.', 409)
    if (this.mutatingModels.has(model.filename)) throw new NativeInferenceError('This model file is being changed by another operation.', 409)
    this.mutatingModels.add(model.filename)
    const idValue = randomUUID()
    const job: DownloadState = { id: idValue, modelId: model.id, filename: model.filename,
      status: 'downloading', downloadedBytes: 0, totalBytes: model.sizeBytes, percent: 0, controller: new AbortController() }
    this.downloads.set(idValue, job)
    this.activeDownload = idValue
    void this.performDownload(job, model).catch((error) => {
      job.status = job.controller?.signal.aborted ? 'cancelled' : 'failed'
      job.error = error instanceof Error ? error.message : 'Model download failed.'
    }).finally(() => {
      job.controller = undefined
      this.mutatingModels.delete(model.filename)
      if (this.activeDownload === idValue) this.activeDownload = null
    })
    return { success: true, message: `Downloading ${model.name}.`, jobId: idValue }
  }

  private async performDownload(job: DownloadState, model: CatalogModel) {
    const { file } = this.modelPath(model.filename)
    const partial = `${file}.part`
    let offset = 0
    try { offset = (await stat(partial)).size } catch {}
    // Reject insufficient storage before making a network request or creating a partial file.
    await this.ensureSpace(Math.max(0, model.sizeBytes - offset))
    let response = await this.fetcher(model.sourceUrl, { headers: offset ? { Range: `bytes=${offset}-` } : {}, signal: job.controller!.signal })
    if (response.status !== 200 && response.status !== 206) throw new NativeInferenceError(`Model source returned HTTP ${response.status}.`, 502)
    let writeOffset = offset
    if (response.status === 206) {
      const range = response.headers.get('content-range')?.match(/^bytes (\d+)-(\d+)\/(\d+)$/)
      if (!range || Number(range[1]) !== offset) throw new NativeInferenceError('The model host returned an invalid resume range.', 502)
      job.totalBytes = Number(range[3])
    } else {
      writeOffset = 0
      job.totalBytes = Number(response.headers.get('content-length')) || model.sizeBytes
    }
    if (job.totalBytes > Math.ceil(model.sizeBytes * 1.25 + 128 * 1024 * 1024) || job.totalBytes > 3_000_000_000) {
      await response.body?.cancel().catch(() => {})
      throw new NativeInferenceError('The model source size is larger than the pinned catalog entry allows.', 413)
    }
    job.downloadedBytes = writeOffset
    await this.ensureSpace(Math.max(0, job.totalBytes - writeOffset))
    if (!response.body) throw new NativeInferenceError('The model source returned an empty response body.', 502)
    const progress = new Transform({ transform(chunk: Buffer, _encoding, callback) {
      job.downloadedBytes += chunk.length
      job.percent = job.totalBytes ? Math.min(100, job.downloadedBytes / job.totalBytes * 100) : 0
      callback(null, chunk)
    } })
    await pipeline(Readable.fromWeb(response.body as import('node:stream/web').ReadableStream), progress,
      createWriteStream(partial, { flags: writeOffset ? 'a' : 'w', mode: 0o600 }), { signal: job.controller!.signal })
    const partialInfo = await stat(partial)
    if (job.totalBytes && partialInfo.size !== job.totalBytes) throw new NativeInferenceError('Download ended before the full model arrived. The partial file is kept so the download can resume.', 502)
    try {
      await this.validateFile(partial, model.sha256)
    } catch (error) {
      if (model.sha256) await rm(partial, { force: true })
      throw error
    }
    await rename(partial, file)
    await this.writeMetadata(file, { repository: model.repository, revision: model.revision,
      sourceUrl: model.sourceUrl, license: model.license, sha256: model.sha256 }).catch(() => {})
    job.status = 'complete'; job.percent = 100; job.downloadedBytes = partialInfo.size
  }

  async cancelDownload(id: string) {
    const job = this.downloads.get(id)
    if (!job || job.status !== 'downloading') throw new NativeInferenceError('No active model download has that ID.', 404)
    job.controller?.abort()
    return { success: true, message: 'Download cancelled. The partial file is kept for resume.' }
  }

  async importFile(tempPath: string, clientName: string) {
    if (clientName !== basename(clientName)) throw new NativeInferenceError('Imported model filenames cannot contain path components.', 400)
    const name = clientName
    const { file } = this.modelPath(name)
    await mkdir(this.modelsDir, { recursive: true, mode: 0o700 })
    try { await access(file); throw new NativeInferenceError('A model with this filename already exists. Rename the local file before importing it.', 409) }
    catch (error) { if (error instanceof NativeInferenceError) throw error }
    if (this.mutatingModels.has(name)) throw new NativeInferenceError('This model file is being changed by another operation.', 409)
    this.mutatingModels.add(name)
    try {
      const info = await stat(tempPath)
      if (!info.isFile() || info.size < 24) throw new NativeInferenceError('The uploaded GGUF file is empty or incomplete.', 422)
      await this.ensureSpace(info.size)
      const staged = `${file}.${randomUUID()}.importing`
      await import('node:fs/promises').then(({ copyFile }) => copyFile(tempPath, staged))
      try {
        const digest = await this.validateFile(staged)
        await rename(staged, file)
        await this.writeMetadata(file, { repository: null, revision: null, sourceUrl: null, license: 'See model author license', sha256: digest }).catch(() => {})
        return { success: true, model: (await this.installedModels()).find((item) => item.name === name) }
      } catch (error) {
        await rm(staged, { force: true })
        throw error
      }
    } finally { this.mutatingModels.delete(name) }
  }

  async verifyModel(nameValue: unknown) {
    if (typeof nameValue !== 'string') throw new NativeInferenceError('Choose an installed GGUF filename.', 400)
    const { file } = this.modelPath(nameValue)
    const models = await this.installedModels()
    if (!models.some((model) => model.name === nameValue)) throw new NativeInferenceError('The requested GGUF model is not installed or did not pass format validation.', 404)
    const catalogModel = NATIVE_MODEL_CATALOG.find((model) => model.filename === nameValue)
    const sha256 = await this.validateFile(file, catalogModel?.sha256)
    let metadata: Record<string, unknown> = {}
    try { metadata = JSON.parse(await readFile(`${file}.nomad.json`, 'utf8')) } catch {}
    await this.writeMetadata(file, { ...metadata, sha256 })
    return { success: true, name: nameValue, size: (await stat(file)).size, sha256, format: 'GGUF', message: 'The complete file passed GGUF header validation and SHA-256 verification.' }
  }

  async removeModel(nameValue: unknown, confirmed: unknown) {
    if (confirmed !== true) throw new NativeInferenceError('Confirm model removal first.', 400)
    if (typeof nameValue !== 'string') throw new NativeInferenceError('Choose an installed GGUF filename.', 400)
    const { root, file } = this.modelPath(nameValue)
    if (this.mutatingModels.has(nameValue)) throw new NativeInferenceError('This model file is being changed by another operation.', 409)
    this.mutatingModels.add(nameValue)
    try {
      const info = await stat(file).catch(() => null)
      if (!info?.isFile()) throw new NativeInferenceError('The requested model is not a managed regular file.', 404)
      const actualRoot = await import('node:fs/promises').then(({ realpath }) => realpath(root))
      const actualFile = await import('node:fs/promises').then(({ realpath }) => realpath(file))
      if (!actualFile.startsWith(actualRoot + '/')) throw new NativeInferenceError('Refusing to remove a path outside the managed models directory.', 400)
      await NativeInferenceService.instance().removeModelForManagement(nameValue, async () => {
        await rm(file)
        await rm(`${file}.nomad.json`, { force: true })
      })
      return { success: true, message: `Model ${nameValue} removed.` }
    } finally { this.mutatingModels.delete(nameValue) }
  }
}
