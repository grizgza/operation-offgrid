import { spawn, type ChildProcess } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { createServer, get } from 'node:http'
import { access, mkdir, open, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { applicationRoot, isDocker, paths } from '#config/runtime'
import { storageLocations } from '#services/storage_locations'
import { startKolibriGateways, stopKolibriGateways } from '#services/kolibri_gateway'
import { CrashRecovery } from '#services/crash_recovery'
import { KOLIBRI_BACKEND_PORT, KOLIBRI_ZIP_BACKEND_PORT, KOLIBRI_PORT, KOLIBRI_ZIP_PORT } from '#services/kolibri_gateway_policy'
import { extractKolibriPackageVersion, formatKolibriVersion, KOLIBRI_PACKAGE_VERSION, KOLIBRI_PIP_VERIFIED_WHEEL_OPTIONS, KOLIBRI_WHEEL_FILENAME, KOLIBRI_WHEEL_SHA256, retainKolibriRollbackEnvironment } from '#services/kolibri_version'

const base = join(paths.root, 'kolibri')
const configFile = join(base, 'service.json')
const assets = join(applicationRoot, 'resources/native/kolibri')
const lockFile = join(assets, 'requirements.lock')
const themeWheel = join(assets, 'offgrid_theme-0.1.0-py3-none-any.whl')
const remoteUrlPatch = join(assets, 'patch_remote_content_urls.py')
const themeHash = 'd49cfd5ee05b7617c484e39a95763f769b5b6edfb1b0f8cf808b2de014df0b71'
type Config = { environment: string | null; rollbackEnvironment?: string | null; enabled: boolean; locationId: string | null; contentInitialized: boolean }
type Phase = 'idle' | 'creating-environment' | 'installing' | 'verifying' | 'cancelling'
const defaults: Config = { environment: null, enabled: false, locationId: null, contentInitialized: false }
const validEnvironment = (value: string | null) => value !== null && /^venv-[a-f0-9-]{36}$/.test(value)
export const supportsNativeKolibri = !isDocker && process.platform === 'android' && process.arch === 'arm64' && Boolean(process.env.PREFIX)

const exists = async (path: string) => access(path).then(() => true, () => false)
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function installedKolibriVersion(environment: string): Promise<string | null> {
  const lib = join(environment, 'lib')
  let pythonDirs: string[]
  try { pythonDirs = (await readdir(lib)).filter((name) => /^python\d+\.\d+$/.test(name)) }
  catch { return null }
  for (const pythonDir of pythonDirs) {
    const sitePackages = join(lib, pythonDir, 'site-packages')
    let distributions: string[]
    try { distributions = await readdir(sitePackages) } catch { continue }
    for (const distribution of distributions.filter((name) => /^kolibri-[^/]+\.dist-info$/.test(name))) {
      try {
        const version = extractKolibriPackageVersion(await readFile(join(sitePackages, distribution, 'METADATA'), 'utf8'))
        if (version) return version
      } catch { /* ignore incomplete distribution metadata */ }
    }
  }
  return null
}

function portAvailable(host: string, port: number) {
  return new Promise<boolean>((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, host, () => probe.close(() => resolve(true)))
  })
}

function healthCheck() {
  return new Promise<boolean>((resolve) => {
    const req = get({ host: '127.0.0.2', port: KOLIBRI_BACKEND_PORT, path: '/kolibri/', timeout: 1500 }, (res) => {
      res.resume(); resolve(Boolean(res.statusCode && res.statusCode >= 200 && res.statusCode < 400))
    })
    req.on('timeout', () => req.destroy())
    req.on('error', () => resolve(false))
  })
}

export class NativeKolibriService {
  private child: ChildProcess | null = null
  private installer: ChildProcess | null = null
  private phase: Phase = 'idle'
  private error: string | null = null
  private stopping = false
  private busy: Promise<unknown> | null = null
  private cancelRequested = false
  private recovery = new CrashRecovery(async (isCurrent) => {
    await this.exclusive(async () => {
      if (!isCurrent() || !(await this.config()).enabled || !isCurrent()) return
      await this.startUnsafe()
    })
  }, () => { this.error = 'Kolibri stopped repeatedly. Check the private service log and start it manually.' })

  get diagnostics() {
    return { pid: this.child?.pid ?? null, error: Boolean(this.error), recovery: this.recovery.status() }
  }

  private async config(): Promise<Config> {
    try {
      const value = JSON.parse(await readFile(configFile, 'utf8')) as Partial<Config>
      if ((value.environment !== null && !validEnvironment(value.environment ?? null)) ||
        (value.rollbackEnvironment != null && !validEnvironment(value.rollbackEnvironment)) ||
        typeof value.enabled !== 'boolean' || typeof value.contentInitialized !== 'boolean' ||
        (value.locationId !== null && (typeof value.locationId !== 'string' || !/^removable-[A-F0-9]{4}-[A-F0-9]{4}$/i.test(value.locationId)))) {
        throw new Error('Invalid Kolibri service configuration')
      }
      return value as Config
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { ...defaults }
      throw error
    }
  }

