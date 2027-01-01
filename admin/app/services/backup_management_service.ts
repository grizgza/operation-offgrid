import { Worker } from 'node:worker_threads'
import { randomUUID, createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { readFile, mkdir, writeFile, rename, lstat, statfs, realpath, open } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { applicationRoot, paths } from '#config/runtime'
import { storageAliasHome, storageLocations } from '#services/storage_locations'
import { nativeKolibri } from '#services/native_kolibri_service'
import { nativeCopyparty } from '#services/native_copyparty_service'
import { pathToFileURL } from 'node:url'

const sourceScripts = join(applicationRoot, 'scripts')
const builtScripts = join(applicationRoot, 'resources/backup')
const exists = async (path: string) => Boolean(await lstat(path).catch(() => null))
const scripts = async () => await exists(join(sourceScripts, 'backup-workspace-worker.mjs')) ? sourceScripts : builtScripts
const workspace = async () => import(pathToFileURL(join(await scripts(), 'backup-workspace.mjs')).href)
const privateRoot = join(paths.root, 'backup-management')
const importsRoot = join(privateRoot, 'imports')
type Job = { id: string; action: string; archive?: { destinationId: string; name: string }; status: 'running' | 'cancelling' | 'cancelled' | 'complete' | 'failed' | 'interrupted'; startedAt: string; endedAt?: string; progress?: Record<string, unknown>; result?: unknown; message?: string }
const jobs = new Map<string, Job>()
let active: { id: string; worker: Worker } | null = null
let initializing: Promise<void> | undefined
let reserving = false
let uploading = false

async function initialize() {
  if (!initializing) initializing = (async () => {
    const rootReal = await realpath(paths.root)
    for (const dir of [privateRoot, importsRoot]) {
      await mkdir(dir, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error })
      const info = await lstat(dir)
      if (!info.isDirectory() || info.isSymbolicLink() || (info.mode & 0o077) || await realpath(dir) !== join(rootReal, relative(paths.root, dir))) throw new Error('Backup workspace must be a private real directory')
    }
    const journal = join(privateRoot, 'operations.json')
    if (await exists(journal)) {
      const info = await lstat(journal)
      if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o077)) throw new Error('Unsafe backup journal')
      const records = JSON.parse(await readFile(journal, 'utf8')) as Job[]
      if (!Array.isArray(records)) throw new Error('Invalid backup journal')
      for (const item of records.slice(0, 100)) {
        if (item.status === 'running' || item.status === 'cancelling') {
          item.status = 'interrupted'
          item.message = 'Server stopped before completion. Check the destination and use the CLI for recovery.'
        }
        jobs.set(item.id, item)
      }
    }
  })().catch(error => { initializing = undefined; throw error })
  return initializing
}

let journalWrite = Promise.resolve()
function saveJournal() {
  // Persist only sanitized job state. No request inputs or passphrases are included.
  const snapshot = JSON.stringify([...jobs.values()].slice(-100))
  journalWrite = journalWrite.catch(() => {}).then(async () => {
    const temp = join(privateRoot, 'operations-' + randomUUID() + '.tmp')
    await writeFile(temp, snapshot, { mode: 0o600, flag: 'wx' })
    await rename(temp, join(privateRoot, 'operations.json'))
  })
  return journalWrite
}

async function revision() {
  for (const path of [join(applicationRoot, 'release.json'), join(applicationRoot, '../release.json')]) {
    try {
      const value = JSON.parse(await readFile(path, 'utf8')).gitRevision
      if (typeof value === 'string' && /^[a-f0-9]{7,40}$/i.test(value)) return value
    } catch { /* try the next release metadata location */ }
  }
  throw new Error('Verified release metadata is required to create or plan a backup')
}

async function roots() {
  const mod = await workspace()
  const protectedRoots = [paths.root, applicationRoot, process.env.HOME, storageAliasHome()].filter((x): x is string => Boolean(x))
  const configured = await mod.destinations(join(paths.config, 'backup-destinations.json'), protectedRoots)
  return [...configured, { id: 'imports', label: 'Imported archives', path: importsRoot }]
}

async function resolveArchive(destinationId: string, name: string) {
  const root = (await roots()).find((item: { id: string; path: string | null }) => item.id === destinationId)
  if (!root?.path) throw new Error('Archive location is unavailable')
  return (await workspace()).archivePath(root.path, name) as Promise<string>
}

