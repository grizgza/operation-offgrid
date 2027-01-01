import { constants } from 'node:fs'
import {
  access,
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  realpath,
  stat,
  statfs,
  writeFile,
  rename,
  unlink,
} from 'node:fs/promises'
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
export type StorageBrowseArea = 'volume' | 'managed'
type StoredLocation = { id: string; label: string; path: string; kind: LocationKind }
type DirectoryReference = {
  id: string
  locationId: string
  category: StorageCategory
  label: string
  scope: 'category' | 'removable-child'
  relativePath: string
}
type AuthorizedRootReference = DirectoryReference & { fileManagerId: string }
type StorageConfig = {
  assignments: Partial<Record<StorageCategory, string[]>>
  knownLocations: StoredLocation[]
  explicitDirectories?: DirectoryReference[]
  authorizedRoots?: AuthorizedRootReference[]
  legacyRomMigrationComplete?: boolean
  fileManagerAuthorizationMigrationComplete?: boolean
}
export type StorageLocation = StoredLocation & {
  physicalVolumeId?: string
  state: 'available' | 'unavailable' | 'disconnected'
  readOnly: boolean
  totalBytes: number | null
  usedBytes: number | null
  availableBytes: number | null
  filesystem: string | null
  problem?: 'missing' | 'permission-denied' | 'unavailable' | 'invalid-assignment'
  status?: StorageAccessStatus
}
export type StorageAccessStatus =
  | 'writable'
  | 'read-only'
  | 'missing'
  | 'unavailable'
  | 'disconnected'
  | 'permission-required'
export type CategoryDirectory = {
  category: StorageCategory
  locationId: string
  volumeId?: string
  physicalVolumeId?: string
  label: string
  path: string
  state: 'available' | 'unavailable' | 'disconnected'
  readOnly: boolean
  status?: StorageAccessStatus
  availableBytes: number | null
  problem?: 'missing' | 'permission-denied' | 'unavailable' | 'invalid-assignment'
  source?: 'category-assignment' | 'explicit-directory'
  relativePath?: string
  assigned?: boolean
  externalVolumeChild?: boolean
}
export type PhysicalStorageVolume = { id: string; label: string; kind: LocationKind; locationIds: string[]; state: StorageLocation['state']; readOnly: boolean; totalBytes: number | null; usedBytes: number | null; availableBytes: number | null; filesystem: string | null }
export type AuthorizedStorageRoot = CategoryDirectory & { id: string; fileManagerId: string; locationId: string }
export type StorageSnapshot = { volumes: PhysicalStorageVolume[]; locations: StorageLocation[]; directories: CategoryDirectory[]; romDirectories: CategoryDirectory[]; authorizedRoots: AuthorizedStorageRoot[]; assignments: Record<StorageCategory, string[]> }

const fileManagerCategories = new Set<StorageCategory>(['books', 'documents', 'downloads', 'music', 'photos', 'roms', 'software', 'videos'])

function inside(parent: string, child: string) {
  const rel = relative(parent, child)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

// OFFGRID runs with a private HOME. Termux creates storage aliases in the
// Termux home, independently of that runtime setting.
export function storageAliasHome(settings: {
  platform: string
  prefix?: string
  termuxVersion?: string
  home: string
} = {
  platform: process.platform, prefix: process.env.PREFIX,
  termuxVersion: process.env.TERMUX_VERSION, home: homedir(),
}): string | null {
  const termuxPrefix = '/data/data/com.termux/files/usr'
  if (settings.platform === 'android' || settings.termuxVersion || settings.prefix === termuxPrefix) {
    return settings.prefix === termuxPrefix ? join(dirname(termuxPrefix), 'home') : null
  }
  return settings.home
}

// Logical aliases can share a physical volume. Identify removable boundaries
// from verified Termux aliases, then associate canonical paths with those
// boundaries. Never infer a volume from a directory's display name.
export function physicalVolumeForPath(
  canonical: string,
  removableRoots: Array<{ id: string; path: string }>
) {
  return removableRoots
    .filter((root) => inside(root.path, canonical))
    .sort((a, b) => b.path.length - a.path.length)[0]?.id ?? 'android-internal-volume'
}
const blockedSharedSegments = new Set(['android', 'data', 'files', 'config', 'database', 'databases', 'runtime', 'services', 'usr', 'tmp', 'home', '.ssh', '.env', 'credentials', 'private-keys'])
export function isProtectedStorageEntry(name: string) {
  const lower = name.toLowerCase()
  return lower.startsWith('.') || ['credentials', 'private-keys', 'secrets', 'id_rsa', 'id_ed25519', 'id_ecdsa'].includes(lower) ||
    /\.(pem|key|p12|pfx)$/i.test(lower) || /^credentials(?:\.|$)/i.test(lower)
}
function safeSharedSegments(value: string, location: StoredLocation) {
  const parts = value.split('/')
  if (!value || value.length > 512 || parts.length > 32 || parts.some((part) => !part || part.length > 255 || isProtectedStorageEntry(part) || part.includes('\\') || part.includes('\0'))) return false
  if (location.kind === 'removable' && parts[0] !== 'NOMAD-Shared') return false
  if (location.kind !== 'removable' && parts.some((part) => blockedSharedSegments.has(part.toLowerCase()))) return false
  return true
}

// The Termux external alias identifies the card. Browsing its volume root
// still depends on Android granting the process access to each directory.
export function safeCardSegments(value: string) {
  const parts = value.split('/')
  return Boolean(value) && value.length <= 512 && parts.length <= 32 &&
    parts.every((part) => part && part.length <= 255 && !isProtectedStorageEntry(part) &&
      !part.includes('\\') && !part.includes('\0') && !blockedSharedSegments.has(part.toLowerCase()))
}

export function cardRoot(alias: string, locationId: string) {
  const suffix = '/Android/data/com.termux/files'
  if (!alias.endsWith(suffix)) return null
  const root = alias.slice(0, -suffix.length)
  return basename(root).toUpperCase() === locationId.slice('removable-'.length) ? root : null
}
function storageProblem(error: unknown): NonNullable<StorageLocation['problem']> {
  const code = (error as NodeJS.ErrnoException)?.code
  if (code === 'ENOENT' || code === 'ENOTDIR') return 'missing'
  if (code === 'EACCES' || code === 'EPERM') return 'permission-denied'
  if (code === 'EINVAL') return 'invalid-assignment'
  return 'unavailable'
}

async function directoryAccess(path: string): Promise<StorageAccessStatus> {
  try {
    await access(path, constants.R_OK | constants.X_OK)
  } catch (error) {
    return storageProblem(error) === 'permission-denied'
      ? 'permission-required'
      : storageProblem(error) === 'missing'
        ? 'missing'
        : 'unavailable'
  }
  try {
    await access(path, constants.W_OK)
    return 'writable'
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'EROFS') return 'read-only'
    if (code === 'EACCES' || code === 'EPERM') {
      const metadata = await stat(path).catch(() => null)
      const mode = metadata?.mode
      return mode !== undefined && (mode & 0o222) === 0 ? 'read-only' : 'permission-required'
    }
    return 'unavailable'
  }
}

