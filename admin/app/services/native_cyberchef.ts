import { createHash } from 'node:crypto'
import { createWriteStream, lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, open, readFile, realpath, rm, stat } from 'node:fs/promises'
import { basename, join, sep } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import Database from 'better-sqlite3'
import JSZip from 'jszip'
import { applicationRoot, paths } from '#config/runtime'
import { doResumableDownload } from '../utils/downloads.js'

const MiB = 1024 ** 2
const archiveLimit = 100 * MiB
const unpackedLimit = 128 * MiB
const safeSegment = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const releaseDirectory = /^release-[A-Za-z0-9]{6}$/
const versionPattern = /^\d+\.\d+\.\d+$/

export const cyberChefRelease = {
  version: '11.7.0',
  sha256: '8860c4eea8b35e6a1d2ab1ad34a207494787fdce4141f7b60b8b3837fb3a7acd',
  url: 'https://github.com/gchq/CyberChef/releases/download/v11.7.0/CyberChef_2380912b8dc8bff57db7bee5826f03ce1ea9cbba.zip',
}

type Release = typeof cyberChefRelease
type Installation = { version: string; directory: string; inlineScripts: string[] }

export class CyberChefError extends Error {}

export async function extractCyberChefArchive(bytes: Buffer, destination: string, version: string) {
  const zip = await JSZip.loadAsync(bytes)
  const entries = Object.values(zip.files)
  if (entries.length === 0 || entries.length > 512) throw new CyberChefError('Invalid CyberChef archive inventory')

  let expanded = 0
  for (const entry of entries) {
    const relative = entry.dir ? entry.name.replace(/\/$/, '') : entry.name
    const segments = relative.split('/')
    const mode = typeof entry.unixPermissions === 'string'
      ? Number.parseInt(entry.unixPermissions, 8) : entry.unixPermissions ?? 0
    const type = mode & 0o170000
    if (
      segments.some((segment) => !safeSegment.test(segment)) ||
      (entry.unsafeOriginalName !== undefined && entry.unsafeOriginalName !== entry.name) ||
      (type !== 0 && type !== (entry.dir ? 0o040000 : 0o100000))
    ) {
      throw new CyberChefError('Unsafe path or file type in CyberChef archive')
    }

    const target = join(destination, ...segments)
    if (entry.dir) {
      await mkdir(target, { recursive: true, mode: 0o700 })
      continue
    }
    await mkdir(join(destination, ...segments.slice(0, -1)), { recursive: true, mode: 0o700 })
    await pipeline(entry.nodeStream(), new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        expanded += chunk.length
        if (expanded > unpackedLimit) return callback(new CyberChefError('CyberChef archive exceeds the extraction limit'))
        callback(null, chunk)
      },
    }), createWriteStream(target, { flags: 'wx', mode: 0o600 }))
  }

  const index = `CyberChef_v${version}.html`
  const required = [index, 'assets/main.js', 'assets/main.css']
  for (const relative of required) {
    const info = await stat(join(destination, relative)).catch(() => null)
    if (!info?.isFile() || info.size === 0) throw new CyberChefError('CyberChef distribution is incomplete')
  }
  const html = await readFile(join(destination, index), 'utf8')
  if (!/<title>CyberChef<\/title>/i.test(html)) throw new CyberChefError('Invalid CyberChef entry point')

  // Allow the verified release's inline boot scripts without enabling arbitrary inline JavaScript.
  const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, attributes, content]) => content && !/\bsrc\s*=/i.test(attributes))
    .map(([, , content]) => createHash('sha256').update(content.replace(/\r\n?/g, '\n')).digest('base64'))
  if (inlineScripts.length > 8) throw new CyberChefError('Unexpected scripts in the CyberChef entry point')
  return inlineScripts
}

export class NativeCyberChef {
  private readonly current: string
  private changing = false

  constructor(
    private readonly root: string,
    private readonly release: Release = cyberChefRelease,
  ) {
    this.current = join(root, 'current.json')
  }

