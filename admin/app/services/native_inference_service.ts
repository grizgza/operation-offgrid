import { paths } from '#config/runtime'
import KVStore from '#models/kv_store'
import logger from '@adonisjs/core/services/logger'
import si from 'systeminformation'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { promisify } from 'node:util'
import { access, mkdir, open, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseLlamaPerformance } from '../utils/llama_performance.js'

const LOOPBACK = '127.0.0.1'
const DEFAULT_MODEL = 'qwen2.5-1.5b-instruct-q4_k_m.gguf'
const DEFAULT_EMBEDDING_MODEL = 'nomic-embed-text-v1.5.Q4_K_M.gguf'
const DEFAULT_CONTEXT = 512
const DEFAULT_THREADS = 1
const DEFAULT_IDLE_SECONDS = 300
const DEFAULT_MEMORY_RESERVE_MB = 512
const execFileAsync = promisify(execFile)

export class NativeInferenceError extends Error {
  constructor(message: string, public status = 503) {
    super(message)
    this.name = 'NativeInferenceError'
  }
}

type NativeConfig = { model: string; embeddingModel: string; context: number; threads: number; idleSeconds: number; memoryReserveMb: number }

/** Supervises one fixed-argument, loopback-only llama-server process. */
export class NativeInferenceService {
  private static shared: NativeInferenceService | null = null
  static instance() { return this.shared ??= new NativeInferenceService() }

  private child: ChildProcess | null = null
  private childExit: Promise<void> | null = null
  private startPromise: Promise<void> | null = null
  private activeModel: string | null = null
  private activeEmbedding = false
  private activeConfigKey: string | null = null
  private idleTimer: NodeJS.Timeout | null = null
  private idleGeneration = 0
  private idleDeadline = 0
  private lastError: string | null = null
  private lifecyclePhase: 'stopped' | 'starting' | 'ready' | 'stopping' | 'error' = 'stopped'
  private processStartedAt: number | null = null
  private lastStartedAt: number | null = null
  private lastReadyAt: number | null = null
  private lastStartupDurationMs: number | null = null
  private lastRequestAt: number | null = null
  private lastRequestQueueWaitMs: number | null = null
  private lastRequestDurationMs: number | null = null
  private lastFirstTokenMs: number | null = null
  private lastPromptEvalTokensPerSecond: number | null = null
  private lastGenerationTokensPerSecond: number | null = null
  private lastPromptTokens: number | null = null
  private lastGeneratedTokens: number | null = null
  private serverLog = ''
  private lastExit: { at: string; code: number | null; signal: NodeJS.Signals | null; unexpected: boolean } | null = null
  private readonly intentionalStops = new Set<number>()
  private shutdownRequested = false
  private readonly leasePath = path.join(paths.temp, 'native-inference.pid')
  private leaseHeld = false
  private serial: Promise<void> = Promise.resolve()

  private constructor() {}

  private async config(): Promise<NativeConfig> {
    const [model, embeddingModel, context, threads, idleSeconds, memoryReserveMb] = await Promise.all([
      KVStore.getValue('ai.nativeModel'), KVStore.getValue('ai.nativeEmbeddingModel'), KVStore.getValue('ai.nativeContext'),
      KVStore.getValue('ai.nativeThreads'), KVStore.getValue('ai.nativeIdleSeconds'),
      KVStore.getValue('ai.nativeMemoryReserveMb'),
    ])
    return {
      model: typeof model === 'string' && model.trim() ? model.trim() : DEFAULT_MODEL,
      embeddingModel: typeof embeddingModel === 'string' && embeddingModel.trim() ? embeddingModel.trim() : DEFAULT_EMBEDDING_MODEL,
      context: this.boundedInteger(context, DEFAULT_CONTEXT, 128, 32768),
      threads: this.boundedInteger(threads, DEFAULT_THREADS, 1, 64),
      idleSeconds: this.boundedInteger(idleSeconds, DEFAULT_IDLE_SECONDS, 0, 86400),
      memoryReserveMb: this.boundedInteger(memoryReserveMb, DEFAULT_MEMORY_RESERVE_MB, 128, 65536),
    }
  }

  private boundedInteger(value: unknown, fallback: number, min: number, max: number): number {
    const parsed = typeof value === 'number' ? value : Number(value)
    return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback
  }

