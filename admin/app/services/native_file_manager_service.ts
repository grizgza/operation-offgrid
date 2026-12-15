import { constants, createWriteStream } from 'node:fs'
import {
  access,
  lstat,
  mkdir,
  opendir,
  realpath,
  rename,
  rm,
  stat,
  open,
  readdir,
} from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createHash, randomUUID } from 'node:crypto'
import { cardRoot, isProtectedStorageEntry, safeCardSegments, storageLocations, type StorageCategory, type StorageLocationsService } from '#services/storage_locations'

export const FILE_MANAGER_CATEGORIES = [
  'books',
  'documents',
  'downloads',
  'music',
  'photos',
  'roms',
  'software',
  'videos',
] as const
export type FileCategory = StorageCategory
const visibleCategories = new Set<string>(FILE_MANAGER_CATEGORIES)
const maxEntries = 5000
const pageSize = 100
const naturalName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
function compareNames(a: string, b: string) {
  return naturalName.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0)
}
const pathLocks = new Map<string, Promise<void>>()

async function withPathLocks<T>(paths: string[], action: () => Promise<T>): Promise<T> {
  const held: Array<{ key: string; current: Promise<void>; release: () => void }> = []
  for (const key of [...new Set(paths)].sort()) {
    const previous = pathLocks.get(key) ?? Promise.resolve()
    let release = () => {}
    const current = new Promise<void>((resolveLock) => {
      release = resolveLock
    })
    pathLocks.set(key, current)
    await previous
    held.push({ key, current, release })
  }
  try {
    return await action()
  } finally {
    for (const item of held.reverse()) {
      if (pathLocks.get(item.key) === item.current) pathLocks.delete(item.key)
      item.release()
    }
  }
}

export class FileManagerError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message)
  }
}
type Root = {
  id: string
  category: FileCategory
  categories: FileCategory[]
  locationId: string
  label: string
  folderLabel: string
  volumeKey: string
  physicalVolumeKey: string
  volumeLabel: string
  locationLabel: string
  locationKind: 'internal' | 'shared' | 'removable'
  relativePath: string
  path: string
  state: string
  readOnly: boolean
  availableBytes: number | null
  totalBytes: number | null
  usedBytes: number | null
  problem?: 'missing' | 'permission-denied' | 'unavailable' | 'invalid-assignment'
  removableChild?: boolean
}
type Entry = {
  name: string
  path: string
  type: 'directory' | 'file' | 'link' | 'other'
  size: number | null
  modifiedAt: string | null
  extension: string
}
const contained = (parent: string, child: string) => {
  const rel = relative(parent, child)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}
const categoryLabels: Record<FileCategory, string> = {
  books: 'Books',
  documents: 'Documents',
  downloads: 'Downloads',
  music: 'Music',
  notes: 'Notes',
  photos: 'Photos',
  roms: 'ROMs',
  software: 'Software',
  translation_models: 'Translation Models',
  videos: 'Videos',
}
function filesystemFailure(cause: unknown, root: Root, action: 'read' | 'list') {
  const error = cause as NodeJS.ErrnoException
  const code = error?.code
  if (code === 'EACCES' || code === 'EPERM')
    return new FileManagerError(
      `Permission denied while trying to ${action} ${root.folderLabel}. Check its storage access in Settings → Storage.`,
      403
    )
  if (code === 'ENOENT')
    return new FileManagerError(
      `${root.folderLabel} is missing from ${root.volumeLabel}. Check the configured folder or reconnect the storage.`,
      404
    )
  if (code === 'ENODEV' || code === 'ENXIO' || code === 'EIO' || code === 'ESTALE')
    return new FileManagerError(
      `${root.volumeLabel} is unavailable. Reconnect it and retry; no files were redirected.`,
      410
    )
  if (code === 'ENOTDIR')
    return new FileManagerError(`${root.folderLabel} is not a folder.`, 400)
  console.warn('Native File Manager filesystem operation failed', {
    action,
    rootId: root.id,
    path: root.path,
    code: code ?? 'unknown',
  })
  return new FileManagerError(
    `Could not ${action} ${root.folderLabel}. Retry, or check the storage access in Settings → Storage.`,
    500
  )
}

