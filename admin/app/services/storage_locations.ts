import { constants } from 'node:fs'
import { access, lstat, mkdir, readFile, readdir, realpath, stat, statfs, writeFile, rename } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { paths } from '#config/runtime'

export const STORAGE_CATEGORIES = ['roms', 'music', 'videos', 'books', 'photos', 'documents', 'downloads', 'software', 'translation_models', 'notes'] as const
export type StorageCategory = typeof STORAGE_CATEGORIES[number]
const categoryFolders: Record<StorageCategory, string> = {
  roms: 'ROMs', music: 'Music', videos: 'Videos', books: 'Books', photos: 'Photos', documents: 'Documents', downloads: 'Downloads', software: 'Software', translation_models: 'Translation Models', notes: 'Notes',
}
type LocationKind = 'internal' | 'shared' | 'removable'
type StoredLocation = { id: string; label: string; path: string; kind: LocationKind }
type StorageConfig = { assignments: Partial<Record<StorageCategory, string[]>>; knownLocations: StoredLocation[] }
export type StorageLocation = StoredLocation & {
  state: 'available' | 'unavailable' | 'disconnected'
  readOnly: boolean
  totalBytes: number | null
  usedBytes: number | null
  availableBytes: number | null
  filesystem: string | null
  problem?: 'missing' | 'permission-denied' | 'unavailable' | 'invalid-assignment'
}
export type CategoryDirectory = { category: StorageCategory; locationId: string; label: string; path: string; state: 'available' | 'unavailable' | 'disconnected'; readOnly: boolean; availableBytes: number | null; problem?: 'missing' | 'permission-denied' | 'unavailable' | 'invalid-assignment' }
export type StorageSnapshot = { locations: StorageLocation[]; directories: CategoryDirectory[]; romDirectories: CategoryDirectory[]; assignments: Record<StorageCategory, string[]> }

function inside(parent: string, child: string) {
  const rel = relative(parent, child)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}
function storageProblem(error: unknown): NonNullable<StorageLocation['problem']> {
  const code = (error as NodeJS.ErrnoException)?.code
  if (code === 'ENOENT' || code === 'ENOTDIR') return 'missing'
  if (code === 'EACCES' || code === 'EPERM') return 'permission-denied'
  if (code === 'EINVAL') return 'invalid-assignment'
  return 'unavailable'
}

export class StorageLocationsService {
  constructor(
    private readonly internalRoot = paths.sharedFiles,
    private readonly configFile = join(paths.config, 'storage-locations.json'),
    private readonly home = homedir(),
    private readonly storageRoot = join(home, 'storage')
  ) {}

  private async config(): Promise<StorageConfig> {
    try {
      const value = JSON.parse(await readFile(this.configFile, 'utf8')) as Partial<StorageConfig>
      return { assignments: value.assignments ?? {}, knownLocations: Array.isArray(value.knownLocations) ? value.knownLocations : [] }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      return { assignments: {}, knownLocations: [] }
    }
  }

