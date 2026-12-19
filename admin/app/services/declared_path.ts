import { lstat, realpath } from 'node:fs/promises'
import { basename, dirname, resolve } from 'node:path'

/** Resolve an existing protected path, or its absent tail from the nearest real ancestor. */
export async function resolveDeclaredPath(path: string) {
  let candidate = resolve(path)
  const missing: string[] = []
  while (true) {
    try {
      const canonicalAncestor = await realpath(candidate)
      return resolve(canonicalAncestor, ...missing)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT') throw error
      const info = await lstat(candidate).catch((statError: NodeJS.ErrnoException) => {
        if (statError.code === 'ENOENT') return null
        throw statError
      })
      if (info?.isSymbolicLink()) throw new Error('Protected path contains a dangling symlink.')
      if (info) throw error
      const parent = dirname(candidate)
      if (parent === candidate) throw error
      missing.unshift(basename(candidate))
      candidate = parent
    }
  }
}