function validName(value: unknown) {
  if (
    typeof value !== 'string' ||
    !value ||
    value === '.' ||
    value === '..' ||
    /[\\/]/.test(value) ||
    Array.from(value).some((character) => {
      const code = character.charCodeAt(0)
      return code <= 31 || code === 127
    }) ||
    Buffer.byteLength(value, 'utf8') > 255 ||
    isProtectedStorageEntry(value)
  )
    throw new FileManagerError(
      'Use a file or folder name without path separators or reserved temporary names.'
    )
  return value
}
function relativeParts(value: unknown) {
  if (value === null || value === undefined) return [] as string[]
  if (typeof value !== 'string')
    throw new FileManagerError('Choose a folder inside the selected storage location.')
  if (!value || value === '/') return [] as string[]
  if (value.startsWith('/') || value.includes('\\') || value.includes('\0'))
    throw new FileManagerError('The requested path is not valid.')
  const parts = value.split('/')
  if (parts.some((part) => !part || isProtectedStorageEntry(part)))
    throw new FileManagerError('The requested path is not valid.')
  return parts
}

/** Safe, configured-root-only filesystem operations for the native File Manager. */
export class NativeFileManagerService {
  constructor(
    private readonly storage: Pick<StorageLocationsService, 'snapshot'> = storageLocations
  ) {}

  private async configuredRoots(): Promise<Root[]> {
    const snapshot = await this.storage.snapshot()
    const roots: Root[] = []
    // A separately authorized directory may also be assigned to a service.
    // Use that assignment's category for navigation without changing authorization.
    const categoriesByPath = new Map<string, FileCategory[]>()
    for (const directory of snapshot.directories ?? []) {
      if (directory.state !== 'available' || !visibleCategories.has(directory.category)) continue
      const canonical = await realpath(directory.path).catch(() => null)
      if (!canonical) continue
      const categories = categoriesByPath.get(canonical) ?? []
      if (!categories.includes(directory.category as FileCategory)) categories.push(directory.category as FileCategory)
      categoriesByPath.set(canonical, categories)
    }
    for (const directory of snapshot.authorizedRoots ?? []) {
      // Explicit File Manager authorizations are independent of service categories.
      const canonical = directory.state === 'available' ? await realpath(directory.path).catch(() => null) : null
      const categories = (canonical && categoriesByPath.get(canonical)) || [directory.category as FileCategory]
      const category = categories[0]
      const locationId = directory.volumeId ?? directory.locationId
      const location = snapshot.locations.find((item) => item.id === locationId)
      if (!location) continue
      const physicalVolumeKey = directory.physicalVolumeId ?? location.physicalVolumeId ??
        (location.kind === 'removable' ? location.id : 'android-internal-volume')
      const volumeLabel = physicalVolumeKey.startsWith('removable-') ? 'microSD Card' : 'Internal Storage'
      const details = { physicalVolumeKey, volumeLabel }
      const folderLabel = directory.externalVolumeChild
        ? directory.relativePath || basename(directory.label)
        : directory.fileManagerId.startsWith('shared:')
          ? `${basename(directory.relativePath || directory.label)} — ${location.kind === 'shared' ? 'Android Shared Storage' : details.volumeLabel}`
        : directory.source === 'explicit-directory'
          ? directory.label
          : directory.relativePath?.startsWith('NOMAD-Shared/')
            ? `${categoryLabels[category]} — ${details.volumeLabel}`
            : categoryLabels[category]
      roots.push({
        id: directory.fileManagerId,
        category,
        categories,
        locationId: location.id,
        label: folderLabel,
        folderLabel,
        relativePath: directory.relativePath ?? '',
        volumeKey: details.physicalVolumeKey,
        physicalVolumeKey: details.physicalVolumeKey,
        volumeLabel: details.volumeLabel,
        locationLabel: location.kind === 'removable' ? 'microSD Card' : location.kind === 'shared' ? 'Android Shared Storage' : 'OFFGRID Shared',
        locationKind: location.kind,
        path: directory.path,
        state: directory.state,
        readOnly: directory.readOnly,
        problem: directory.problem,
        availableBytes: directory.availableBytes,
        totalBytes: location.totalBytes,
        usedBytes: location.usedBytes,
        removableChild: directory.externalVolumeChild === true,
      })
    }

    // Avoid redundant shortcuts if different saved assignments resolve to the
    // exact same canonical directory. Unavailable assignments stay visible.
    const unique: Root[] = []
    const canonicalRoots = new Map<string, Root>()
    for (const root of roots) {
      if (root.state !== 'available') {
        unique.push(root)
        continue
      }
      let canonical: string
      try {
        canonical = await realpath(root.path)
      } catch {
        unique.push(root)
        continue
      }
      const existing = canonicalRoots.get(canonical)
      if (existing) {
        existing.categories = [...new Set([...existing.categories, ...root.categories])]
        const labels = existing.folderLabel.split(' · ')
        if (!labels.includes(categoryLabels[root.category])) existing.folderLabel = `${existing.folderLabel} · ${categoryLabels[root.category]}`
        continue
      }
      canonicalRoots.set(canonical, root)
      unique.push(root)
    }
    return unique
  }