  private async save(config: StorageConfig) {
    await mkdir(dirname(this.configFile), { recursive: true, mode: 0o700 })
    const temp = `${this.configFile}.${randomUUID()}.tmp`
    await writeFile(temp, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600, flag: 'wx' })
    await rename(temp, this.configFile)
  }

  private async roots(): Promise<StoredLocation[]> {
    const found: StoredLocation[] = [{ id: 'internal-shared', label: 'OFFGRID Internal Shared Storage', path: this.internalRoot, kind: 'internal' }]
    const shared = process.env.HOME ? join(process.env.HOME, 'storage', 'shared') : join(this.home, 'storage', 'shared')
    const sharedTarget = await realpath(shared).catch(() => null)
    const internalTarget = await realpath(this.internalRoot).catch(() => resolve(this.internalRoot))
    if (sharedTarget && sharedTarget !== internalTarget) found.push({ id: 'android-shared', label: 'Android Shared Storage', path: shared, kind: 'shared' })
    // Termux's storage setup grants removable media through app-specific aliases
    // such as ~/storage/external-1. Android deliberately denies Termux listing
    // /storage itself, so scanning that global mount namespace silently misses SD cards.
    const entries = await readdir(this.storageRoot, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (!/^external-\d+$/.test(entry.name)) continue
      const volumePath = join(this.storageRoot, entry.name)
      const target = await realpath(volumePath).catch(() => null)
      const volumeId = target?.match(/\/([A-F0-9]{4}-[A-F0-9]{4})(?:\/|$)/i)?.[1]?.toUpperCase()
      if (!volumeId || !target?.endsWith('/Android/data/com.termux/files')) continue
      const metadata = await stat(volumePath).catch(() => null)
      if (!metadata?.isDirectory()) continue
      found.push({ id: `removable-${volumeId}`, label: `Removable microSD (${volumeId}, Termux app-specific storage)`, path: volumePath, kind: 'removable' })
    }
    return found
  }

  private validStoredLocation(location: StoredLocation) {
    if (location.id === 'internal-shared') return location.kind === 'internal' && resolve(location.path) === resolve(this.internalRoot)
    if (location.id === 'android-shared') return location.kind === 'shared' && resolve(location.path) === resolve(join(this.home, 'storage', 'shared'))
    const match = /^removable-([A-F0-9]{4}-[A-F0-9]{4})$/i.exec(location.id)
    const alias = basename(location.path)
    return Boolean(match && location.kind === 'removable' && /^external-\d+$/.test(alias) && resolve(location.path) === resolve(join(this.storageRoot, alias)))
  }

  private async inspect(location: StoredLocation): Promise<StorageLocation> {
    try {
      const root = await realpath(location.path)
      if (location.kind === 'removable') {
        const expectedId = location.id.match(/^removable-([A-F0-9]{4}-[A-F0-9]{4})$/i)?.[1]?.toUpperCase()
        const actualId = root.match(/\/([A-F0-9]{4}-[A-F0-9]{4})(?:\/|$)/i)?.[1]?.toUpperCase()
        if (!expectedId || expectedId !== actualId || !root.endsWith('/Android/data/com.termux/files')) throw new Error('removable volume changed')
      }
      const info = await stat(root)
      if (!info.isDirectory()) throw new Error('not a directory')
      const [space, canRead, canWrite] = await Promise.all([
        statfs(root), access(root, constants.R_OK).then(() => true, () => false), access(root, constants.W_OK).then(() => true, () => false),
      ])
      const totalBytes = Number(space.blocks) * Number(space.bsize)
      const availableBytes = Number(space.bavail) * Number(space.bsize)
      let filesystem: string | null = null
      if (location.kind === 'removable') {
        const name = location.id.replace(/^removable-/, '')
        const mounts = await readFile('/proc/mounts', 'utf8').catch(() => '')
        const matches = mounts.split('\n').map((line) => line.split(' ')).filter((fields) => fields.length > 2 && (fields[1].replace(/\\040/g, ' ') === root || fields[1].includes(name)))
        const match = matches.find((fields) => fields[0].startsWith('/dev/block/vold/public:')) ?? matches.sort((a, b) => b[1].length - a[1].length)[0]
        filesystem = match?.[2] ?? 'Android mounted volume'
      }
      return { ...location, state: canRead ? 'available' : 'unavailable', readOnly: !canWrite, totalBytes, availableBytes, usedBytes: Math.max(0, totalBytes - Number(space.bfree) * Number(space.bsize)), filesystem }
    } catch (error) {
      const problem = storageProblem(error)
      const disconnected =
        location.kind === 'removable' && (problem === 'missing' || problem === 'unavailable')
      return {
        ...location,
        state: disconnected ? 'disconnected' : 'unavailable',
        problem: disconnected ? 'unavailable' : problem,
        readOnly: true,
        totalBytes: null,
        usedBytes: null,
        availableBytes: null,
        filesystem: null,
      }
    }
  }

  private async existingRomDirectories(locations: StorageLocation[]): Promise<CategoryDirectory[]> {
    const found: CategoryDirectory[] = []
    const suffix = '/Android/data/com.termux/files'
    for (const location of locations.filter((item) => item.kind === 'removable' && item.state === 'available')) {
      const volumeId = location.id.slice('removable-'.length)
      const aliasTarget = await realpath(location.path).catch(() => null)
      if (!aliasTarget?.endsWith(suffix)) continue
      const volumeRoot = aliasTarget.slice(0, -suffix.length)
      if (basename(volumeRoot).toUpperCase() !== volumeId) continue
      let entries
      try { entries = await readdir(volumeRoot, { withFileTypes: true }) }
      catch (error) {
        console.warn('Could not inspect the removable volume for an existing ROMS directory:', volumeRoot, (error as NodeJS.ErrnoException).code)
        continue
      }
      for (const entry of entries.filter((item) => item.name.toLowerCase() === 'roms').sort((a, b) => a.name.localeCompare(b.name))) {
        const directory = join(volumeRoot, entry.name)
        try {
          const info = await stat(directory)
          const linkInfo = await lstat(directory)
          const canonical = await realpath(directory)
          if (!entry.isDirectory() || linkInfo.isSymbolicLink() || !info.isDirectory() || dirname(canonical) !== volumeRoot) continue
          const canRead = await access(canonical, constants.R_OK).then(() => true, () => false)
          const canWrite = await access(canonical, constants.W_OK).then(() => true, () => false)
          const suffix = createHash('sha256').update(entry.name).digest('hex').slice(0, 8)
          found.push({
            category: 'roms', locationId: `removable-${volumeId}-existing-roms-${suffix}`,
            label: `${location.label} · existing /${entry.name}`, path: canonical,
            state: canRead ? 'available' : 'unavailable', readOnly: !canWrite, availableBytes: location.availableBytes,
          })
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code
          console.warn('Could not inspect an existing removable ROM directory:', directory, code)
          found.push({ category: 'roms', locationId: `removable-${volumeId}-existing-roms-${createHash('sha256').update(entry.name).digest('hex').slice(0, 8)}`, label: `${location.label} · existing /${entry.name}`, path: directory, state: 'unavailable', readOnly: true, availableBytes: location.availableBytes })
        }
      }
    }
    return found
  }

  async snapshot() {
    const config = await this.config()
    const discovered = await this.roots()
    const known = new Map(config.knownLocations.filter((location) => this.validStoredLocation(location)).map((location) => [location.id, location]))
    for (const location of discovered) known.set(location.id, location)
    const locations = await Promise.all([...known.values()].map((location) => this.inspect(location)))
    const byId = new Map(locations.map((location) => [location.id, location]))
    const directories: CategoryDirectory[] = []
    for (const category of STORAGE_CATEGORIES) {
      const ids = config.assignments[category] ?? ['internal-shared']
      for (const id of ids) {
        const location = byId.get(id) ?? (config.knownLocations.find((item) => item.id === id) ? await this.inspect(config.knownLocations.find((item) => item.id === id)!) : undefined)
        if (!location) continue
        const path = location.kind === 'internal'
          ? join(location.path, categoryFolders[category])
          : join(location.path, 'NOMAD-Shared', categoryFolders[category])
        let state: CategoryDirectory['state'] = location.state
        let problem = location.problem
        if (location.state === 'available') {
          try {
            const [rootPath, target] = await Promise.all([realpath(location.path), realpath(path)])
            if (!inside(rootPath, target)) {
              state = 'unavailable'
              problem = 'invalid-assignment'
            } else {
              state = 'available'
              problem = undefined
            }
          } catch (error) {
            state = 'unavailable'
            problem = storageProblem(error)
          }
        }
        directories.push({ category, locationId: id, label: location.label, path, state, readOnly: location.readOnly, availableBytes: location.availableBytes, problem })
      }
    }
    const romDirectories = await this.existingRomDirectories(locations)
    return { locations, directories, romDirectories, assignments: Object.fromEntries(STORAGE_CATEGORIES.map((category) => [category, config.assignments[category] ?? ['internal-shared']])) }
  }

  async setAssignments(input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Choose one or more storage locations for each content category.')
    const values = input as Record<string, unknown>
    const discovered = await this.roots()
    const current = await this.config()
    const valid = new Map([...discovered, ...current.knownLocations.filter((location) => this.validStoredLocation(location))].map((location) => [location.id, location]))
    const assignments: StorageConfig['assignments'] = {}
    const selected = new Set<string>()
    for (const category of STORAGE_CATEGORIES) {
      const raw = values[category]
      if (!Array.isArray(raw) || raw.length < 1 || raw.length > 8 || raw.some((id) => typeof id !== 'string' || !valid.has(id))) {
        throw new Error(`Select at least one currently detected storage location for ${category}.`)
      }
      const ids = [...new Set(raw as string[])]
      assignments[category] = ids
      for (const id of ids) selected.add(id)
    }
    const knownLocations = [...valid.values()].filter((location) => selected.has(location.id))
    // Only create category-specific directories after confirming their selected volume is mounted and writable.
    for (const category of STORAGE_CATEGORIES) for (const id of assignments[category] ?? []) {
      const location = valid.get(id)!
      const info = await this.inspect(location)
      if (info.state !== 'available') throw new Error(`${info.label} is not currently available. No files were moved.`)
      const root = await realpath(location.path)
      const directory = location.kind === 'internal' ? join(root, categoryFolders[category]) : join(root, 'NOMAD-Shared', categoryFolders[category])
      if (info.readOnly) {
        const existing = await realpath(directory).catch(() => null)
        if (!existing) throw new Error(`${info.label} is read-only and the ${categoryFolders[category]} folder does not exist yet.`)
      } else await mkdir(directory, { recursive: true, mode: 0o700 })
      const canonical = await realpath(directory)
      if (!inside(root, canonical)) throw new Error('Storage directory resolves outside its approved location.')
    }
    await this.save({ assignments, knownLocations })
    return this.snapshot()
  }

  async directories(category: StorageCategory) {
    const snapshot = await this.snapshot()
    return snapshot.directories.filter((item) => item.category === category && item.state === 'available')
  }
}

export const storageLocations = new StorageLocationsService()
