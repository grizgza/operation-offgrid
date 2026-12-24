import { lstat, realpath, readFile, readdir, stat, mkdir, open, unlink } from 'node:fs/promises'
import { isAbsolute, relative, resolve, join, sep, basename } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export function backupAccessAllowed({ authEnabled, sessionRevision, expectedRevision, localPeer }) {
  return authEnabled ? typeof expectedRevision === 'string' && sessionRevision === expectedRevision : localPeer === true
}

export function contained(path, root) {
  const rel = relative(resolve(root), resolve(path))
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel))
}

// Roots are explicitly configured by the administrator; request values are IDs, never paths.
export async function realDirectory(path) {
  if (typeof path !== 'string' || !isAbsolute(path)) throw new Error('An absolute directory is required')
  const info = await lstat(path)
  if (!info.isDirectory() || info.isSymbolicLink() || await realpath(path) !== resolve(path)) throw new Error('Backup directories must be real paths without symbolic links')
  return resolve(path)
}

export async function destinations(configFile, protectedRoots = []) {
  let config
  try {
    const info = await lstat(configFile)
    if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o022)) throw new Error('Backup destination configuration must be a protected regular file')
    config = JSON.parse(await readFile(configFile, 'utf8'))
  } catch (e) { if (e.code === 'ENOENT') return []; throw e }
  if (!Array.isArray(config) || config.length > 32) throw new Error('Invalid backup destination configuration')
  const protectedReal = await Promise.all(protectedRoots.map(root => realpath(root).catch(() => resolve(root))))
  const result = []
  const ids = new Set()
  for (const item of config) {
    if (!item || !/^[a-zA-Z0-9_-]{1,64}$/.test(item.id) || typeof item.label !== 'string' || !item.label.trim() || ids.has(item.id) || item.id === 'imports') throw new Error('Invalid or duplicate backup destination')
    ids.add(item.id)
    const path = await realDirectory(item.path).catch(() => null)
    // An unavailable removable volume must never fall back to another location.
    const blocked = path && protectedReal.some(root => contained(path, root) || contained(root, path))
    result.push({ id: item.id, label: item.label, path: blocked ? null : path })
  }
  return result
}

export async function archivePath(root, name) {
  if (typeof name !== 'string' || name !== basename(name) || !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,95}\.ogb$/.test(name)) throw new Error('Invalid archive name')
  const dir = await realDirectory(root)
  const file = join(dir, name)
  const info = await lstat(file)
  if (!info.isFile() || info.isSymbolicLink() || await realpath(file) !== file) throw new Error('Archive is not a regular file')
  return file
}

export async function listArchives(roots) {
  const items = []
  for (const root of roots) {
    if (!root.path) continue
    const dir = await realDirectory(root.path)
    for (const name of (await readdir(dir)).filter(n => /^[a-zA-Z0-9][a-zA-Z0-9-]{0,95}\.ogb$/.test(n))) {
      try {
        const path = await archivePath(dir, name)
        const info = await stat(path)
        items.push({ destinationId: root.id, name, bytes: info.size, modifiedAt: info.mtime.toISOString() })
      } catch { /* ignore inaccessible or replaced entries */ }
    }
  }
  return items.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt)).slice(0, 200)
}

// Stream only into a new private file. A failed upload removes only its own temporary file.
export async function importArchive(input, root, maxBytes) {
  await mkdir(root, { recursive: true, mode: 0o700 })
  await realDirectory(root)
  const name = 'import-' + randomUUID() + '.ogb'
  const file = join(root, name)
  const handle = await open(file, 'wx', 0o600)
  await handle.close()
  let bytes = 0
  let prefix = Buffer.alloc(0)
  try {
    const limit = new Transform({ transform(chunk, _encoding, callback) {
      bytes += chunk.length
      if (prefix.length < 8) {
        prefix = Buffer.concat([prefix, chunk.subarray(0, 8 - prefix.length)])
        if (prefix.length === 8 && prefix.toString() !== 'OFFGRIDB') return callback(new Error('Not an OFFGRID encrypted archive'))
      }
      callback(bytes > maxBytes ? new Error('Archive exceeds the import size limit') : null, chunk)
    } })
    await pipeline(input, limit, createWriteStream(file, { flags: 'r+', mode: 0o600 }))
    if (bytes < 128) throw new Error('Archive is incomplete')
    return { name, bytes }
  } catch (error) {
    await unlink(file).catch(() => {})
    throw error
  }
}