  async roots() {
    const roots = await this.configuredRoots()
    return roots.map(({ path: _path, removableChild: _removableChild, ...root }) => root)
  }

  private async root(id: unknown, write = false): Promise<Root> {
    if (typeof id !== 'string' || !id.includes(':'))
      throw new FileManagerError('Choose a configured storage folder.', 404)
    const roots = await this.configuredRoots()
    const root = roots.find((item) => item.id === id)
    if (!root)
      throw new FileManagerError(
        'This folder is not authorized in File Manager. Review access in Settings → Storage.',
        404
      )
    const snapshot = await this.storage.snapshot()
    const location = snapshot.locations.find((item) => item.id === root.locationId)
    if (!location || location.state !== 'available' || root.state !== 'available') {
      if (root.problem === 'permission-denied' || location?.problem === 'permission-denied')
        throw new FileManagerError(`Permission denied for ${root.folderLabel}. Check its access in Settings → Storage.`, 403)
      if (root.problem === 'missing')
        throw new FileManagerError(`${root.folderLabel} is missing from ${root.volumeLabel}. Check the configured folder or reconnect the storage.`, 404)
      if (root.problem === 'invalid-assignment')
        throw new FileManagerError('This storage assignment is invalid. Review it in Settings → Storage.', 403)
      throw new FileManagerError(
        `${root.volumeLabel} is ${root.state === 'disconnected' ? 'disconnected' : 'unavailable'}. Restore access; no files were redirected.`,
        410
      )
    }
    if (write && (root.readOnly || location.readOnly))
      throw new FileManagerError(`${root.folderLabel} is read-only.`, 403)
    if (root.removableChild) {
      const alias = await realpath(location.path).catch(() => null)
      const volumeRoot = alias && location.kind === 'removable' ? cardRoot(alias, location.id) : null
      if (!volumeRoot)
        throw new FileManagerError(`${root.volumeLabel} is unavailable. Reconnect it and retry.`, 410)
      if (!safeCardSegments(root.relativePath))
        throw new FileManagerError('This folder has an invalid storage configuration. Review it in Settings → Storage.', 403)
      try {
        let candidate = volumeRoot
        for (const segment of root.relativePath.split('/')) {
          candidate = join(candidate, segment)
          const info = await lstat(candidate)
          if (info.isSymbolicLink() || !info.isDirectory())
            throw new FileManagerError('This folder is outside its authorized storage boundary or contains a symbolic link.', 403)
        }
        const canonical = await realpath(candidate)
        if (!contained(volumeRoot, canonical) || canonical === volumeRoot || canonical !== await realpath(root.path))
          throw new FileManagerError('This folder is outside its authorized storage boundary.', 403)
        root.path = canonical
      } catch (cause) {
        if (cause instanceof FileManagerError) throw cause
        throw filesystemFailure(cause, root, 'read')
      }
      return root
    }
    let canonicalLocationRoot: string
    try { canonicalLocationRoot = await realpath(location.path) }
    catch (cause) { throw filesystemFailure(cause, root, 'read') }
    let canonicalAuthorizedRoot: string
    try { canonicalAuthorizedRoot = await realpath(root.path) }
    catch (cause) { throw filesystemFailure(cause, root, 'read') }
    const rel = relative(canonicalLocationRoot, canonicalAuthorizedRoot)
    if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel))
      throw new FileManagerError(
        'This folder is outside its authorized storage boundary.',
        403
      )
    let canonical = canonicalLocationRoot
    for (const segment of rel.split(sep)) {
      canonical = join(canonical, segment)
      const info = await lstat(canonical).catch(() => null)
      if (!info) throw filesystemFailure(Object.assign(new Error('missing'), { code: 'ENOENT' }), root, 'read')
      if (info.isSymbolicLink())
        throw new FileManagerError(
          'This folder contains a symbolic link and cannot be opened.',
          403
        )
    }
    root.path = canonical
    return root
  }

  private async resolvePath(root: Root, value: unknown, write = false, allowMissingLeaf = false) {
    const parts = relativeParts(value)
    let canonicalRoot: string
    try {
      canonicalRoot = await realpath(root.path)
    } catch {
      throw new FileManagerError(
        `${root.label} is unavailable. Reconnect its storage; no files were redirected.`,
        410
      )
    }
    let current = canonicalRoot
    for (let index = 0; index < parts.length; index++) {
      current = join(current, parts[index])
      try {
        const info = await lstat(current)
        if (info.isSymbolicLink())
          throw new FileManagerError(
            'Symbolic links cannot be opened or changed in the File Manager.',
            403
          )
        const target = await realpath(current)
        if (!contained(canonicalRoot, target))
          throw new FileManagerError('The requested path leaves its assigned storage folder.', 403)
        current = target
      } catch (cause) {
        if (
          (cause as NodeJS.ErrnoException).code === 'ENOENT' &&
          allowMissingLeaf &&
          index === parts.length - 1
        )
          break
        if (cause instanceof FileManagerError) throw cause
        if ((cause as NodeJS.ErrnoException).code === 'ENOENT')
          throw new FileManagerError('That file or folder no longer exists.', 404)
        throw cause
      }
    }
    if (!contained(canonicalRoot, current))
      throw new FileManagerError('The requested path leaves its assigned storage folder.', 403)
    if (write)
      await access(dirname(current)).catch(() => {
        throw new FileManagerError('The destination folder is unavailable or read-only.', 409)
      })
    return { canonicalRoot, path: current, parts }
  }

  async list(input: {
    rootId: unknown
    path?: unknown
    search?: unknown
    sort?: unknown
    direction?: unknown
    page?: unknown
  }) {
    const root = await this.root(input.rootId)
    let resolved: Awaited<ReturnType<NativeFileManagerService['resolvePath']>>
    const entries: Entry[] = []
    try {
      resolved = await this.resolvePath(root, input.path ?? '')
      const directoryInfo = await lstat(resolved.path)
      if (!directoryInfo.isDirectory()) throw new FileManagerError('Choose a folder to browse.')
      const directory = await opendir(resolved.path)
      for await (const dirent of directory) {
        if (isProtectedStorageEntry(dirent.name)) continue
        const full = join(resolved.path, dirent.name)
        const info = await lstat(full)
        const type = info.isSymbolicLink()
          ? 'link'
          : info.isDirectory()
            ? 'directory'
            : info.isFile()
              ? 'file'
              : 'other'
        entries.push({
          name: dirent.name,
          path: [...resolved.parts, dirent.name].join('/'),
          type,
          size: type === 'file' ? info.size : null,
          modifiedAt: info.mtime.toISOString(),
          extension: type === 'file' ? extname(dirent.name).slice(1).toLowerCase() : '',
        })
        if (entries.length >= maxEntries) break
      }
    } catch (cause) {
      if (cause instanceof FileManagerError) throw cause
      throw filesystemFailure(cause, root, 'list')
    }
    const query = typeof input.search === 'string' ? input.search.trim().toLocaleLowerCase() : ''
    const filtered = entries.filter(
      (entry) => !query || entry.name.toLocaleLowerCase().includes(query)
    )
    const sort = ['name', 'size', 'type', 'modifiedAt'].includes(String(input.sort))
      ? (String(input.sort) as 'name' | 'size' | 'type' | 'modifiedAt')
      : 'name'
    const direction = input.direction === 'desc' ? -1 : 1
    filtered.sort((a, b) => {
      // Keep folders first in either direction. Comparing two folders must
      // continue to the selected sort, just like comparing two files.
      if ((a.type === 'directory') !== (b.type === 'directory'))
        return a.type === 'directory' ? -1 : 1
      const comparison = sort === 'name'
        ? compareNames(a.name, b.name)
        : sort === 'size'
          ? (a.size ?? -1) - (b.size ?? -1)
          : sort === 'type'
            ? a.extension.localeCompare(b.extension)
            : (a.modifiedAt ?? '').localeCompare(b.modifiedAt ?? '')
      return (comparison || compareNames(a.name, b.name)) * direction
    })
    const page = Math.max(1, Math.min(100000, Number(input.page) || 1))
    const start = (page - 1) * pageSize
    return {
      root: {
        id: root.id,
        category: root.category,
        categories: root.categories,
        locationId: root.locationId,
        label: root.label,
        folderLabel: root.folderLabel,
        volumeKey: root.volumeKey,
        physicalVolumeKey: root.physicalVolumeKey,
        volumeLabel: root.volumeLabel,
        locationLabel: root.locationLabel,
        locationKind: root.locationKind,
        state: root.state,
        problem: root.problem,
        readOnly: root.readOnly,
        availableBytes: root.availableBytes,
      },
      path: resolved.parts.join('/'),
      entries: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
      truncated: entries.length >= maxEntries,
    }
  }

  async createFolder(rootId: unknown, path: unknown, name: unknown) {
    const root = await this.root(rootId, true)
    const parent = await this.resolvePath(root, path)
    validName(name)
    const parentInfo = await stat(parent.path)
    if (!parentInfo.isDirectory()) throw new FileManagerError('Choose a folder as the destination.')
    const destination = join(parent.path, name as string)
    await withPathLocks([destination], async () =>
      mkdir(destination, { recursive: false, mode: 0o700 }).catch((cause) => {
        if ((cause as NodeJS.ErrnoException).code === 'EEXIST')
          throw new FileManagerError('A file or folder with that name already exists.', 409)
        throw cause
      })
    )
    return { success: true }
  }

  async rename(rootId: unknown, path: unknown, name: unknown) {
    const root = await this.root(rootId, true)
    const source = await this.resolvePath(root, path)
    const safe = validName(name)
    if (!source.parts.length) throw new FileManagerError('The storage folder cannot be renamed.')
    const destination = join(dirname(source.path), safe)
    await withPathLocks([source.path, destination], async () => {
      const freshSource = await lstat(source.path)
      if (freshSource.isSymbolicLink())
        throw new FileManagerError('Symbolic links cannot be renamed.', 403)
      try {
        await lstat(destination)
        throw new FileManagerError('A file or folder with that name already exists.', 409)
      } catch (cause) {
        if ((cause as NodeJS.ErrnoException).code !== 'ENOENT') throw cause
      }
      await rename(source.path, destination)
    })
    return { success: true }
  }

  async remove(rootId: unknown, path: unknown, confirmed: unknown) {
    if (confirmed !== true) throw new FileManagerError('Confirm permanent deletion first.')
    const root = await this.root(rootId, true)
    const source = await this.resolvePath(root, path)
    if (!source.parts.length) throw new FileManagerError('The storage folder cannot be deleted.')
    await withPathLocks([source.path], async () => {
      const fresh = await lstat(source.path)
      if (fresh.isSymbolicLink())
        throw new FileManagerError(
          'Symbolic links cannot be deleted through the File Manager.',
          403
        )
      await rm(source.path, { recursive: true, force: false })
    })
    return { success: true }
  }

  async transfer(input: {
    rootId: unknown
    sourcePath: unknown
    destinationRootId: unknown
    destinationPath: unknown
    mode: unknown
  }) {
    if (input.mode !== 'copy' && input.mode !== 'move')
      throw new FileManagerError('Choose copy or move.')
    const sourceRoot = await this.root(input.rootId, input.mode === 'move')
    const destinationRoot = await this.root(input.destinationRootId, true)
    const source = await this.resolvePath(sourceRoot, input.sourcePath)
    const destinationDir = await this.resolvePath(destinationRoot, input.destinationPath)
    const destinationInfo = await stat(destinationDir.path)
    if (!destinationInfo.isDirectory()) throw new FileManagerError('Choose a destination folder.')
    const name = basename(source.path)
    const destination = join(destinationDir.path, name)
    try {
      await lstat(destination)
      throw new FileManagerError(
        'The destination already contains an item with that name. Rename it or choose another folder.',
        409
      )
    } catch (cause) {
      if ((cause as NodeJS.ErrnoException).code !== 'ENOENT') throw cause
    }
    if (
      sourceRoot.id === destinationRoot.id &&
      (destination === source.path || contained(source.path, destination))
    )
      throw new FileManagerError('A folder cannot be copied or moved into itself.')
    const info = await lstat(source.path)
    if (info.isSymbolicLink())
      throw new FileManagerError('Symbolic links cannot be copied or moved.', 403)
    return withPathLocks([source.path, destination], async () => {
      const freshSource = await lstat(source.path)
      if (freshSource.isSymbolicLink())
        throw new FileManagerError('Symbolic links cannot be copied or moved.', 403)
      try {
        await lstat(destination)
        throw new FileManagerError(
          'The destination already contains an item with that name. Rename it or choose another folder.',
          409
        )
      } catch (cause) {
        if ((cause as NodeJS.ErrnoException).code !== 'ENOENT') throw cause
      }
      if (input.mode === 'move' && sourceRoot.id === destinationRoot.id) {
        await rename(source.path, destination)
        return { success: true, verified: true }
      }
      const temp = join(destinationDir.path, `.nomad-${randomUUID()}.part`)
      try {
        if (freshSource.isDirectory()) await copyTree(source.path, temp)
        else {
          const handle = await open(source.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
          await pipeline(
            handle.createReadStream(),
            createWriteStream(temp, { flags: 'wx', mode: 0o600 })
          )
        }
        const verified = await digestPath(source.path)
        const copied = await digestPath(temp)
        if (verified !== copied)
          throw new FileManagerError(
            'The copy could not be verified; the original was preserved.',
            500
          )
        try {
          await lstat(destination)
          throw new FileManagerError(
            'The destination already contains an item with that name. Rename it or choose another folder.',
            409
          )
        } catch (cause) {
          if ((cause as NodeJS.ErrnoException).code !== 'ENOENT') throw cause
        }
        await rename(temp, destination)
        if (input.mode === 'move') await rm(source.path, { recursive: true, force: false })
        return { success: true, verified: true }
      } catch (cause) {
        await rm(temp, { recursive: true, force: true }).catch(() => {})
        throw cause
      }
    })
  }

  async upload(
    rootId: unknown,
    path: unknown,
    name: unknown,
    source: NodeJS.ReadableStream,
    contentLength?: number
  ) {
    const root = await this.root(rootId, true)
    const parent = await this.resolvePath(root, path)
    const safe = validName(name)
    const parentInfo = await stat(parent.path)
    if (!parentInfo.isDirectory())
      throw new FileManagerError('The upload destination is not a folder.')
    if (
      contentLength !== undefined &&
      root.availableBytes !== null &&
      contentLength > root.availableBytes
    )
      throw new FileManagerError(
        'There is not enough free space on the selected storage location.',
        413
      )
    const destination = join(parent.path, safe)
    const temp = join(parent.path, `.nomad-${randomUUID()}.part`)
    try {
      await pipeline(source, createWriteStream(temp, { flags: 'wx', mode: 0o600 }))
      await withPathLocks([destination], async () => {
        try {
          await lstat(destination)
          throw new FileManagerError(
            'A file with that name already exists. Rename the upload or choose another folder.',
            409
          )
        } catch (cause) {
          if ((cause as NodeJS.ErrnoException).code !== 'ENOENT') throw cause
        }
        await rename(temp, destination)
      })
      return { success: true }
    } catch (cause) {
      await rm(temp, { force: true }).catch(() => {})
      throw cause
    }
  }

  async download(rootId: unknown, path: unknown) {
    const root = await this.root(rootId)
    const resolved = await this.resolvePath(root, path)
    const info = await lstat(resolved.path)
    if (!info.isFile() || info.isSymbolicLink())
      throw new FileManagerError('Choose a regular file to download.', 400)
    const handle = await open(resolved.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    return {
      stream: handle.createReadStream(),
      size: info.size,
      name: basename(resolved.path),
      modifiedAt: info.mtime,
    }
  }
}

async function digestPath(path: string): Promise<string> {
  const info = await lstat(path)
  if (info.isSymbolicLink()) throw new FileManagerError('Symbolic links are not supported.', 403)
  if (info.isFile()) {
    const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    return new Promise((resolveDigest, reject) => {
      const hash = createHash('sha256')
      const stream = handle.createReadStream()
      stream.on('data', (chunk) => hash.update(chunk))
      stream.on('error', reject)
      stream.on('end', () => resolveDigest(hash.digest('hex')))
      stream.on('close', () => void handle.close().catch(() => {}))
    })
  }
  if (!info.isDirectory())
    throw new FileManagerError('Only regular files and folders can be copied.')
  const hash = createHash('sha256')
  const children = await readdir(path)
  for (const name of children.sort()) {
    hash.update(name)
    hash.update(await digestPath(join(path, name)))
  }
  return hash.digest('hex')
}
async function copyTree(source: string, destination: string) {
  const info = await lstat(source)
  if (info.isSymbolicLink())
    throw new FileManagerError('Folders containing symbolic links cannot be copied or moved.', 403)
  if (info.isFile()) {
    const handle = await open(source, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    await pipeline(
      handle.createReadStream(),
      createWriteStream(destination, { flags: 'wx', mode: info.mode & 0o666 })
    )
    return
  }
  await mkdir(destination, { mode: info.mode & 0o777 })
  for (const name of await readdir(source))
    await copyTree(join(source, name), join(destination, name))
}

export const nativeFileManager = new NativeFileManagerService()
