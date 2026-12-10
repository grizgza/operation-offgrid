import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { constants } from 'node:fs'
import { access, copyFile, mkdir, open, readFile, realpath, rename, rm, stat } from 'node:fs/promises'
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import { applicationRoot, isDocker, paths } from '#config/runtime'
import { storageLocations, STORAGE_CATEGORIES } from '#services/storage_locations'

export const COPYPARTY_VERSION = '1.20.29'
export const COPYPARTY_SHA256 = '2adc153759cd50f83e0a5ffb4d027122271aa2a52bc0e930a339821fd1cd17d2'
export const COPYPARTY_PORT = Number(process.env.NOMAD_COPYPARTY_PORT ?? 39241)
export const SHARED_FOLDERS = ['Documents', 'Music', 'Videos', 'Photos', 'ROMs', 'Software', 'Downloads'] as const

const artifact = join(applicationRoot, 'resources', 'native', 'copyparty', `copyparty-sfx-v${COPYPARTY_VERSION}.py`)
const nativePython = process.env.PREFIX ? join(process.env.PREFIX, 'bin', 'python') : (process.env.PYTHON ?? 'python3')

export type FileSharingConfig = { enabled: boolean; storagePath: string }
export type FileSharingStatus = {
  supported: boolean
  installed: boolean
  version: string | null
  status: 'running' | 'stopped' | 'not-installed' | 'unsupported' | 'failed' | 'starting'
  enabled: boolean
  storagePath: string
  port: number
  gatewayUrl: string
  error: string | null
}

export type FileSharingAccessPolicy = {
  authEnabled: boolean
  lanEnabled: boolean | null
  unauthenticatedLanConfirmed: boolean
}

export function allowsRemoteFileSharing(access: FileSharingAccessPolicy) {
  return access.authEnabled || access.lanEnabled === true && access.unauthenticatedLanConfirmed
}

function inside(parent: string, candidate: string) {
  const rel = relative(parent, candidate)
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))
}

