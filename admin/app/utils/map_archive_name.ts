export class MapArchiveError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
  }
}

export function validateMapArchiveName(name: string) {
  if (!name.endsWith('.pmtiles') || Buffer.byteLength(name) > 255 ||
    name.startsWith('.') || name !== name.trim() || /[\\/\x00-\x1f]/.test(name)) {
    throw new MapArchiveError('Choose a valid PMTiles archive filename.', 400)
  }
  return name
}

// Adonis supplies the encoded route parameter on this route. Decode once,
// then validate the decoded filename, including encoded path separators.
export function decodeMapArchiveParam(encoded: string) {
  let name: string
  try { name = decodeURIComponent(encoded) }
  catch { throw new MapArchiveError('The archive filename has invalid encoding.', 400) }
  return validateMapArchiveName(name)
}
import { lstat, realpath, unlink } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'


export async function deleteAuthorizedMapArchive(mapStorage: string, file: string) {
  const name = validateMapArchiveName(file)
  const directory = resolve(mapStorage, 'pmtiles')
  const target = resolve(directory, name)
  if (!target.startsWith(directory + sep)) throw new MapArchiveError('Invalid archive path.', 400)
  try {
    const root = await realpath(mapStorage)
    if (await realpath(directory) !== join(root, 'pmtiles')) {
      throw new MapArchiveError('Map storage resolves outside the authorized directory.', 403)
    }
    const info = await lstat(target)
    if (!info.isFile() || info.isSymbolicLink()) throw new MapArchiveError('The archive is not a regular file in map storage.', 403)
    await unlink(target)
  } catch (error) {
    if (error instanceof MapArchiveError) throw error
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') throw new MapArchiveError('This archive no longer exists. Refresh the map list.', 404)
    if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') {
      throw new MapArchiveError('Map storage is read-only or access was denied. Check storage permissions and try again.', 403)
    }
    throw error
  }
}