  private async save(config: Config) {
    await mkdir(base, { recursive: true, mode: 0o700 })
    const temp = configFile + '.' + randomUUID()
    await writeFile(temp, JSON.stringify(config), { mode: 0o600, flag: 'wx' })
    await rename(temp, configFile)
  }

  private assertSupported() {
    if (!supportsNativeKolibri) throw new Error('Kolibri requires native ARM64 Termux.')
  }

  private async content(config: Config) {
    if (!config.locationId) {
      const path = join(base, 'content')
      await mkdir(path, { recursive: true, mode: 0o700 })
      return path
    }
    const snapshot = await storageLocations.snapshot()
    const location = snapshot.locations.find((item) => item.id === config.locationId && item.kind === 'removable')
    if (!location || location.state !== 'available' || location.readOnly) {
      throw new Error('The assigned education SD card is unavailable or read-only. Reconnect it and retry. Content was not redirected.')
    }
    const root = await realpath(location.path)
    const path = join(root, 'OFFGRID-Education')
    await mkdir(path, { recursive: true, mode: 0o700 })
    if (dirname(await realpath(path)) !== root || basename(await realpath(path)) !== 'OFFGRID-Education') {
      throw new Error('The education storage path resolves outside its assigned volume.')
    }
    return path
  }

  private environmentPath(config: Config) {
    if (!validEnvironment(config.environment)) throw new Error('Install Kolibri first.')
    return join(base, config.environment!)
  }

  private async command(executable: string, args: string[], env: NodeJS.ProcessEnv, log: string) {
    const file = await open(log, 'a', 0o600)
    const child = spawn(executable, args, { env, stdio: ['ignore', file.fd, file.fd], detached: true })
    this.installer = child
    await file.close()
    try {
      await new Promise<void>((resolve, reject) => {
        child.once('error', reject)
        child.once('exit', (code) => code === 0 && !this.cancelRequested ? resolve() :
          reject(new Error(this.cancelRequested ? 'Installation cancelled.' : 'Installation failed. Check the private Kolibri installation log.')))
      })
    } finally { if (this.installer === child) this.installer = null }
  }

  private async exclusive<T>(action: () => Promise<T>) {
    if (this.busy) throw new Error('Another Kolibri operation is in progress.')
    const operation = action()
    this.busy = operation
    try { return await operation } finally { this.busy = null }
  }

  async install(confirmed: boolean) {
    this.assertSupported()
    if (!confirmed) throw new Error('Confirm installation first.')
    if (this.child) throw new Error('Stop Kolibri before installing or updating.')
    this.recovery.cancel()
    return this.exclusive(async () => {
      const old = await this.config()
      const wheelPath = join(process.env.HOME!, 'storage/downloads', KOLIBRI_WHEEL_FILENAME)
      let wheelHash: string
      try { wheelHash = createHash('sha256').update(await readFile(wheelPath)).digest('hex') }
      catch { throw new Error(`The verified Kolibri beta wheel is missing from Termux Downloads: ${KOLIBRI_WHEEL_FILENAME}`) }
      if (wheelHash !== KOLIBRI_WHEEL_SHA256) throw new Error('The Kolibri beta wheel checksum does not match the verified release. Installation was not started.')
      const name = 'venv-' + randomUUID()
      const target = join(base, name)
      await mkdir(base, { recursive: true, mode: 0o700 })
      const log = join(base, 'install.log')
      const python = join(process.env.PREFIX!, 'bin', 'python')
      const env = { ...process.env, PIP_CONFIG_FILE: '/dev/null', PYTHONNOUSERSITE: '1' }
      this.cancelRequested = false
      this.error = null
      try {
        this.phase = 'creating-environment'
        const sourceEnvironment = validEnvironment(old.environment) ? join(base, old.environment!) : null
        const sourceVersion = sourceEnvironment ? await installedKolibriVersion(sourceEnvironment) : null
        if (sourceEnvironment && sourceVersion === KOLIBRI_PACKAGE_VERSION) {
          // Reinstalling the same pinned runtime must preserve its already
          // resolved Termux dependencies. Prepare a separate venv copy so the
          // original remains available until the new runtime is verified.
          await this.command(join(sourceEnvironment, 'bin/python'),
            [remoteUrlPatch, target, '--clone-from', sourceEnvironment], env, log)
        } else {
          await this.command(python, ['-m', 'venv', target], env, log)
          if (this.cancelRequested) throw new Error('Installation cancelled.')
          this.phase = 'installing'
          // Beta1 is published as a GitHub release wheel rather than an index candidate.
          // Resolve the pinned artifact from Termux Downloads, verify its hash above,
          // and keep the engine install independent of PyPI and network availability.
          await this.command(join(target, 'bin/python'), ['-m', 'pip', '--isolated', 'install', '--disable-pip-version-check',
            '--no-input', '--progress-bar', 'off', ...KOLIBRI_PIP_VERIFIED_WHEEL_OPTIONS,
            '--find-links', dirname(wheelPath), '-r', lockFile], env, log)
          this.phase = 'verifying'
          await this.command(join(target, 'bin/python'), [remoteUrlPatch, target], env, log)
        }
        this.phase = 'verifying'
        if (createHash('sha256').update(await readFile(themeWheel)).digest('hex') !== themeHash) {
          throw new Error('The bundled OFFGRID theme wheel failed verification.')
        }
        await this.command(join(target, 'bin/python'), ['-m', 'pip', '--isolated', 'install',
          '--disable-pip-version-check', '--no-index', '--no-deps', themeWheel], env, log)
        const version = await import('node:child_process').then(({ execFile }) => new Promise<string>((resolve, reject) =>
          execFile(join(target, 'bin/python'), ['-c', 'import importlib.metadata as m; print(m.version("kolibri"))'],
            { timeout: 15000, env }, (error, stdout) => error ? reject(error) : resolve(stdout.trim()))))
        if (version !== KOLIBRI_PACKAGE_VERSION || this.cancelRequested) throw new Error('Kolibri version verification failed or installation was cancelled.')
        // Keep the prior virtual environment intact so a failed migration can
        // restore the matching runtime and database snapshot as a set.
        await this.save(retainKolibriRollbackEnvironment({ ...old, environment: validEnvironment(old.environment) ? old.environment : null }, name))
      } catch (error) {
        await rm(target, { recursive: true, force: true })
        this.error = error instanceof Error ? error.message : 'Installation failed.'
        throw error
      } finally { this.phase = 'idle'; this.cancelRequested = false }
      return this.status()
    })
  }