async function digestFile(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

async function freePort(port: number): Promise<boolean> {
  return new Promise((resolvePort) => {
    const server = createServer()
    server.once('error', () => resolvePort(false))
    server.listen(port, '127.0.0.1', () => server.close(() => resolvePort(true)))
  })
}

async function requestHealth(port = COPYPARTY_PORT) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/file-manager/`, { signal: AbortSignal.timeout(700) })
    return response.status >= 200 && response.status < 500
  } catch { return false }
}

export class NativeCopypartyService {
  private static singleton = new NativeCopypartyService()
  static instance() { return this.singleton }

  private child: ChildProcess | null = null
  private startTask: Promise<void> | null = null
  private operation: Promise<unknown> = Promise.resolve()
  private lastError: string | null = null
  private readonly supported = !isDocker
  private get installRoot() { return join(this.root, 'services', 'copyparty') }
  private get executable() { return join(this.installRoot, 'copyparty-sfx.py') }
  private get stateRoot() { return join(this.root, 'run', 'copyparty') }
  private get configFile() { return this.root === paths.root ? join(paths.config, 'file-sharing.json') : join(this.root, 'config', 'file-sharing.json') }
  private get configTemp() { return `${this.configFile}.tmp` }
  private get lockFile() { return join(this.stateRoot, 'service.lock') }

  constructor(
    private readonly root = paths.root,
    private readonly sharedRoot = paths.sharedFiles || join(homedir(), 'nomad-shared'),
    private readonly serviceArtifact = artifact,
    private readonly port = COPYPARTY_PORT,
    private readonly python = nativePython,
    private readonly spawnProcess = spawn
  ) {}

  private serial<T>(task: () => Promise<T>): Promise<T> {
    const next = this.operation.then(task, task)
    this.operation = next.catch(() => undefined)
    return next
  }

  private async config(): Promise<FileSharingConfig> {
    try {
      const parsed = JSON.parse(await readFile(this.configFile, 'utf8')) as Partial<FileSharingConfig>
      return {
        enabled: parsed.enabled === true,
        storagePath: typeof parsed.storagePath === 'string' ? parsed.storagePath : this.sharedRoot,
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      return { enabled: false, storagePath: this.sharedRoot }
    }
  }

  get installationRoot() { return this.installRoot }
  get storageRoot() { return this.sharedRoot }
  get managedProcessId() { return this.child?.pid ?? null }

  private async saveConfig(value: FileSharingConfig) {
    await mkdir(dirname(this.configFile), { recursive: true, mode: 0o700 })
    const handle = await open(this.configTemp, 'w', 0o600)
    try { await handle.writeFile(`${JSON.stringify(value, null, 2)}\n`); await handle.sync() } finally { await handle.close() }
    await rename(this.configTemp, this.configFile)
  }

  async validateStoragePath(input: string, create = false): Promise<string> {
    if (!isAbsolute(input) || input.includes('\0')) throw new Error('Choose an absolute shared storage directory.')
    const requested = resolve(input)
    const broadRoots = new Set([
      resolve('/'), resolve('/storage'), resolve('/sdcard'), resolve('/storage/emulated/0'),
      resolve('/data'), resolve(homedir()),
    ])
    if (broadRoots.has(requested)) throw new Error('Choose a dedicated subfolder; broad device storage roots cannot be shared.')
    const privatePaths = this.root === paths.root
      ? [resolve(this.root), resolve(paths.data), resolve(paths.config), resolve(paths.logs)]
      : [resolve(this.root), resolve(this.root, 'data'), resolve(this.root, 'config'), resolve(this.root, 'logs')]
    if (privatePaths.some((privatePath) => inside(privatePath, requested) || inside(requested, privatePath))) {
      throw new Error('The shared directory cannot overlap N.O.M.A.D. runtime, database, credential, or log files.')
    }
    if (create) await mkdir(requested, { recursive: true, mode: 0o700 })
    const canonical = await realpath(requested)
    const info = await stat(canonical)
    if (!info.isDirectory()) throw new Error('The shared storage location is not a directory.')
    if (!(await access(canonical, constants.R_OK | constants.W_OK).then(() => true, () => false))) {
      throw new Error('The shared storage directory must be readable and writable by Termux.')
    }
    for (const privatePath of privatePaths) {
      const privateCanonical = await realpath(privatePath).catch(() => privatePath)
      if (inside(privateCanonical, canonical) || inside(canonical, privateCanonical)) {
        throw new Error('The shared directory cannot overlap N.O.M.A.D. private application files.')
      }
    }
    return canonical
  }

  async configureStorage(input: string) {
    return this.serial(async () => {
      const path = await this.validateStoragePath(input, true)
      const old = await this.config()
      if (this.child && path !== await realpath(old.storagePath).catch(() => old.storagePath)) {
        throw new Error('Stop File Sharing before changing its storage location.')
      }
      await this.createFolders(path)
      await this.saveConfig({ ...old, storagePath: path })
      return path
    })
  }

  private async createFolders(root: string) {
    for (const name of SHARED_FOLDERS) await mkdir(join(root, name), { recursive: true, mode: 0o700 })
  }

  async install() {
    return this.serial(async () => {
      if (!this.supported) throw new Error('Native Copyparty is unavailable while the Docker backend is active.')
      const sourceHash = await digestFile(this.serviceArtifact)
      if (sourceHash !== COPYPARTY_SHA256) throw new Error('The bundled Copyparty artifact failed its SHA-256 verification.')
      const cfg = await this.config()
      const storagePath = await this.validateStoragePath(cfg.storagePath, true)
      await this.createFolders(storagePath)
      await mkdir(this.installRoot, { recursive: true, mode: 0o700 })
      const staged = `${this.executable}.new`
      await copyFile(this.serviceArtifact, staged)
      if (await digestFile(staged) !== COPYPARTY_SHA256) {
        await rm(staged, { force: true })
        throw new Error('The staged Copyparty artifact failed SHA-256 verification.')
      }
      await rename(staged, this.executable)
      await this.saveConfig({ enabled: true, storagePath })
      await this.startUnsafe(storagePath)
      return this.status()
    })
  }

  async update() {
    return this.serial(async () => {
      const prior = await this.config()
      const wasRunning = Boolean(this.child)
      if (wasRunning) await this.stopUnsafe()
      try {
        await this.installArtifact()
        if (wasRunning && prior.enabled) await this.startUnsafe(prior.storagePath)
      } catch (error) {
        if (wasRunning && prior.enabled) await this.startUnsafe(prior.storagePath).catch(() => undefined)
        throw error
      }
      return this.status()
    })
  }

  private async installArtifact() {
    const sourceHash = await digestFile(this.serviceArtifact)
    if (sourceHash !== COPYPARTY_SHA256) throw new Error('The bundled Copyparty artifact failed its SHA-256 verification.')
    await mkdir(this.installRoot, { recursive: true, mode: 0o700 })
    const staged = `${this.executable}.new`
    await copyFile(this.serviceArtifact, staged)
    if (await digestFile(staged) !== COPYPARTY_SHA256) { await rm(staged, { force: true }); throw new Error('Copyparty update verification failed.') }
    await rename(staged, this.executable)
  }

  async start() {
    return this.serial(async () => {
      if (!this.supported) throw new Error('Native Copyparty is unavailable while the Docker backend is active.')
      const cfg = await this.config()
      const path = await this.validateStoragePath(cfg.storagePath, true)
      if (!(await this.installed())) throw new Error('File Sharing is not installed. Install it from Settings → Apps.')
      await this.saveConfig({ enabled: true, storagePath: path })
      await this.startUnsafe(path)
      return this.status()
    })
  }

  async stop() {
    return this.serial(async () => {
      const cfg = await this.config()
      await this.saveConfig({ ...cfg, enabled: false })
      await this.stopUnsafe()
      return this.status()
    })
  }

  async restart() {
    return this.serial(async () => {
      const cfg = await this.config()
      const storagePath = await this.validateStoragePath(cfg.storagePath)
      await this.saveConfig({ ...cfg, enabled: true, storagePath })
      await this.stopUnsafe()
      await this.startUnsafe(storagePath)
      return this.status()
    })
  }

  private async startUnsafe(storagePath: string) {
    if (this.child && await requestHealth(this.port)) return
    if (this.child) await this.stopUnsafe()
    if (!await this.installed()) throw new Error('Copyparty is not installed.')
    if (!Number.isInteger(this.port) || this.port < 1024 || this.port > 65535) throw new Error('NOMAD_COPYPARTY_PORT must be an integer from 1024 to 65535.')
    if (!await freePort(this.port)) throw new Error(`Copyparty port ${this.port} is already in use.`)
    await this.validateStoragePath(storagePath)
    await mkdir(this.stateRoot, { recursive: true, mode: 0o700 })
    let lockHandle
    try { lockHandle = await open(this.lockFile, 'wx', 0o600) } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        const owner = Number((await readFile(this.lockFile, 'utf8').catch(() => '')).trim())
        let ownerAlive = false
        if (owner) { try { process.kill(owner, 0); ownerAlive = true } catch {} }
        if (owner && owner !== process.pid && ownerAlive) {
          throw new Error(`A managed Copyparty process (PID ${owner}) already owns the service lock.`)
        }
        await rm(this.lockFile, { force: true })
        lockHandle = await open(this.lockFile, 'wx', 0o600)
      } else throw error
    }
    await lockHandle.writeFile(String(process.pid)); await lockHandle.close()

    const args = [this.executable, '-i', '127.0.0.1', '-p', String(this.port), '--rp-loc=/file-manager', '--xvol', '-v', `${storagePath}::rwmd`]
    const internalRoot = await realpath(storagePath)
    if (this.root === paths.root) {
      const storage = await storageLocations.snapshot()
      for (const category of STORAGE_CATEGORIES) {
        for (const directory of storage.directories.filter((item) => item.category === category && item.state === 'available')) {
          if (inside(internalRoot, resolve(directory.path))) continue
          const location = storage.locations.find((item) => item.id === directory.locationId && item.state === 'available')
          if (!location) continue
          try {
            const [root, canonical] = await Promise.all([realpath(location.path), realpath(directory.path)])
            if (!inside(root, canonical)) continue
            args.push('-v', `${canonical}:/External/${category}:${directory.readOnly ? 'r' : 'rwmd'}`)
          } catch {
            // An ejected volume is omitted; writes never fall back to internal storage.
          }
        }
      }
    }
    const child = this.spawnProcess(this.python, args, {
      cwd: this.stateRoot,
      env: { ...process.env, PRTY_XD: join(this.stateRoot, 'tmp') },
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    this.child = child
    let stderr = ''
    child.stderr?.on('data', (chunk: Buffer) => { stderr = `${stderr}${chunk.toString()}`.slice(-8000) })
    child.once('error', (error) => { this.lastError = error.message; this.child = null; void rm(this.lockFile, { force: true }) })
    child.once('exit', (code, signal) => {
      if (this.child === child) this.child = null
      if (code && code !== 0 && signal !== 'SIGTERM') this.lastError = `Copyparty exited (${code ?? signal}): ${stderr.slice(-2000)}`
      void this.releaseOwnedLock()
    })
    this.startTask = (async () => {
      for (let i = 0; i < 80; i++) {
        if (child.exitCode !== null) break
        if (await requestHealth(this.port)) { this.lastError = null; return }
        await new Promise((resolveDelay) => setTimeout(resolveDelay, 125))
      }
      this.lastError = stderr.slice(-2000) || 'Copyparty did not answer its local health check. Check the service log and storage permissions.'
      await this.stopUnsafe()
      throw new Error(this.lastError)
    })()
    try { await this.startTask } finally { this.startTask = null }
  }

  private async stopUnsafe() {
    const child = this.child
    if (!child) { await this.releaseOwnedLock(); return }
    if (child.exitCode !== null) { this.child = null; await this.releaseOwnedLock(); return }
    await new Promise<void>((resolveStop) => {
      const timer = setTimeout(() => { child.kill('SIGKILL') }, 3500)
      child.once('exit', () => { clearTimeout(timer); resolveStop() })
      child.kill('SIGTERM')
    })
    if (this.child === child) this.child = null
    await this.releaseOwnedLock()
  }

  private async releaseOwnedLock() {
    const owner = Number((await readFile(this.lockFile, 'utf8').catch(() => '')).trim())
    if (owner === process.pid) await rm(this.lockFile, { force: true })
  }

  async remove() {
    return this.serial(async () => {
      await this.stopUnsafe()
      const config = await this.config()
      await this.saveConfig({ ...config, enabled: false })
      await rm(this.installRoot, { recursive: true, force: true })
      await rm(this.stateRoot, { recursive: true, force: true })
      return this.status()
    })
  }

  async autoStart() {
    if (isDocker) return
    const cfg = await this.config()
    if (!cfg.enabled || !await this.installed()) return
    await this.startUnsafe(await this.validateStoragePath(cfg.storagePath)).catch((error) => {
      this.lastError = error instanceof Error ? error.message : 'Copyparty startup failed.'
      console.error('[Copyparty] startup failed:', this.lastError)
    })
  }

  async shutdown() {
    await this.serial(async () => { await this.stopUnsafe() })
  }

  async installed() {
    try { return await digestFile(this.executable) === COPYPARTY_SHA256 } catch { return false }
  }

  async status(): Promise<FileSharingStatus> {
    const cfg = await this.config().catch(() => ({ enabled: false, storagePath: this.sharedRoot }))
    const installed = await this.installed()
    const running = Boolean(this.child && this.child.exitCode === null && await requestHealth(this.port))
    const state: FileSharingStatus['status'] = !this.supported ? 'unsupported'
      : !installed ? 'not-installed'
      : running ? 'running'
      : this.child ? 'starting'
      : this.lastError ? 'failed' : 'stopped'
    return {
      supported: this.supported, installed, version: installed ? COPYPARTY_VERSION : null,
      status: state, enabled: cfg.enabled, storagePath: cfg.storagePath,
      port: this.port, gatewayUrl: '/file-manager/', error: this.lastError,
    }
  }

  async version() { return await this.installed() ? COPYPARTY_VERSION : null }

  async assertProxyAllowed(remoteAddress: string | undefined, origin: string | undefined, host: string, method: string) {
    if (isDocker) throw new Error('Native Copyparty is unavailable while the Docker backend is active.')
    const cfg = await this.config()
    if (!cfg.enabled || !await this.installed() || !await requestHealth(this.port)) throw new Error('File Sharing is stopped or unavailable.')
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      if (!origin || origin !== `http://${host}` && origin !== `https://${host}`) throw new Error('File operations require a same-origin browser request. Reload the page and retry.')
    }
    const local = !remoteAddress || remoteAddress === '::1' || remoteAddress === '127.0.0.1' || remoteAddress === '::ffff:127.0.0.1'
    if (!local) {
      const { readAccessSettings } = await import('#services/local_credentials')
      const accessSettings = await readAccessSettings()
      if (!allowsRemoteFileSharing(accessSettings)) {
        throw new Error('Remote file sharing requires authentication or explicitly confirmed passwordless LAN access. Review Settings → System → Access.')
      }
    }
  }
}

export const nativeCopyparty = NativeCopypartyService.instance()