  private readInstallationRecord(): Installation | null {
    let state: Installation
    try {
      state = JSON.parse(readFileSync(this.current, 'utf8')) as Installation
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
    if (!state || typeof state.version !== 'string' || !versionPattern.test(state.version) ||
      typeof state.directory !== 'string' || !releaseDirectory.test(state.directory) ||
      !Array.isArray(state.inlineScripts) || state.inlineScripts.length > 8 ||
      !state.inlineScripts.every((hash) => typeof hash === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(hash))) {
      throw new Error('Invalid CyberChef installation record')
    }
    return state
  }

  installation(): Installation | null {
    const state = this.readInstallationRecord()
    return state && lstatSync(join(this.root, state.directory, `CyberChef_v${state.version}.html`), {
      throwIfNoEntry: false,
    })?.isFile() ? state : null
  }

  info() {
    const installation = this.installation()
    return {
      version: installation?.version ?? null,
      availableVersion: this.release.version,
      releaseUrl: this.release.url,
      openUrl: installation ? '/cyberchef' : null,
    }
  }

  install(upload?: string) {
    return this.mutate(() => this.stageInstallation(upload))
  }

  private async stageInstallation(upload?: string) {
    await mkdir(this.root, { recursive: true, mode: 0o700 })
    const stage = await mkdtemp(join(this.root, 'stage-'))
    try {
      const tree = await mkdtemp(join(stage, 'release-'))
      const source = upload ?? await doResumableDownload({
        url: this.release.url,
        filepath: join(stage, 'archive.zip'),
        maxBytes: archiveLimit,
        sha256: this.release.sha256,
        timeout: 30_000,
        allowedMimeTypes: ['application/octet-stream', 'application/zip'],
        signal: AbortSignal.timeout(120_000),
      })
      const file = await open(source, 'r')
      let bytes: Buffer
      try {
        const { size } = await file.stat()
        if (size > archiveLimit) throw new CyberChefError('Choose a CyberChef ZIP archive up to 100 MiB')
        bytes = Buffer.alloc(size)
        for (let position = 0; position < size;) {
          const { bytesRead } = await file.read(bytes, position, size - position, position)
          if (bytesRead === 0) throw new CyberChefError('Could not read the complete CyberChef archive')
          position += bytesRead
        }
      } finally {
        await file.close()
      }
      if (createHash('sha256').update(bytes).digest('hex') !== this.release.sha256) {
        throw new CyberChefError(`Archive SHA-256 does not match the supported CyberChef ${this.release.version} release`)
      }

      const inlineScripts = await extractCyberChefArchive(bytes, tree, this.release.version)
      await copyFile(join(applicationRoot, 'resources/native/cyberchef/LICENSE.txt'), join(tree, 'LICENSE.txt'))
      const directory = basename(tree)
      const pending = join(stage, 'current.json')
      writeFileSync(pending, JSON.stringify({ directory, version: this.release.version, inlineScripts }), {
        mode: 0o600, flush: true,
      })
      const previous = this.withLock(() => {
        const active = this.readInstallationRecord()
        const destination = join(this.root, directory)
        renameSync(tree, destination)
        try {
          renameSync(pending, this.current)
        } catch (error) {
          renameSync(destination, tree)
          throw error
        }
        return active
      })
      if (previous) await this.cleanup(join(this.root, previous.directory))
    } finally {
      await this.cleanup(stage)
    }
    return this.info()
  }

  remove() {
    return this.mutate(async () => {
      await mkdir(this.root, { recursive: true, mode: 0o700 })
      const previous = this.withLock(() => {
        const active = this.readInstallationRecord()
        if (active) unlinkSync(this.current)
        return active
      })
      if (previous) await this.cleanup(join(this.root, previous.directory))
      return this.info()
    })
  }

  async asset(directory: string, parts: string[]) {
    const active = this.installation()
    if (!active || active.directory !== directory || !parts.length || parts.some((part) => !safeSegment.test(part))) {
      return null
    }
    try {
      const root = join(await realpath(this.root), directory)
      if (await realpath(root) !== root) return null
      const file = join(root, ...parts)
      if (await realpath(file) !== root + sep + parts.join(sep) || !(await stat(file)).isFile()) return null
      return { file, inlineScripts: active.inlineScripts }
    } catch (error) {
      if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null
      throw error
    }
  }

  private async mutate<T>(operation: () => Promise<T>): Promise<T> {
    if (this.changing) throw new CyberChefError('A CyberChef change is already in progress')
    this.changing = true
    try {
      return await operation()
    } finally {
      this.changing = false
    }
  }

  private withLock<T>(operation: () => T): T {
    const lock = new Database(join(this.root, 'install-lock.sqlite'), { timeout: 5000 })
    try {
      return lock.transaction(operation).immediate()
    } finally {
      lock.close()
    }
  }

  private async cleanup(path: string) {
    await rm(path, { recursive: true, force: true }).catch((error: NodeJS.ErrnoException) => {
      console.warn('Could not remove inactive CyberChef files:', error.code)
    })
  }
}

export const nativeCyberChef = new NativeCyberChef(join(paths.data, 'cyberchef'))