  cancel() {
    if (this.phase === 'idle') return
    this.cancelRequested = true
    this.phase = 'cancelling'
    if (this.installer?.pid) {
      try { process.kill(-this.installer.pid, 'SIGTERM') } catch { /* already exited */ }
    }
  }

  async setLocation(locationId: string | null, confirmed: boolean) {
    this.assertSupported()
    if (!confirmed) throw new Error('Confirm the content location first.')
    return this.exclusive(async () => {
      const config = await this.config()
      if (this.child || config.contentInitialized) throw new Error('The content location is locked after first start. Existing content was not moved.')
      if (locationId !== null && !/^removable-[A-F0-9]{4}-[A-F0-9]{4}$/i.test(locationId)) throw new Error('Choose an available removable volume.')
      await this.content({ ...config, locationId })
      await this.save({ ...config, locationId })
      return this.status()
    })
  }

  async start() {
    this.assertSupported()
    this.recovery.cancel()
    return this.exclusive(async () => this.startUnsafe())
  }

  private async startUnsafe() {
    if (this.child) return this.status()
    const config = await this.config()
    const environment = this.environmentPath(config)
    const executable = join(environment, 'bin/kolibri')
    if (!(await exists(executable))) throw new Error('The installed Kolibri environment is missing. Reinstall it; content will be preserved.')
    for (const port of [KOLIBRI_BACKEND_PORT, KOLIBRI_ZIP_BACKEND_PORT]) {
      if (!(await portAvailable('127.0.0.2', port))) throw new Error('A Kolibri backend port is already in use. Stop the conflicting process and retry.')
    }
    const content = await this.content(config)
    const home = join(base, 'data')
    await mkdir(home, { recursive: true, mode: 0o700 })
    const env = { ...process.env, PYTHONNOUSERSITE: '1', KOLIBRI_HOME: home, KOLIBRI_CONTENT_DIR: content,
      KOLIBRI_LISTEN_ADDRESS: '127.0.0.2', KOLIBRI_URL_PATH_PREFIX: '/kolibri/',
      KOLIBRI_ZIP_CONTENT_URL_PATH_PREFIX: '/zip-lab/', KOLIBRI_ZIP_CONTENT_ORIGIN: '',
      KOLIBRI_ZIP_CONTENT_PORT: String(KOLIBRI_ZIP_PORT),
      KOLIBRI_DISABLE_PING: 'true' }
    // Kolibri requires migrations before its first native start.
    const { execFile } = await import('node:child_process')
    await new Promise<void>((resolve, reject) => {
      execFile(executable, ['manage', 'migrate', '--noinput'], { env, timeout: 180000, maxBuffer: 4 * 1024 * 1024 },
        (error) => error ? reject(new Error('Kolibri database migration failed. Check the private service environment.')) : resolve())
    })
    const themeMarker = join(home, '.offgrid-theme-v1')
    if (!(await exists(themeMarker))) {
      for (const args of [['plugin', 'disable', 'kolibri.plugins.default_theme'], ['plugin', 'enable', 'offgrid_theme']]) {
        await new Promise<void>((resolve, reject) => {
          execFile(executable, args, { env, timeout: 60000 }, (error) =>
            error ? reject(new Error('The OFFGRID Kolibri theme could not be enabled.')) : resolve())
        })
      }
      await writeFile(themeMarker, '1', { mode: 0o600 })
    }
    const file = await open(join(base, 'service.log'), 'a', 0o600)
    this.stopping = false
    this.error = null
    const child = spawn(executable, ['start', '--foreground', '--no-input', '--skip-update',
      '--port', String(KOLIBRI_BACKEND_PORT), '--zip-port', String(KOLIBRI_ZIP_BACKEND_PORT)],
    { env, stdio: ['ignore', file.fd, file.fd] })
    this.child = child
    await file.close()
    child.once('error', (error) => {
      if (this.child !== child) return
      this.error = error.message
      this.child = null
      stopKolibriGateways()
      if (!this.stopping) this.recovery.schedule()
    })
    child.once('exit', (code, signal) => {
      if (this.child !== child) return
      this.child = null
      stopKolibriGateways()
      if (!this.stopping) {
        this.error = 'Kolibri exited unexpectedly (' + (signal ?? code) + '). Check the service log.'
        this.recovery.schedule()
      }
    })
    try {
      let healthy = false
      for (let n = 0; n < 90 && this.child === child; n++) {
        if (await healthCheck()) { healthy = true; break }
        await delay(1000)
      }
      if (!healthy || this.child !== child) throw new Error('Kolibri did not become healthy. Check the service log and available ports.')
      await startKolibriGateways()
      await this.save({ ...config, enabled: true, contentInitialized: true })
      this.recovery.healthy()
      return this.status()
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Startup failed.'
      await this.stopChild()
      throw error
    }
  }