async function createOptions(destinationId: string, passphrase: string) {
  const destination = (await roots()).find((item: { id: string; path: string | null }) => item.id === destinationId && item.id !== 'imports')
  if (!destination?.path) throw new Error('Choose an available authorized backup destination')
  const envFile = process.env.NOMAD_ENV_FILE || join(paths.config, 'runtime.env')
  const stateFiles = [
    { category: 'app-key', path: join(paths.config, 'app-key') },
    { category: 'runtime-env', path: envFile },
    { category: 'storage-registry', path: join(paths.config, 'storage-locations.json') },
  ]
  const auth = join(paths.config, 'administrator')
  const hasAuth = await exists(auth)
  if (hasAuth) stateFiles.push({ category: 'auth-config', path: auth })
  // Explicitly identify the environment file when it lives outside the runtime.
  stateFiles[1] = { ...stateFiles[1], userManagedRoot: true } as typeof stateFiles[number]
  const storage = await storageLocations.snapshot()
  const kolibri = await nativeKolibri.status()
  const copyparty = await nativeCopyparty.status()
  const covered = ['kiwix','maps','cyberchef','ai','emulatorjs','translation','books','notes','file-manager','plex']
  const serviceInventory: Record<string, unknown> = Object.fromEntries(covered.map(id => [id, { installed: true }]))
  // No live SQLite copies or fabricated quiescence attestations. These services remain partial.
  serviceInventory.kolibri = { installed: kolibri.installed, running: kolibri.running, version: kolibri.version }
  serviceInventory.copyparty = { installed: copyparty.installed, running: copyparty.status === 'running', version: copyparty.version }
  serviceInventory.redis = { installed: true, status: 'requires-pause' }
  const externalReferences = storage.directories.map(({ category, path }) => ({ category, path }))
  const sharingConfig = join(paths.config, 'file-sharing.json')
  const serviceSnapshots = []
  if (copyparty.installed && copyparty.version && await exists(sharingConfig)) {
    // The engine rechecks the file fingerprint around capture; it never copies a live service database.
    serviceSnapshots.push({
      id: 'copyparty', installed: true, version: copyparty.version, status: 'complete',
      captureRoot: paths.config, runtimeRoot: paths.root,
      capture: { method: 'offgrid-file-sharing-json', configStable: true, observedAt: new Date().toISOString() },
      components: [{ name: 'file-sharing-config', path: sharingConfig, required: true }],
      externalReferences: [{ category: 'file-sharing', path: copyparty.storagePath, reason: 'Share contents remain external.' }],
    })
  }
  return {
    runtimeRoot: paths.root, databasePath: paths.database, destination: destination.path,
    authorizedRoot: destination.path, applicationRoot, termuxHome: storageAliasHome() ?? process.env.HOME,
    tempRoot: paths.temp, sourceRevision: await revision(), stateFiles, authConfigAbsent: !hasAuth,
    externalReferences, serviceInventory, serviceSnapshots, passphrase,
  }
}

export class BackupManagementService {
  async canAccess(input: { authEnabled: boolean; sessionRevision: unknown; expectedRevision: string; localPeer: boolean }) {
    return (await workspace()).backupAccessAllowed(input) as boolean
  }

  private destinationProtectedRoots() {
    return [paths.root, paths.data, paths.config, applicationRoot, process.env.HOME, storageAliasHome()].filter((x): x is string => Boolean(x))
  }

  async destinationStorageOptions() {
    const snapshot = await storageLocations.snapshot({ readOnly: true })
    const mod = await workspace()
    const protectedRoots = await Promise.all(this.destinationProtectedRoots().map(root => realpath(root).catch(() => root)))
    const locations = (await Promise.all(snapshot.locations.map(async location => {
      const root = await realpath(location.path).catch(() => null)
      return root && location.state === 'available' && !location.readOnly &&
        !protectedRoots.some(protectedRoot => mod.contained(root, protectedRoot)) ? location : null
    }))).filter((location): location is NonNullable<typeof location> => Boolean(location))
    const ids = new Set(locations.map(location => location.id))
    return {
      locations: locations.map(({ id, label, kind, state, readOnly }) => ({ id, label, kind, state, readOnly })),
      volumes: snapshot.volumes.map(({ id, label, locationIds, state }) => ({
        id, label, state, locationIds: locationIds.filter(locationId => ids.has(locationId)),
      })).filter(volume => volume.locationIds.length > 0),
    }
  }

  async configureDestination(input: { locationId: string; relativePath: string; area: 'volume' | 'managed' }) {
    const selected = await storageLocations.resolveBackupDirectory(input)
    const mod = await workspace()
    const id = await mod.registerBackupDestination(
      join(paths.config, 'backup-destinations.json'), selected.path,
      selected.storageLabel + ' / ' + input.relativePath.split('/').at(-1),
      this.destinationProtectedRoots()
    )
    return { ...await this.overview(), configuredDestinationId: id }
  }

  async overview() {
    await initialize()
    const all = await roots()
    const mod = await workspace()
    return {
      destinations: all.map(({ id, label, path }: { id: string; label: string; path: string | null }) => ({ id, label, available: Boolean(path), writable: id !== 'imports' && Boolean(path) })),
      archives: await mod.listArchives(all),
      operations: [...jobs.values()].slice(-30).reverse(),
    }
  }