  /** Model names are exact GGUF basenames; paths, symlinks and arbitrary aliases are rejected. */
  async resolveModel(requested?: string, embedding = false): Promise<{ name: string; file: string; size: number }> {
    const config = await this.config()
    const models = await this.listModels()
    const selected = embedding
      ? (!requested || requested === 'nomic-embed-text:v1.5' || requested.toLowerCase().includes('embed') ? config.embeddingModel : requested)
      : (requested || config.model)
    if (path.basename(selected) !== selected || !selected.toLowerCase().endsWith('.gguf')) {
      throw new NativeInferenceError('Native model IDs must be installed GGUF filenames.', 400)
    }
    const model = models.find((item) => item.name === selected)
    if (!model) throw new NativeInferenceError(`Model "${selected}" is not installed in ${paths.models}.`, 404)
    return model
  }

  async listModels() {
    await (await import('node:fs/promises')).mkdir(paths.models, { recursive: true, mode: 0o700 })
    const entries = await readdir(paths.models, { withFileTypes: true })
    const result: Array<{ name: string; file: string; size: number }> = []
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.gguf')) continue
      const file = path.join(paths.models, entry.name)
      const handle = await open(file, 'r').catch(() => null)
      if (!handle) continue
      const header = Buffer.alloc(24)
      try {
        const { bytesRead } = await handle.read(header, 0, header.length, 0)
        const version = header.readUInt32LE(4)
        if (bytesRead < 24 || header.toString('ascii', 0, 4) !== 'GGUF' || ![1, 2, 3].includes(version) ||
          header.readBigUInt64LE(8) < 1n || header.readBigUInt64LE(16) < 1n) continue
      } catch { continue }
      finally { await handle.close() }
      const info = await stat(file)
      result.push({ name: entry.name, file, size: info.size })
    }
    return result.sort((a, b) => a.name.localeCompare(b.name))
  }

  private async executable(): Promise<string> {
    // Keep the approved inference runtime app-managed and stable across source
    // releases; Termux's package binary remains an untouched fallback.
    const candidates = [path.join(paths.root, 'bin', 'llama-server'), path.join(paths.binaries, 'llama-server')]
    if (process.env.PREFIX) candidates.push(path.join(process.env.PREFIX, 'bin', 'llama-server'))
    for (const candidate of (process.env.PATH || '').split(path.delimiter)) {
      if (candidate) candidates.push(path.join(candidate, 'llama-server'))
    }
    for (const candidate of [...new Set(candidates)]) {
      try { await access(candidate, constants.X_OK); return candidate } catch {}
    }
    throw new NativeInferenceError('llama-server is unavailable. Install the native llama.cpp runtime and retry.', 503)
  }

  private async port() {
    return this.boundedInteger(process.env.NOMAD_LLAMA_PORT, 11434, 1024, 65535)
  }

  async baseUrl() { return `http://${LOOPBACK}:${await this.port()}` }

  private async availableMemoryCheck(modelSize: number, config: NativeConfig) {
    // A conservative model-size estimate plus a user-configurable OS reserve. This scales with
    // the chosen GGUF instead of assuming a particular handset's physical RAM.
    const contextEstimate = config.context * 64 * 1024
    const required = Math.ceil(modelSize * 1.25 + contextEstimate + config.memoryReserveMb * 1024 * 1024)
    const available = (await si.mem()).available
    if (available < required) {
      throw new NativeInferenceError(
        `Not enough free memory to load this model and ${config.context}-token context safely. Need about ${Math.ceil(required / 1048576)} MiB including context and the configured reserve. Close other apps or choose a smaller model/context.`, 507
      )
    }
  }

  private async processCommand(pid: number): Promise<string | null> {
    try {
      if (process.platform !== 'darwin' && process.platform !== 'win32') {
        return (await readFile(`/proc/${pid}/cmdline`, 'utf8')).replaceAll('\0', ' ')
      }
      const { stdout } = await execFileAsync('ps', ['-p', String(pid), '-o', 'command='], { timeout: 2000 })
      return stdout.trim()
    } catch { return null }
  }

  private pidAlive(pid: number) {
    if (!Number.isSafeInteger(pid) || pid < 2) return false
    try { process.kill(pid, 0); return true }
    catch (error) { return (error as NodeJS.ErrnoException).code === 'EPERM' }
  }

  private async stopOrphan(pid: number) {
    const command = await this.processCommand(pid)
    if (!command || !/llama-server/i.test(command) || !command.includes('--host 127.0.0.1')) {
      throw new NativeInferenceError('A previous inference runtime lock references a process that cannot be safely identified. Inspect the local runtime and remove its stale lock only after confirming the process.', 409)
    }
    try { process.kill(pid, 'SIGTERM') } catch {}
    const deadline = Date.now() + 5000
    while (Date.now() < deadline && this.pidAlive(pid)) await delay(100)
    if (this.pidAlive(pid)) {
      try { process.kill(pid, 'SIGKILL') } catch {}
      const killDeadline = Date.now() + 1000
      while (Date.now() < killDeadline && this.pidAlive(pid)) await delay(100)
    }
    if (this.pidAlive(pid)) throw new NativeInferenceError('A previous llama-server process would not stop; no second inference process was started.', 409)
  }

  private async acquireLease() {
    await mkdir(paths.temp, { recursive: true, mode: 0o700 })
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const handle = await open(this.leasePath, 'wx', 0o600)
        await handle.writeFile(JSON.stringify({ parentPid: process.pid, childPid: null }))
        await handle.close()
        this.leaseHeld = true
        return
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
        let lease: { parentPid?: number; childPid?: number | null } | null = null
        try { lease = JSON.parse(await readFile(this.leasePath, 'utf8')) } catch {}
        if (lease?.parentPid && lease.parentPid !== process.pid && this.pidAlive(lease.parentPid)) {
          throw new NativeInferenceError('Another Operation OFFGRID process owns the native inference runtime. Stop it before starting a second instance.', 409)
        }
        if (lease?.childPid && this.pidAlive(lease.childPid)) await this.stopOrphan(lease.childPid)
        await rm(this.leasePath, { force: true })
      }
    }
    throw new NativeInferenceError('Could not reserve the native inference process lock.', 409)
  }

  private async persistLease(childPid: number | null) {
    if (this.leaseHeld) await writeFile(this.leasePath, JSON.stringify({ parentPid: process.pid, childPid }), { mode: 0o600 })
  }

  private async releaseLease() {
    if (!this.leaseHeld) return
    try {
      const lease = JSON.parse(await readFile(this.leasePath, 'utf8')) as { parentPid?: number }
      if (lease.parentPid === process.pid) await rm(this.leasePath, { force: true })
    } catch {}
    this.leaseHeld = false
  }

  private async start(modelName?: string, embedding = false) {
    if (this.shutdownRequested) throw new NativeInferenceError('The native inference runtime is shutting down.', 503)
    if (this.startPromise) return this.startPromise
    this.startPromise = (async () => {
      this.lifecyclePhase = 'starting'
      const launchStartedAt = Date.now()
      const [config, model, executable] = await Promise.all([
        this.config(), this.resolveModel(modelName, embedding), this.executable(),
      ])
      const configKey = JSON.stringify({ context: config.context, threads: config.threads, reserve: config.memoryReserveMb })
      if (this.child && this.child.exitCode === null && this.activeModel === model.name && this.activeEmbedding === embedding && this.activeConfigKey === configKey) {
        // A live PID is not proof that llama-server finished loading the model. Wait for both
        // its readiness endpoint and model registry before handing it another request.
        await this.waitUntilHealthy(this.child)
        this.lifecyclePhase = 'ready'
        return
      }
      if (this.child) await this.stopProcess()
      if (this.shutdownRequested) throw new NativeInferenceError('The native inference runtime is shutting down.', 503)
      await this.availableMemoryCheck(model.size, config)
      if (!this.leaseHeld) await this.acquireLease()
      const port = await this.port()
      const args = [
        '--model', model.file, '--host', LOOPBACK, '--port', String(port), '--threads', String(config.threads),
        '--threads-batch', String(config.threads), '--batch-size', '512', '--ubatch-size', '512',
        '--ctx-size', String(config.context), '--parallel', '1', '--alias', model.name,
        '--n-gpu-layers', '0', '--no-webui', '--no-context-shift',
      ]
      if (embedding) args.push('--embedding')
      const child = spawn(executable, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
      this.child = child
      this.processStartedAt = Date.now()
      this.lastStartedAt = this.processStartedAt
      this.activeModel = model.name
      this.activeEmbedding = embedding
      this.activeConfigKey = configKey
      this.lastError = null
      let stderr = ''
      child.stderr?.on('data', (chunk: Buffer) => {
        stderr = (stderr + chunk.toString()).slice(-8192)
        this.serverLog = (this.serverLog + chunk.toString()).slice(-32768)
      })
      this.childExit = new Promise<void>((resolve) => {
        child.once('exit', (code, signal) => {
          const unexpected = this.child === child
          const intentional = child.pid ? this.intentionalStops.delete(child.pid) : false
          this.lastExit = { at: new Date().toISOString(), code, signal, unexpected: unexpected && !intentional }
          if (unexpected) {
            this.child = null
            this.activeModel = null
            this.activeEmbedding = false
            this.activeConfigKey = null
            this.lifecyclePhase = code === 0 || signal === 'SIGTERM' || signal === 'SIGINT' ? 'stopped' : 'error'
            if (code !== 0 && code !== null) this.lastError = `llama-server exited (${code}${signal ? `, ${signal}` : ''}): ${stderr.slice(-1000)}`
            else if (code === null && signal) this.lastError = `llama-server stopped (${signal})`
            if (unexpected && (code !== 0 || signal)) logger.error({ pid: child.pid, code, signal, stderr: stderr.slice(-2000) }, '[NativeInference] llama-server exited unexpectedly')
          }
          if (!this.child) void this.releaseLease()
          logger.info({ pid: child.pid, code, signal, unexpected: unexpected && !intentional, uptimeMs: this.processStartedAt ? Date.now() - this.processStartedAt : null }, '[NativeInference] llama-server exited')
          resolve()
        })
      })
      child.once('error', (error) => {
        this.lastError = error.message
        this.lifecyclePhase = 'error'
        logger.error({ err: error }, '[NativeInference] Failed to start llama-server')
      })
      if (child.pid) await this.persistLease(child.pid)
      try {
        await this.waitUntilHealthy(child)
        this.lifecyclePhase = 'ready'
        this.lastReadyAt = Date.now()
        this.lastStartupDurationMs = Date.now() - launchStartedAt
        logger.info({ pid: child.pid, startupMs: this.lastStartupDurationMs, model: model.name }, '[NativeInference] llama-server ready')
      } catch (error) {
        this.lifecyclePhase = 'error'
        this.lastError = error instanceof Error ? error.message : String(error)
        await this.stopProcess()
        throw error
      }
      logger.info(`[NativeInference] llama-server ready with ${model.name} on ${LOOPBACK}:${port}`)
    })().catch((error) => {
      if (this.lifecyclePhase === 'starting') {
        this.lifecyclePhase = 'error'
        this.lastError = error instanceof Error ? error.message : String(error)
      }
      throw error
    }).finally(() => { this.startPromise = null })
    return this.startPromise
  }

  private async waitUntilHealthy(child: ChildProcess) {
    const deadline = Date.now() + 90000
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw new NativeInferenceError(this.lastError || 'llama-server exited before becoming ready.')
      try {
        const response = await fetch(`${await this.baseUrl()}/health`, { signal: AbortSignal.timeout(1000) })
        if (response.ok) {
          const models = await fetch(`${await this.baseUrl()}/v1/models`, { signal: AbortSignal.timeout(1000) }).then((result) => result.json() as Promise<{ data?: Array<{ id?: string }> }>).catch(() => null)
          if (models?.data?.some((item) => item.id === this.activeModel)) return
        }
      } catch {}
      await delay(250)
    }
    throw new NativeInferenceError('llama-server did not become healthy within 90 seconds.')
  }

  private async stopProcess() {
    this.invalidateIdleUnload()
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = null
    const child = this.child
    if (!child) { this.lifecyclePhase = 'stopped'; await this.releaseLease(); return }
    this.child = null
    this.activeModel = null
    this.activeEmbedding = false
    this.activeConfigKey = null
    this.lifecyclePhase = 'stopping'
    if (child.exitCode !== null) { this.lifecyclePhase = 'stopped'; await this.releaseLease(); return }
    const exited = this.childExit ?? Promise.resolve()
    if (child.pid) this.intentionalStops.add(child.pid)
    child.kill('SIGTERM')
    const graceful = await Promise.race([exited.then(() => true), delay(5000).then(() => false)])
    if (!graceful && child.exitCode === null) {
      child.kill('SIGKILL')
      await Promise.race([exited, delay(1000)])
    }
    this.lifecyclePhase = 'stopped'
    await this.releaseLease()
  }

  private invalidateIdleUnload() {
    this.idleGeneration++
    this.idleDeadline = 0
    if (this.idleTimer) clearTimeout(this.idleTimer)
    this.idleTimer = null
  }

  private recordServerTimings(logs: string) {
    const timings = parseLlamaPerformance(logs)
    this.lastPromptTokens = timings.promptTokens
    this.lastPromptEvalTokensPerSecond = timings.promptTokensPerSecond
    this.lastGeneratedTokens = timings.generatedTokens
    this.lastGenerationTokensPerSecond = timings.generationTokensPerSecond
  }

  private scheduleUnload(idleSeconds: number) {
    this.invalidateIdleUnload()
    if (!idleSeconds) { void this.exclusive(() => this.stopProcess()); return }
    const generation = this.idleGeneration
    this.idleDeadline = Date.now() + idleSeconds * 1000
    this.idleTimer = setTimeout(() => {
      void this.exclusive(async () => {
        // A timeout may already be queued behind another lifecycle operation when a new request
        // resets it. Re-check its generation and deadline while holding the same runtime lock.
        if (generation !== this.idleGeneration || Date.now() < this.idleDeadline) return
        this.idleTimer = null
        this.idleDeadline = 0
        logger.info({ pid: this.child?.pid, idleSeconds }, '[NativeInference] idle timeout reached; unloading model')
        await this.stopProcess()
      })
    }, idleSeconds * 1000)
    this.idleTimer.unref()
  }

  private async exclusive<T>(work: () => Promise<T>): Promise<T> {
    const release = await this.acquire()
    try { return await work() } finally { release() }
  }

  private async acquire() {
    const previous = this.serial
    let release!: () => void
    this.serial = new Promise<void>((resolve) => { release = resolve })
    await previous
    return release
  }

  async withModel<T>(model: string | undefined, embedding: boolean, work: (url: string, model: string) => Promise<T>): Promise<T> {
    const queuedAt = Date.now()
    return this.exclusive(async () => {
      if (this.shutdownRequested) throw new NativeInferenceError('The native inference runtime is shutting down.', 503)
      const queueWaitMs = Date.now() - queuedAt
      this.invalidateIdleUnload()
      const resolved = await this.resolveModel(model, embedding)
      await this.start(resolved.name, embedding)
      const requestStartedAt = Date.now()
      this.lastRequestAt = requestStartedAt
      this.lastRequestQueueWaitMs = queueWaitMs
      this.serverLog = ''
      try { return await work(await this.baseUrl(), resolved.name) }
      finally {
        this.lastRequestDurationMs = Date.now() - requestStartedAt
        this.recordServerTimings(this.serverLog)
        this.scheduleUnload((await this.config()).idleSeconds)
      }
    })
  }

  withModelStream<T>(model: string | undefined, embedding: boolean, work: (url: string, model: string) => Promise<AsyncIterable<T>>): AsyncIterable<T> {
    const service = this
    return (async function* () {
      const queuedAt = Date.now()
      const release = await service.acquire()
      try {
        if (service.shutdownRequested) throw new NativeInferenceError('The native inference runtime is shutting down.', 503)
        const queueWaitMs = Date.now() - queuedAt
        service.invalidateIdleUnload()
        const resolved = await service.resolveModel(model, embedding)
        await service.start(resolved.name, embedding)
        const requestStartedAt = Date.now()
        service.lastRequestAt = requestStartedAt
        service.lastRequestQueueWaitMs = queueWaitMs
        service.lastFirstTokenMs = null
        service.serverLog = ''
        try {
          const stream = await work(await service.baseUrl(), resolved.name)
          for await (const item of stream) {
            if (service.lastFirstTokenMs === null && item && typeof item === 'object' && ('message' in item)) {
              const message = (item as { message?: { content?: string; thinking?: string } }).message
              if (message?.content || message?.thinking) service.lastFirstTokenMs = Date.now() - requestStartedAt
            }
            yield item
          }
        } finally {
          service.lastRequestDurationMs = Date.now() - requestStartedAt
          service.recordServerTimings(service.serverLog)
        }
      } finally {
        service.scheduleUnload((await service.config()).idleSeconds)
        release()
      }
    })()
  }

  async status() {
    const binary = await this.executable().catch((error) => { this.lastError = error.message; return null })
    const healthy = await this.health() === 'healthy'
    return {
      available: Boolean(binary), running: Boolean(this.child && this.child.exitCode === null), healthy,
      host: LOOPBACK, port: await this.port(), model: this.activeModel,
      lifecycle: {
        phase: this.lifecyclePhase,
        pid: this.child?.pid ?? null,
        processStartedAt: this.processStartedAt ? new Date(this.processStartedAt).toISOString() : null,
        processUptimeMs: this.processStartedAt && this.child ? Date.now() - this.processStartedAt : null,
        lastStartedAt: this.lastStartedAt ? new Date(this.lastStartedAt).toISOString() : null,
        lastReadyAt: this.lastReadyAt ? new Date(this.lastReadyAt).toISOString() : null,
        lastStartupDurationMs: this.lastStartupDurationMs,
        idleUnloadInMs: this.idleDeadline ? Math.max(0, this.idleDeadline - Date.now()) : null,
        lastRequestAt: this.lastRequestAt ? new Date(this.lastRequestAt).toISOString() : null,
        lastRequestQueueWaitMs: this.lastRequestQueueWaitMs,
        lastRequestDurationMs: this.lastRequestDurationMs,
        lastFirstTokenMs: this.lastFirstTokenMs,
        lastPromptTokens: this.lastPromptTokens,
        lastPromptEvalTokensPerSecond: this.lastPromptEvalTokensPerSecond,
        lastGeneratedTokens: this.lastGeneratedTokens,
        lastGenerationTokensPerSecond: this.lastGenerationTokensPerSecond,
        lastExit: this.lastExit,
      },
      version: binary ? await this.version().catch(() => null) : null,
      error: this.lastError,
      installedModels: (await this.listModels()).map(({ name, size }) => ({
        name, size, format: 'gguf', loaded: name === this.activeModel,
        task: name === this.activeModel ? (this.activeEmbedding ? 'embedding' : 'chat') : undefined,
      })),
    }
  }

  async health() {
    if (!this.child || this.child.exitCode !== null) return 'stopped'
    try {
      const response = await fetch(`${await this.baseUrl()}/health`, { signal: AbortSignal.timeout(1000) })
      if (!response.ok) return 'unhealthy'
      const models = await fetch(`${await this.baseUrl()}/v1/models`, { signal: AbortSignal.timeout(1000) }).then((result) => result.json() as Promise<{ data?: Array<{ id?: string }> }>).catch(() => null)
      return models?.data?.some((item) => item.id === this.activeModel) ? 'healthy' : 'unhealthy'
    }
    catch { return 'unhealthy' }
  }

  async version() {
    const executable = await this.executable()
    return new Promise<string>((resolve, reject) => {
      const child = spawn(executable, ['--version'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
      let output = ''
      child.stdout?.on('data', (data: Buffer) => { output = (output + data.toString()).slice(0, 512) })
      child.stderr?.on('data', (data: Buffer) => { output = (output + data.toString()).slice(0, 512) })
      child.once('error', reject)
      child.once('exit', (code) => code === 0 ? resolve(output.trim()) : reject(new Error('llama-server --version failed')))
    })
  }

  private async startConfiguredUnlocked() { await this.start((await this.config()).model) }
  async startConfigured() { await this.exclusive(() => this.startConfiguredUnlocked()) }
  async restart() { await this.exclusive(async () => { await this.stopProcess(); await this.startConfiguredUnlocked() }) }
  /** Stop active generation before the HTTP server drains its open response sockets. */
  interruptForShutdown() {
    this.shutdownRequested = true
    this.invalidateIdleUnload()
    this.child?.kill('SIGTERM')
  }
  async shutdown() { await this.exclusive(() => this.stopProcess()) }

  /** Keep model deletion serialized against requests and unload the selected file first. */
  async removeModelForManagement(name: string, remove: () => Promise<void>) {
    await this.exclusive(async () => {
      if (this.activeModel === name) await this.stopProcess()
      await remove()
    })
  }
}