  private async stopChild() {
    this.stopping = true
    stopKolibriGateways()
    const child = this.child
    if (!child) return
    const done = new Promise<void>((resolve) => { child.once('exit', () => resolve()); child.once('error', () => resolve()) })
    child.kill('SIGTERM')
    await Promise.race([done, delay(10000)])
    if (child.exitCode === null && child.signalCode === null) { child.kill('SIGKILL'); await done }
    if (this.child === child) this.child = null
  }

  async stop() {
    this.recovery.cancel()
    return this.exclusive(async () => {
      await this.stopChild()
      await this.save({ ...await this.config(), enabled: false })
      this.error = null
      return this.status()
    })
  }

  async restart() {
    this.assertSupported()
    this.recovery.cancel()
    return this.exclusive(async () => { await this.stopChild(); return this.startUnsafe() })
  }

  async remove(confirmed: boolean) {
    this.assertSupported()
    if (!confirmed) throw new Error('Confirm removal of the Kolibri runtime first.')
    this.recovery.cancel()
    return this.exclusive(async () => {
      await this.stopChild()
      const config = await this.config()
      await this.save({ ...config, environment: null, enabled: false })
      if (validEnvironment(config.environment)) await rm(join(base, config.environment!), { recursive: true, force: true })
      return this.status()
    })
  }

  async autoStart() {
    if (!supportsNativeKolibri) return
    try { if ((await this.config()).enabled) await this.start() }
    catch (error) {
      this.error = error instanceof Error ? error.message : 'Kolibri startup failed.'
      this.recovery.schedule()
    }
  }

  async shutdown() {
    this.recovery.cancel()
    this.cancel()
    if (this.busy) await this.busy.catch(() => {})
    await this.stopChild()
  }

  async status() {
    const config = await this.config()
    const environment = validEnvironment(config.environment) ? join(base, config.environment!) : null
    const installed = Boolean(environment && await exists(join(environment, 'bin/kolibri')))
    const packageVersion = installed && environment ? await installedKolibriVersion(environment) : null
    const volumes = (await storageLocations.snapshot()).locations.filter((item) => item.kind === 'removable')
      .map(({ id, label, state, readOnly, availableBytes }) => ({ id, label, state, readOnly, availableBytes }))
    return { supported: supportsNativeKolibri, installed, version: packageVersion ? formatKolibriVersion(packageVersion) : null,
      running: Boolean(this.child), healthy: this.child ? await healthCheck() : false,
      phase: this.phase, error: this.error, locationId: config.locationId, contentInitialized: config.contentInitialized,
      volumes, port: KOLIBRI_PORT, zipPort: KOLIBRI_ZIP_PORT, runtimeMiB: 400,
      logAvailable: await exists(join(base, 'service.log')) }
  }
}

export const nativeKolibri = new NativeKolibriService()