  async start(input: { action: 'create' | 'verify' | 'plan'; destinationId: string; name?: string; passphrase: string; acknowledgePartial?: boolean }) {
    await initialize()
    if (active || reserving || uploading) throw new Error('Another backup operation is running')
    if (typeof input.passphrase !== 'string' || Buffer.byteLength(input.passphrase) < 12 || Buffer.byteLength(input.passphrase) > 1024) throw new Error('Enter a passphrase of 12 to 1024 bytes')
    reserving = true
    try {
      let options: Record<string, unknown>
      if (input.action === 'create') {
        if (input.acknowledgePartial !== true) throw new Error('Acknowledge the application-state coverage limitations first')
        options = await createOptions(input.destinationId, input.passphrase)
      } else {
        const filePath = await resolveArchive(input.destinationId, input.name ?? '')
        options = { filePath, passphrase: input.passphrase, tempRoot: paths.temp }
        if (input.action === 'plan') {
          options = { ...options, databasePath: paths.database, revision: await revision() }
          const copyparty = await nativeCopyparty.status()
          if (copyparty.version) options.targetServices = { copyparty: { version: copyparty.version } }
          const kolibri = await nativeKolibri.status()
          if (kolibri.version) options.targetServices = { ...(options.targetServices as object), kolibri: { version: kolibri.version } }
        }
      }
      const id = randomUUID()
      const job: Job = { id, action: input.action, status: 'running', startedAt: new Date().toISOString() }
      if (input.action !== 'create') job.archive = { destinationId: input.destinationId, name: input.name! }
      const worker = new Worker(join(await scripts(), 'backup-workspace-worker.mjs'), { workerData: { action: input.action, options }, stdout: true, stderr: true })
      // Do not forward worker output: native errors can contain private paths.
      worker.stdout?.resume(); worker.stderr?.resume()
      jobs.set(id, job)
      active = { id, worker }
      let settled = false
      const finish = (status: Job['status'], message?: string, result?: unknown) => {
        if (settled) return
        settled = true
        job.status = status; job.endedAt = new Date().toISOString()
        if (message) job.message = message
        if (result !== undefined) job.result = result
        if (status === 'complete' && input.action === 'create' && result && typeof result === 'object') {
          const name = (result as { fileName?: string }).fileName
          if (name) job.archive = { destinationId: input.destinationId, name }
        }
        active = null
        void saveJournal().catch(() => {})
      }
      worker.on('message', (message: { type: string; value?: Record<string, unknown>; result?: unknown; message?: string }) => {
        if (message.type === 'progress') job.progress = message.value
        else if (message.type === 'complete') finish('complete', undefined, message.result)
        else if (message.type === 'failed') finish(message.message === 'Operation cancelled.' ? 'cancelled' : 'failed', message.message)
      })
      worker.on('error', () => finish('interrupted', 'Backup worker failed. Check the destination before retrying.'))
      worker.on('exit', () => finish('interrupted', 'Backup worker exited before reporting completion.'))
      await saveJournal()
      return { id }
    } finally { reserving = false }
  }

  async cancel(id: string) {
    if (!active || active.id !== id || jobs.get(id)?.action !== 'create') throw new Error('Operation cannot be cancelled')
    const job = jobs.get(id)!
    job.status = 'cancelling'
    active.worker.postMessage('cancel')
    await saveJournal()
    return { status: 'cancelling' }
  }

  async import(input: NodeJS.ReadableStream) {
    await initialize()
    if (active || reserving || uploading) throw new Error('Another backup operation is running')
    uploading = true
    try {
      const fs = await statfs(privateRoot)
      // Preserve a margin for authenticated extraction and never fill the volume.
      const max = Math.min(8 * 1024 ** 3, Math.max(0, Number(fs.bavail) * Number(fs.bsize) - 1024 ** 3))
      if (max < 128) throw new Error('Insufficient private storage for import')
      return await (await workspace()).importArchive(input, importsRoot, max)
    } finally { uploading = false }
  }

  async openVerifiedArchive(destinationId: string, name: string) {
    await initialize()
    const evidence = [...jobs.values()].reverse().find(job =>
      job.status === 'complete' && ['create', 'verify'].includes(job.action) &&
      job.archive?.destinationId === destinationId && job.archive?.name === name &&
      typeof (job.result as { sha256?: string } | undefined)?.sha256 === 'string')
    if (!evidence) throw new Error('Authenticate this archive before exporting')
    const file = await resolveArchive(destinationId, name)
    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW)
    try {
      const hash = createHash('sha256')
      for await (const chunk of handle.createReadStream({ start: 0, autoClose: false })) hash.update(chunk)
      if (hash.digest('hex') !== (evidence.result as { sha256: string }).sha256) throw new Error('Archive changed; authenticate it again')
      return handle
    } catch (error) { await handle.close(); throw error }
  }
}

export const backupManagement = new BackupManagementService()