async function ensureManagedDirectory(root: string, parent: string, name: string) {
  const candidate = join(parent, name)
  if (!inside(root, candidate)) throw new Error('Storage folder is outside its approved location.')
  try {
    await mkdir(candidate, { mode: 0o700 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  const entry = await lstat(candidate)
  const canonical = await realpath(candidate)
  if (
    !entry.isDirectory() ||
    entry.isSymbolicLink() ||
    canonical !== candidate ||
    !inside(root, canonical)
  ) {
    throw new Error('A storage folder is a link or resolves outside its approved location.')
  }
  return canonical
}

export class StorageLocationsService {
  constructor(
    private readonly internalRoot = paths.sharedFiles,
    private readonly configFile = join(paths.config, 'storage-locations.json'),
    home: string | null = storageAliasHome(),
    private readonly storageRoot: string | null = home ? join(home, 'storage') : null
  ) {}

  private async config(): Promise<StorageConfig> {
    try {
      const value = JSON.parse(await readFile(this.configFile, 'utf8')) as Partial<StorageConfig>
      return {
        assignments: value.assignments ?? {},
        knownLocations: Array.isArray(value.knownLocations) ? value.knownLocations : [],
        explicitDirectories: Array.isArray(value.explicitDirectories) ? value.explicitDirectories.filter((item) => item && typeof item.id === 'string' && typeof item.locationId === 'string' && STORAGE_CATEGORIES.includes(item.category) && ['category', 'removable-child'].includes(item.scope) && typeof item.relativePath === 'string' && item.relativePath.length <= 512 && item.relativePath.split('/').every((part) => part && part !== '.' && part !== '..' && !part.startsWith('.nomad-'))) : [],
        authorizedRoots: Array.isArray(value.authorizedRoots) ? value.authorizedRoots.filter((item) => item && typeof item.fileManagerId === 'string' && typeof item.locationId === 'string' && STORAGE_CATEGORIES.includes(item.category) && typeof item.relativePath === 'string') : [],
        legacyRomMigrationComplete: value.legacyRomMigrationComplete === true,
        fileManagerAuthorizationMigrationComplete: value.fileManagerAuthorizationMigrationComplete === true,
      }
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
    const found: StoredLocation[] = [
      {
        id: 'internal-shared',
        label: 'OFFGRID private storage',
        path: this.internalRoot,
        kind: 'internal',
      },
    ]
    const shared = this.storageRoot ? join(this.storageRoot, 'shared') : null
    const sharedTarget = shared ? await realpath(shared).catch(() => null) : null
    const internalTarget = await realpath(this.internalRoot).catch(() => resolve(this.internalRoot))
    if (shared && sharedTarget && sharedTarget !== internalTarget)
      found.push({
        id: 'android-shared',
        label: 'Android internal shared storage',
        path: shared,
        kind: 'shared',
      })
    // Termux's storage setup grants removable media through app-specific aliases
    // such as ~/storage/external-1. Android deliberately denies Termux listing
    // /storage itself, so scanning that global mount namespace silently misses SD cards.
    if (!this.storageRoot) return found
    const entries = await readdir(this.storageRoot, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (!/^external-\d+$/.test(entry.name)) continue
      const volumePath = join(this.storageRoot, entry.name)
      const target = await realpath(volumePath).catch(() => null)
      const volumeId = target?.match(/\/([A-F0-9]{4}-[A-F0-9]{4})(?:\/|$)/i)?.[1]?.toUpperCase()
      if (!volumeId || !target?.endsWith('/Android/data/com.termux/files')) continue
      const metadata = await stat(volumePath).catch(() => null)
      if (!metadata?.isDirectory()) continue
      found.push({
        id: `removable-${volumeId}`,
        label: `Removable microSD (${volumeId}, Termux app-specific storage)`,
        path: volumePath,
        kind: 'removable',
      })
    }
    return found
  }

  private validStoredLocation(location: StoredLocation) {
    if (location.id === 'internal-shared') return location.kind === 'internal' && resolve(location.path) === resolve(this.internalRoot)
    if (location.id === 'android-shared') return Boolean(this.storageRoot && location.kind === 'shared' && resolve(location.path) === resolve(join(this.storageRoot, 'shared')))
    const match = /^removable-([A-F0-9]{4}-[A-F0-9]{4})$/i.exec(location.id)
    const alias = basename(location.path)
    return Boolean(this.storageRoot && match && location.kind === 'removable' && /^external-\d+$/.test(alias) && resolve(location.path) === resolve(join(this.storageRoot, alias)))
  }

  private async inspect(location: StoredLocation): Promise<StorageLocation> {
    try {
      const root = await realpath(location.path)
      if (location.kind === 'removable') {
        const expectedId = location.id
          .match(/^removable-([A-F0-9]{4}-[A-F0-9]{4})$/i)?.[1]
          ?.toUpperCase()
        const actualId = root.match(/\/([A-F0-9]{4}-[A-F0-9]{4})(?:\/|$)/i)?.[1]?.toUpperCase()
        if (
          !expectedId ||
          expectedId !== actualId ||
          !root.endsWith('/Android/data/com.termux/files')
        )
          throw new Error('removable volume changed')
      }
      const info = await stat(root)
      if (!info.isDirectory()) throw new Error('not a directory')
      const [space, status] = await Promise.all([statfs(root), directoryAccess(root)])
      const totalBytes = Number(space.blocks) * Number(space.bsize)
      const availableBytes = Number(space.bavail) * Number(space.bsize)
      let filesystem: string | null = null
      if (location.kind === 'removable') {
        const name = location.id.replace(/^removable-/, '')
        const mounts = await readFile('/proc/mounts', 'utf8').catch(() => '')
        const matches = mounts
          .split('\n')
          .map((line) => line.split(' '))
          .filter(
            (fields) =>
              fields.length > 2 &&
              (fields[1].replace(/\\040/g, ' ') === root || fields[1].includes(name))
          )
        const match =
          matches.find((fields) => fields[0].startsWith('/dev/block/vold/public:')) ??
          matches.sort((a, b) => b[1].length - a[1].length)[0]
        filesystem = match?.[2] ?? 'Android mounted volume'
      }
      return {
        ...location,
        state: status === 'writable' || status === 'read-only' ? 'available' : 'unavailable',
        status,
        readOnly: status === 'read-only',
        problem: status === 'permission-required' ? 'permission-denied' : undefined,
        totalBytes,
        availableBytes,
        usedBytes: Math.max(0, totalBytes - Number(space.bfree) * Number(space.bsize)),
        filesystem,
      }
    } catch (error) {
      const problem = storageProblem(error)
      const disconnected =
        location.kind === 'removable' && (problem === 'missing' || problem === 'unavailable')
      return {
        ...location,
        state: disconnected ? 'disconnected' : 'unavailable',
        status: disconnected
          ? 'disconnected'
          : problem === 'permission-denied'
            ? 'permission-required'
            : problem === 'missing'
              ? 'missing'
              : 'unavailable',
        problem: disconnected ? 'unavailable' : problem,
        readOnly: false,
        totalBytes: null,
        usedBytes: null,
        availableBytes: null,
        filesystem: null,
      }
    }
  }

  private async discoverLegacyRomDirectories(locations: StorageLocation[]): Promise<DirectoryReference[]> {
    const found: DirectoryReference[] = []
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
          const suffix = createHash('sha256').update(entry.name).digest('hex').slice(0, 8)
          found.push({ id: `removable-${volumeId}-existing-roms-${suffix}`, locationId: location.id, category: 'roms', label: `${location.label} · /${entry.name}`, scope: 'removable-child', relativePath: entry.name })
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code
          console.warn('Could not inspect an existing removable ROM directory:', directory, code)
          found.push({ id: `removable-${volumeId}-existing-roms-${createHash('sha256').update(entry.name).digest('hex').slice(0, 8)}`, locationId: location.id, category: 'roms', label: `${location.label} · /${entry.name}`, scope: 'removable-child', relativePath: entry.name })
        }
      }
    }
    return found
  }

  private async resolveReference(
    reference: DirectoryReference,
    locations: StorageLocation[]
  ): Promise<CategoryDirectory> {
    const location = locations.find((item) => item.id === reference.locationId)
    const fallback = location?.availableBytes ?? null
    const unavailable = (
      state: CategoryDirectory['state'],
      problem?: CategoryDirectory['problem']
    ): CategoryDirectory => ({
      category: reference.category,
      locationId: reference.id,
      volumeId: reference.locationId,
      physicalVolumeId: location?.physicalVolumeId,
      label: reference.label,
      externalVolumeChild: reference.scope === 'removable-child',
      path: location ? join(location.path, reference.relativePath) : reference.relativePath,
      state,
      readOnly: false,
      status:
        state === 'disconnected'
          ? 'disconnected'
          : problem === 'missing'
            ? 'missing'
            : problem === 'permission-denied'
              ? 'permission-required'
              : 'unavailable',
      availableBytes: fallback,
      problem,
      source: reference.scope === 'category' ? 'category-assignment' : 'explicit-directory',
      relativePath: reference.relativePath,
    })
    if (!location) return unavailable('disconnected', 'unavailable')
    if (location.state !== 'available') return unavailable(location.state, location.problem)
    let base = await realpath(location.path).catch(() => location.path)
    if (reference.scope === 'removable-child') {
      if (location.kind !== 'removable' || !safeCardSegments(reference.relativePath))
        return unavailable('unavailable', 'invalid-assignment')
      const root = cardRoot(base, location.id)
      if (!root) return unavailable('disconnected', 'unavailable')
      base = root
    } else if (
      reference.scope !== 'category' ||
      !reference.relativePath ||
      reference.relativePath.split(/[\\/]/).some((part) => !part || part === '.' || part === '..')
    ) {
      return unavailable('unavailable', 'invalid-assignment')
    }
    const candidate = join(base, ...reference.relativePath.split('/'))
    try {
      const link = await lstat(candidate)
      const canonical = await realpath(candidate)
      if (!link.isDirectory() || link.isSymbolicLink() || !inside(base, canonical))
        return unavailable('unavailable', 'invalid-assignment')
      if (reference.scope === 'removable-child' && canonical !== candidate)
        return unavailable('unavailable', 'invalid-assignment')
      const status = await directoryAccess(canonical)
      return {
        category: reference.category,
        locationId: reference.id,
        volumeId: location.id,
        physicalVolumeId: location.physicalVolumeId,
        label: reference.label,
        path: canonical,
        state: status === 'writable' || status === 'read-only' ? 'available' : 'unavailable',
        status,
        readOnly: status === 'read-only' || location.readOnly,
        availableBytes: fallback,
        problem: status === 'permission-required' ? 'permission-denied' : undefined,
        source: reference.scope === 'category' ? 'category-assignment' : 'explicit-directory',
        relativePath: reference.relativePath,
        externalVolumeChild: reference.scope === 'removable-child',
      }
    } catch (error) {
      return unavailable('unavailable', storageProblem(error))
    }
  }

  private async migrate(config: StorageConfig, locations: StorageLocation[]): Promise<StorageConfig> {
    let changed = false
    const next: StorageConfig = { ...config, assignments: { ...config.assignments }, explicitDirectories: [...(config.explicitDirectories ?? [])], authorizedRoots: [...(config.authorizedRoots ?? [])] }
    if (!next.legacyRomMigrationComplete) {
      const candidates = await this.discoverLegacyRomDirectories(locations)
      if (candidates.length) {
        const ids = new Set(next.explicitDirectories!.map((item) => item.id))
        const added = candidates.filter((item) => !ids.has(item.id))
        next.explicitDirectories!.push(...added)
        next.assignments!.roms = [...new Set([...(next.assignments!.roms ?? ['internal-shared']), ...added.map((item) => item.id)])]
        changed = true
      }
      // Once a legacy root was registered, removing its assignment later will
      // not cause discovery to add it again. If no card is mounted yet, retry
      // the one-time import when it becomes available.
      if (next.explicitDirectories!.length > 0) next.legacyRomMigrationComplete = true
    }
    if (!next.fileManagerAuthorizationMigrationComplete) {
      // Freeze the pre-migration File Manager scope. New service assignments do
      // not become network-accessible without a separate authorization action.
      for (const category of fileManagerCategories) {
        for (const id of next.assignments[category] ?? ['internal-shared']) {
          const location = locations.find((item) => item.id === id)
          if (!location) continue
          const relativePath = location.kind === 'internal' ? categoryFolders[category] : `NOMAD-Shared/${categoryFolders[category]}`
          const reference: DirectoryReference = { id, locationId: id, category, label: `${categoryFolders[category]} · ${location.label}`, scope: 'category', relativePath }
          const fileManagerId = `${category}:${id}`
          if (!next.authorizedRoots!.some((root) => root.fileManagerId === fileManagerId)) next.authorizedRoots!.push({ ...reference, fileManagerId })
        }
      }
      for (const reference of next.explicitDirectories!) {
        if (reference.category !== 'roms') continue
        const fileManagerId = `roms:${reference.id}`
        if (!next.authorizedRoots!.some((root) => root.fileManagerId === fileManagerId)) next.authorizedRoots!.push({ ...reference, fileManagerId })
      }
      next.fileManagerAuthorizationMigrationComplete = true
      changed = true
    }
    if (changed) await this.save(next)
    return next
  }

  private physicalVolumes(locations: StorageLocation[]): PhysicalStorageVolume[] {
    const groups = new Map<string, StorageLocation[]>()
    for (const location of locations) {
      const id = location.physicalVolumeId ?? (location.kind === 'removable' ? location.id : 'android-internal-volume')
      groups.set(id, [...(groups.get(id) ?? []), location])
    }
    return [...groups].map(([id, members]) => {
      const removable = id.startsWith('removable-')
      const available = members.find((item) => item.id === id && item.state === 'available') ??
        members.find((item) => item.state === 'available') ?? members[0]
      return { id, label: removable ? `microSD Card (${id.replace('removable-', '')})` : 'Internal Storage', kind: removable ? 'removable' : available.kind, locationIds: members.map((item) => item.id), state: available.state, readOnly: available.readOnly, totalBytes: available.totalBytes, usedBytes: available.usedBytes, availableBytes: available.availableBytes, filesystem: available.filesystem }
    })
  }

  async snapshot(options: { readOnly?: boolean } = {}) {
    let config = await this.config()
    const discovered = await this.roots()
    const known = new Map(config.knownLocations.filter((location) => this.validStoredLocation(location)).map((location) => [location.id, location]))
    for (const location of discovered) known.set(location.id, location)
    const locations = await Promise.all([...known.values()].map((location) => this.inspect(location)))
    const removableRoots: Array<{ id: string; path: string }> = []
    for (const location of locations.filter((item) => item.kind === 'removable' && item.state === 'available')) {
      const target = await realpath(location.path).catch(() => null)
      const suffix = '/Android/data/com.termux/files'
      if (target?.endsWith(suffix)) removableRoots.push({ id: location.id, path: target.slice(0, -suffix.length) })
    }
    for (const location of locations) {
      const canonical = await realpath(location.path).catch(() => null)
      location.physicalVolumeId = location.kind === 'removable' && location.state !== 'available'
        ? location.id
        : canonical
        ? physicalVolumeForPath(canonical, removableRoots)
        : location.kind === 'removable' ? location.id : 'android-internal-volume'
    }
    if (!options.readOnly) config = await this.migrate(config, locations)
    const byId = new Map(locations.map((location) => [location.id, location]))
    const directories: CategoryDirectory[] = []
    for (const category of STORAGE_CATEGORIES) {
      const ids = config.assignments[category] ?? ['internal-shared']
      for (const id of ids) {
        const explicit = config.explicitDirectories?.find((item) => item.id === id && item.category === category)
        if (explicit) {
          // Explicit service selections must remain distinct from the managed
          // category folders. In particular, they must not expand Copyparty's
          // existing shares when a service folder is selected.
          directories.push({ ...await this.resolveReference(explicit, locations), source: 'explicit-directory' })
          continue
        }
        const location = byId.get(id)
        if (!location) continue
        const relativePath = location.kind === 'internal' ? categoryFolders[category] : `NOMAD-Shared/${categoryFolders[category]}`
        const reference: DirectoryReference = { id, locationId: id, category, label: location.label, scope: 'category', relativePath }
        directories.push(await this.resolveReference(reference, locations))
      }
    }
    const authorizedRoots: AuthorizedStorageRoot[] = []
    for (const root of config.authorizedRoots ?? []) {
      const resolved = await this.resolveReference(root, locations)
      authorizedRoots.push({ ...resolved, id: root.fileManagerId, fileManagerId: root.fileManagerId })
    }
    const assignedRomIds = new Set(config.assignments.roms ?? ['internal-shared'])
    const allExplicitRoms = await Promise.all((config.explicitDirectories ?? []).filter((item) => item.category === 'roms').map((item) => this.resolveReference(item, locations).then((directory) => ({ ...directory, assigned: assignedRomIds.has(item.id) }))))
    const romDirectories = allExplicitRoms
    return { volumes: this.physicalVolumes(locations), locations, directories, romDirectories, authorizedRoots, assignments: Object.fromEntries(STORAGE_CATEGORIES.map((category) => [category, config.assignments[category] ?? ['internal-shared']])) as Record<StorageCategory, string[]> }
  }

  async setAssignments(input: unknown, confirmedCreation = false) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new Error('Choose one or more storage locations for each content category.')
    const values = input as Record<string, unknown>
    const discovered = await this.roots()
    let current = await this.config()
    const knownBeforeUpdate = new Map(
      [
        ...current.knownLocations.filter((location) => this.validStoredLocation(location)),
        ...discovered,
      ].map((location) => [location.id, location])
    )
    current = await this.migrate(
      current,
      await Promise.all([...knownBeforeUpdate.values()].map((location) => this.inspect(location)))
    )
    const valid = new Map(
      [
        ...discovered,
        ...current.knownLocations.filter((location) => this.validStoredLocation(location)),
      ].map((location) => [location.id, location])
    )
    const explicit = current.explicitDirectories ?? []
    const assignments: StorageConfig['assignments'] = {}
    for (const category of STORAGE_CATEGORIES) {
      const raw = values[category]
      if (
        !Array.isArray(raw) ||
        raw.length < 1 ||
        raw.length > 16 ||
        raw.some(
          (id) =>
            typeof id !== 'string' ||
            (!valid.has(id) &&
              !explicit.some((directory) => directory.id === id && directory.category === category))
        )
      ) {
        throw new Error(`Select at least one currently detected storage location for ${category}.`)
      }
      const ids = [...new Set(raw as string[])]
      assignments[category] = ids
    }
    const knownLocations = [
      ...new Map(
        [...current.knownLocations, ...valid.values()].map((location) => [location.id, location])
      ).values(),
    ]
    // Only create category-specific directories after confirming their selected volume is mounted and writable.
    const canonicalAssignments = new Map<StorageCategory, Set<string>>()
    for (const category of STORAGE_CATEGORIES)
      for (const id of assignments[category] ?? []) {
        const explicitDirectory = explicit.find(
          (item) => item.id === id && item.category === category
        )
        if (explicitDirectory) {
          const resolvedLocations = await Promise.all(
            [...knownLocations].map((item) => this.inspect(item))
          )
          const resolved = await this.resolveReference(explicitDirectory, resolvedLocations)
          if (resolved.state === 'available') {
            const canonical = await realpath(resolved.path)
            const seen = canonicalAssignments.get(category) ?? new Set<string>()
            if (seen.has(canonical))
              throw new Error(
                `The same ${categoryFolders[category]} directory is selected more than once.`
              )
            seen.add(canonical)
            canonicalAssignments.set(category, seen)
          }
          continue // explicit existing directories are never moved or recreated
        }
        const location = valid.get(id)!
        const info = await this.inspect(location)
        if (info.state !== 'available') continue // preserve disconnected assignments; never redirect them
        const root = await realpath(location.path)
        const directory =
          location.kind === 'internal'
            ? join(root, categoryFolders[category])
            : join(root, 'NOMAD-Shared', categoryFolders[category])
        const existing = await lstat(directory).catch(() => null)
        if (!existing && !confirmedCreation) continue // Keep missing assignments visible without creating folders.
        if (!existing && info.status !== 'writable')
          throw new Error(`${info.label} is not writable.`)
        if (!existing) {
          const parent =
            location.kind === 'internal'
              ? root
              : await ensureManagedDirectory(root, root, 'NOMAD-Shared')
          await ensureManagedDirectory(root, parent, categoryFolders[category])
        }
        if (existing?.isSymbolicLink() || (existing && !existing.isDirectory()))
          throw new Error('Storage folder is not a regular directory.')
        const canonical = await realpath(directory)
        if (canonical !== directory || !inside(root, canonical))
          throw new Error('Storage directory is a link or resolves outside its approved location.')
        const seen = canonicalAssignments.get(category) ?? new Set<string>()
        if (seen.has(canonical))
          throw new Error(
            `The same ${categoryFolders[category]} directory is selected more than once.`
          )
        seen.add(canonical)
        canonicalAssignments.set(category, seen)
      }
    await this.save({ ...current, assignments, knownLocations })
    return this.snapshot()
  }

  /** Initialize only the named managed folders after an explicit user confirmation. */
  async initializeFolders(input: {
    locationId: string
    categories: unknown
    confirmed: boolean
    useForCategories: boolean
  }) {
    if (
      !input ||
      input.confirmed !== true ||
      typeof input.useForCategories !== 'boolean' ||
      !Array.isArray(input.categories) ||
      !input.categories.length ||
      input.categories.some((category) => !STORAGE_CATEGORIES.includes(category))
    ) {
      throw new Error('Confirm the selected storage location and content folders first.')
    }
    const categories = [...new Set(input.categories as StorageCategory[])]
    const discovered = await this.roots()
    const location = discovered.find((item) => item.id === input.locationId)
    if (!location)
      throw new Error(
        'This storage location is unavailable. Check storage access and reconnect it.'
      )
    const info = await this.inspect(location)
    if (info.status !== 'writable')
      throw new Error(
        'This storage location is not writable. Check its connection and Termux storage permission.'
      )
    const root = await realpath(location.path)
    const config = await this.config()
    const known = new Map(
      [
        ...config.knownLocations.filter((item) => this.validStoredLocation(item)),
        ...discovered,
      ].map((item) => [item.id, item])
    )
    const current = await this.migrate(
      config,
      await Promise.all([...known.values()].map((item) => this.inspect(item)))
    )

    // Walk one component at a time. Never follow a symlink in a managed path.
    const parent =
      location.kind === 'internal' ? root : await ensureManagedDirectory(root, root, 'NOMAD-Shared')
    for (const category of categories) {
      const folder = await ensureManagedDirectory(root, parent, categoryFolders[category])
      // Exclusive creation avoids overwriting any existing file. Remove only our probe.
      const probe = join(folder, `.nomad-write-check-${randomUUID()}`)
      const handle = await open(probe, 'wx', 0o600)
      try {
        await handle.writeFile('OFFGRID storage check')
        if ((await readFile(probe, 'utf8')) !== 'OFFGRID storage check')
          throw new Error('Storage read/write verification failed.')
      } finally {
        const created = await handle.stat()
        await handle.close()
        const present = await lstat(probe).catch(() => null)
        if (present && present.dev === created.dev && present.ino === created.ino)
          await unlink(probe)
      }
    }
    if (input.useForCategories) {
      const assignments = { ...current.assignments }
      for (const category of categories) {
        let existing = assignments[category] ?? ['internal-shared']
        // A missing implicit private default has no folder or saved assignment
        // to preserve. Keep every explicit assignment and every existing folder.
        if (location.id !== 'internal-shared' && assignments[category] === undefined) {
          const privateFolder = await lstat(
            join(this.internalRoot, categoryFolders[category])
          ).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') throw error
            return null
          })
          if (!privateFolder) existing = []
        }
        assignments[category] = [...new Set([...existing, location.id])]
      }
      await this.save({ ...current, assignments, knownLocations: [...known.values()] })
    }
    return this.snapshot()
  }

  /** Add a browsable root only after an explicit user authorization action. */
  async authorizeDirectory(input: { locationId: string; relativePath: string; label: string; category?: StorageCategory; area?: StorageBrowseArea }) {
    if (!input || typeof input.locationId !== 'string' || typeof input.relativePath !== 'string' || typeof input.label !== 'string' || input.label.length < 1 || input.label.length > 100) throw new Error('Choose a valid shared directory.')
    let current = await this.config()
    const known = [...current.knownLocations.filter((item) => this.validStoredLocation(item)), ...await this.roots()]
    const location = known.find((item) => item.id === input.locationId)
    if (!location) throw new Error('Choose a detected storage location.')
    current = await this.migrate(current, await Promise.all([...new Map(known.map((item) => [item.id, item])).values()].map((item) => this.inspect(item))))
    const managed = location.kind === 'removable' && (input.area === 'managed' || !input.area && input.relativePath.startsWith('NOMAD-Shared/'))
    if (!(location.kind === 'removable' && !managed ? safeCardSegments(input.relativePath) : safeSharedSegments(input.relativePath, location))) throw new Error('Choose a permitted shared user-content folder; private and system directories are excluded.')
    const category = input.category ?? 'documents'
    const reference: DirectoryReference = { id: `authorized-${createHash('sha256').update(`${location.id}\0${input.relativePath}${location.kind === 'removable' && !managed ? '\0volume' : ''}`).digest('hex').slice(0, 24)}`, locationId: location.id, category, label: input.label, scope: location.kind === 'removable' && !managed ? 'removable-child' : 'category', relativePath: input.relativePath }
    const inspected = await this.inspect(location)
    const resolved = await this.resolveReference(reference, [inspected])
    if (resolved.state !== 'available') throw new Error(`${input.label} is not readable and cannot be authorized.`)
    const authorizedRoots = current.authorizedRoots ?? []
    const canonical = await realpath(resolved.path)
    for (const existing of authorizedRoots) {
      const other = await this.resolveReference(existing, [...await Promise.all([...known].map((item) => this.inspect(item)))])
      if (other.state === 'available' && await realpath(other.path) === canonical) return this.snapshot()
    }
    if (!authorizedRoots.some((item) => item.fileManagerId === `shared:${reference.id}`)) authorizedRoots.push({ ...reference, fileManagerId: `shared:${reference.id}` })
    await this.save({ ...current, knownLocations: [...new Map([...current.knownLocations, location].map((item) => [item.id, item])).values()], authorizedRoots })
    return this.snapshot()
  }

  /** Persist a service content root without copying it into the category folder. */
  async assignContentDirectory(input: { category: StorageCategory; locationId: string; relativePath: string; label: string; area?: StorageBrowseArea }) {
    if (!input || !STORAGE_CATEGORIES.includes(input.category) || typeof input.locationId !== 'string' || typeof input.relativePath !== 'string' || typeof input.label !== 'string' || input.label.length < 1 || input.label.length > 100) throw new Error('Choose a valid content directory.')
    let current = await this.config()
    const known = [...current.knownLocations.filter((item) => this.validStoredLocation(item)), ...await this.roots()]
    const location = known.find((item) => item.id === input.locationId)
    if (!location) throw new Error('Choose a detected storage location.')
    current = await this.migrate(current, await Promise.all([...new Map(known.map((item) => [item.id, item])).values()].map((item) => this.inspect(item))))
    const managed = location.kind === 'removable' && (input.area === 'managed' || !input.area && input.relativePath.startsWith('NOMAD-Shared/'))
    if (!(location.kind === 'removable' && !managed ? safeCardSegments(input.relativePath) : safeSharedSegments(input.relativePath, location))) throw new Error('Choose a permitted content folder inside the selected storage location.')
    const reference: DirectoryReference = { id: `directory-${createHash('sha256').update(`${input.category}\0${location.id}\0${input.relativePath}${location.kind === 'removable' && !managed ? '\0volume' : ''}`).digest('hex').slice(0, 24)}`, locationId: location.id, category: input.category, label: input.label, scope: location.kind === 'removable' && !managed ? 'removable-child' : 'category', relativePath: input.relativePath }
    const resolved = await this.resolveReference(reference, [await this.inspect(location)])
    if (resolved.state !== 'available') throw new Error(`${input.label} is not readable and cannot be assigned.`)
    const currentDirs = (await this.snapshot()).directories.filter((item) => item.category === input.category && item.state === 'available')
    const canonical = await realpath(resolved.path)
    for (const existing of currentDirs) if (await realpath(existing.path) === canonical) return this.snapshot()
    const explicitDirectories = current.explicitDirectories ?? []
    if (!explicitDirectories.some((item) => item.id === reference.id)) explicitDirectories.push(reference)
    const assignments = { ...current.assignments, [input.category]: [...new Set([...(current.assignments[input.category] ?? ['internal-shared']), reference.id])] }
    const knownLocations = [...new Map([...current.knownLocations, location].map((item) => [item.id, item])).values()]
    await this.save({ ...current, assignments, explicitDirectories, knownLocations })
    return this.snapshot()
  }

  async directories(category: StorageCategory) {
    const snapshot = await this.snapshot()
    return snapshot.directories.filter((item) => item.category === category && item.state === 'available')
  }

  /** Resolve a picker selection without assigning content or granting File Manager access. */
  async resolveBackupDirectory(input: { locationId: string; relativePath: string; area: StorageBrowseArea }) {
    if (!input || typeof input.locationId !== 'string' || typeof input.relativePath !== 'string' ||
      !input.relativePath || input.area !== 'volume') throw new Error('Choose a supported shared-storage folder.')
    const listing = await this.browseDirectories(input.locationId, input.relativePath, input.area)
    if (!listing.canSelect || listing.location.readOnly) throw new Error('Choose a writable storage folder.')
    const location = (await this.snapshot()).locations.find((item) => item.id === input.locationId)
    if (!location || location.state !== 'available' || location.readOnly) throw new Error('Storage is unavailable or read-only.')
    const alias = await realpath(location.path)
    const root = location.kind === 'removable' && input.area === 'volume' ? cardRoot(alias, location.id) : alias
    if (!root) throw new Error('The removable volume could not be verified.')
    const candidate = join(root, ...input.relativePath.split('/'))
    if (await realpath(candidate) !== candidate || !inside(root, candidate)) throw new Error('The folder is outside the selected storage.')
    const info = await stat(candidate)
    if (!info.isDirectory()) throw new Error('Choose a directory.')
    await access(candidate, constants.W_OK)
    return { path: candidate, storageLabel: location.kind === 'removable' ? 'microSD' : 'Internal storage' }
  }

  /** Lists only selectable, user-content directories inside an approved logical storage root. */
  async browseDirectories(locationId: string, relativePath = '', area: StorageBrowseArea = 'volume') {
    if (typeof locationId !== 'string' || typeof relativePath !== 'string') throw new Error('Choose a valid storage folder.')
    const snapshot = await this.snapshot()
    const location = snapshot.locations.find((item) => item.id === locationId)
    if (!location) throw new Error('Choose a detected storage location.')
    if (location.state !== 'available') throw new Error(`${location.label} is ${location.state}. Reconnect it; no other storage location was substituted.`)
    const path = relativePath
    const managed = location.kind === 'removable' && area === 'managed'
    const permitted = (value: string) => location.kind === 'removable' && !managed ? safeCardSegments(value) : safeSharedSegments(value, location)
    if (path && !permitted(path)) throw new Error('This folder is outside permitted shared user-content storage.')
    const alias = await realpath(location.path)
    const root = location.kind === 'removable' && !managed ? cardRoot(alias, location.id) : alias
    if (!root) throw new Error('The removable volume could not be verified. Reconnect the card.')
    let current = root
    if (path) {
      for (const segment of path.split('/')) {
        current = join(current, segment)
        const info = await lstat(current).catch(() => null)
        if (!info || info.isSymbolicLink() || !info.isDirectory()) throw new Error('This folder is unavailable or cannot be safely opened.')
        const canonical = await realpath(current)
        if (!inside(root, canonical)) throw new Error('This folder leaves the selected storage boundary.')
        current = canonical
      }
    }
    let entries
    try { entries = await readdir(current, { withFileTypes: true }) }
    catch (cause) {
      const code = (cause as NodeJS.ErrnoException).code
      if (code === 'EACCES' || code === 'EPERM') throw new Error(`${location.label} does not permit browsing this folder. Choose an authorized directory or review Android storage access.`)
      throw new Error(`${location.label} could not be browsed. Check that the volume is available.`)
    }
    const directories: Array<{ name: string; relativePath: string }> = []
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue
      const nextPath = path ? `${path}/${entry.name}` : entry.name
      if (!permitted(nextPath)) continue
      const candidate = join(current, entry.name)
      const info = await lstat(candidate).catch(() => null)
      if (!info?.isDirectory() || info.isSymbolicLink()) continue
      const canonical = await realpath(candidate).catch(() => null)
      if (!canonical || !inside(root, canonical)) continue
      directories.push({ name: entry.name, relativePath: nextPath })
    }
    directories.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }))
    return {
      location: { id: location.id, label: location.kind === 'removable' ? 'microSD Card' : location.kind === 'internal' ? 'Internal Storage' : 'Android Shared Storage', kind: location.kind, state: location.state, readOnly: location.readOnly, totalBytes: location.totalBytes, availableBytes: location.availableBytes },
      path,
      canSelect: Boolean(path),
      directories,
    }
  }

  async revokeAdditionalAuthorization(fileManagerId: string, confirmed: boolean) {
    if (!confirmed) throw new Error('Confirm that you want to revoke this shared directory authorization.')
    if (!fileManagerId.startsWith('shared:')) throw new Error('Built-in File Manager roots cannot be revoked here.')
    const current = await this.config()
    const authorizedRoots = (current.authorizedRoots ?? []).filter((root) => root.fileManagerId !== fileManagerId)
    if (authorizedRoots.length === (current.authorizedRoots ?? []).length) throw new Error('This additional authorization was not found.')
    await this.save({ ...current, authorizedRoots })
    return this.snapshot()
  }
}

export const storageLocations = new StorageLocationsService()
