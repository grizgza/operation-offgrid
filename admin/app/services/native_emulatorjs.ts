import { createHash } from 'node:crypto'
import { createReadStream, lstatSync, readFileSync, renameSync, unlinkSync } from 'node:fs'
import { lstat, mkdir, mkdtemp, open, readdir, realpath, rm, stat } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, sep } from 'node:path'
import { execFile as execFileCallback } from 'node:child_process'
import { promisify } from 'node:util'
import Database from 'better-sqlite3'
import { paths } from '#config/runtime'
import { nativeCopyparty } from '#services/native_copyparty_service'
import { storageLocations } from '#services/storage_locations'
import { doResumableDownload } from '../utils/downloads.js'

const execFile = promisify(execFileCallback)
const MiB = 1024 ** 2
const archiveLimit = 400 * MiB
const installedLimit = 550 * MiB
const maximumFiles = 1000
const segmentPattern = /^[A-Za-z0-9._ -]{1,180}$/
const releaseDirectory = /^release-[A-Za-z0-9]{6}$/
const emulatorJSArchive = {
  version: '4.2.3',
  sha256: '07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b',
  url: 'https://cdn.emulatorjs.org/releases/4.2.3.7z',
}

export const emulatorJSRelease = emulatorJSArchive
export const emulatorJSCores = {
  nes: ['nes', 'fds', 'unif', 'unf'],
  snes: ['smc', 'sfc', 'swc', 'fig', 'bs', 'st'],
  segaMD: ['md', 'mdx', 'smd', 'gen', 'sms', 'gg', 'sg', '68k', 'sgd', 'bin', 'cue', 'iso', 'chd', 'm3u'],
  gb: ['gb', 'gbc', 'dmg'],
  gba: ['gba'],
} as const

type Installation = { version: string; directory: string; archiveSha256: string }
type Rom = { path: string; name: string; size: number; core: string; extension: string; locationId: string; locationLabel: string }

export class EmulatorJSError extends Error {}

function inside(parent: string, candidate: string) {
  const rel = relative(parent, candidate)
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))
}

async function hashFile(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

function coreForExtension(extension: string): string | null {
  const ext = extension.toLowerCase().replace(/^\./, '')
  for (const [core, extensions] of Object.entries(emulatorJSCores)) {
    if ((extensions as readonly string[]).includes(ext)) return core
  }
  // .bin is ambiguous; let users select a supported system in the player.
  return ext === 'bin' ? 'segaMD' : null
}

export class NativeEmulatorJS {
  private readonly current: string
  private changing: Promise<unknown> | null = null
  private operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }

  constructor(
    private readonly root = join(paths.data, 'emulatorjs'),
    private readonly release = emulatorJSArchive,
    private readonly download = doResumableDownload,
    private readonly extractor = 'bsdtar'
  ) {
    this.current = join(root, 'current.json')
  }

  private readInstallation(): Installation | null {
    let record: Installation
    try { record = JSON.parse(readFileSync(this.current, 'utf8')) as Installation }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error }
    if (!record || record.version !== this.release.version || !releaseDirectory.test(record.directory) || record.archiveSha256 !== this.release.sha256) {
      throw new EmulatorJSError('The EmulatorJS installation record is invalid. Reinstall the verified release.')
    }
    const entry = lstatSync(join(this.root, record.directory, 'data', 'loader.js'), { throwIfNoEntry: false })
    return entry?.isFile() && !entry.isSymbolicLink() ? record : null
  }

  installation() { return this.readInstallation() }

  async info() {
    const install = this.installation()
    const fileSharing = await nativeCopyparty.status()
    const romDirectories = await storageLocations.directories('roms')
    return {
      version: install?.version ?? null,
      availableVersion: this.release.version,
      sha256: this.release.sha256,
      releaseUrl: this.release.url,
      openUrl: install ? '/retro-gaming' : null,
      storagePath: romDirectories.map((directory) => directory.path).join(', '),
      fileSharingInstalled: fileSharing.installed,
      fileSharingStatus: fileSharing.status,
      operation: this.operation,
    }
  }

  install(upload?: string) {
    return this.mutate(async () => {
      await this.stage(upload)
      this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
      return this.info()
    })
  }

  private async stage(upload?: string) {
    await mkdir(this.root, { recursive: true, mode: 0o700 })
    const stage = await mkdtemp(join(this.root, 'stage-'))
    try {
      this.operation = { phase: upload ? 'checking imported archive' : 'downloading official runtime', downloadedBytes: 0, totalBytes: 0 }
      const archive = upload ?? await this.download({
        url: this.release.url,
        filepath: join(stage, 'emulatorjs.7z'),
        maxBytes: archiveLimit,
        sha256: this.release.sha256,
        timeout: 30_000,
        allowedMimeTypes: ['application/octet-stream', 'application/x-7z-compressed'],
        signal: AbortSignal.timeout(15 * 60_000),
        onProgress: ({ downloadedBytes, totalBytes }) => {
          this.operation = { phase: 'downloading official runtime', downloadedBytes, totalBytes }
        },
      })
      const info = await stat(archive)
      if (!info.isFile() || info.size <= 0 || info.size > archiveLimit) throw new EmulatorJSError('Choose the official EmulatorJS 7z archive up to 400 MiB.')
      if (await hashFile(archive) !== this.release.sha256) throw new EmulatorJSError(`Archive SHA-256 does not match official EmulatorJS ${this.release.version}.`)

      // Accept only the pinned upstream archive. Validate the complete inventory before extraction.
      let inventory: string[]
      try {
        const result = await execFile(this.extractor, ['-tf', archive], { maxBuffer: 4 * MiB, timeout: 120_000 })
        inventory = result.stdout.split(/\r?\n/).filter(Boolean)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          throw new EmulatorJSError('A 7z extractor is required. Install the Termux libarchive package (bsdtar), then retry.')
        }
        throw new EmulatorJSError('The official EmulatorJS archive could not be read as a 7z file.')
      }
      if (inventory.length === 0 || inventory.length > maximumFiles || inventory.some((name) => {
        const normalized = name.replace(/\/$/, '')
        const segments = normalized.split('/')
        return name.startsWith('/') || name.includes('\\') || segments.some((part) => part === '.' || part === '..' || !segmentPattern.test(part))
      })) throw new EmulatorJSError('The EmulatorJS archive contains an unsafe or unexpected path.')

      this.operation = { phase: 'verifying release checksum and inventory', downloadedBytes: info.size, totalBytes: info.size }
      const tree = join(stage, 'release-tree')
      await mkdir(tree, { mode: 0o700 })
      this.operation = { phase: 'extracting local runtime', downloadedBytes: info.size, totalBytes: info.size }
      await execFile(this.extractor, ['-x', '-f', archive, '-C', tree, '--no-same-owner', '--no-same-permissions'], {
        maxBuffer: MiB, timeout: 10 * 60_000,
      }).catch((error) => {
        throw new EmulatorJSError(`The verified EmulatorJS archive could not be extracted${error instanceof Error ? `: ${error.message}` : ''}`)
      })

      let files = 0
      let expandedBytes = 0
      const visit = async (directory: string): Promise<void> => {
        for (const entry of await readdir(directory, { withFileTypes: true })) {
          files++
          if (files > maximumFiles) throw new EmulatorJSError('EmulatorJS contains too many files.')
          const path = join(directory, entry.name)
          const metadata = await lstat(path)
          if (metadata.isSymbolicLink() || (!metadata.isDirectory() && !metadata.isFile())) throw new EmulatorJSError('EmulatorJS contains an unsafe filesystem entry.')
          if (metadata.isDirectory()) await visit(path)
          else {
            expandedBytes += metadata.size
            if (expandedBytes > installedLimit) throw new EmulatorJSError('The EmulatorJS distribution exceeds the 550 MiB extraction limit.')
          }
        }
      }
      await visit(tree)

      const required = ['data/loader.js', 'data/emulator.min.js', 'data/emulator.min.css', 'data/cores/cores.json', 'LICENSE']
      for (const relativePath of required) {
        const metadata = await stat(join(tree, relativePath)).catch(() => null)
        if (!metadata?.isFile() || metadata.size === 0) throw new EmulatorJSError(`The EmulatorJS distribution is incomplete (${relativePath} missing).`)
      }
      await this.disableOnlineUpdateCheck(join(tree, 'data', 'emulator.min.js'))

      const directory = `release-${createHash('sha256').update(`${this.release.version}:${this.release.sha256}`).digest('hex').slice(0, 6)}`
      const pending = join(stage, 'current.json')
      const licenseDir = join(tree, 'data')
      await writeSmallFile(join(licenseDir, 'NOMAD-LICENSE-AND-VERSION.txt'), `EmulatorJS ${this.release.version}\nOfficial archive SHA-256: ${this.release.sha256}\nUpstream license and notices are in ../LICENSE and the bundled core metadata.\nThe N.O.M.A.D. release suppresses the upstream CDN version-check call in data/emulator.min.js.\n`)
      const record: Installation = { version: this.release.version, directory, archiveSha256: this.release.sha256 }
      await writeSmallFile(pending, `${JSON.stringify(record)}\n`)
      this.operation = { phase: 'activating verified runtime', downloadedBytes: info.size, totalBytes: info.size }
      const lock = new Database(join(this.root, 'install-lock.sqlite'), { timeout: 5000 })
      let previous: Installation | null
      try {
        previous = lock.transaction(() => {
          const active = this.readInstallation()
          const destination = join(this.root, directory)
          if (destination !== tree) {
            if (active?.directory === directory) requireRename(tree, join(stage, 'release-replaced'))
            else requireRename(tree, destination)
          }
          try { requireRename(pending, this.current) }
          catch (error) {
            if (active?.directory === directory) requireRename(join(stage, 'release-replaced'), tree)
            else if (destination !== tree) requireRename(destination, tree)
            throw error
          }
          return active
        }).immediate()
      } finally { lock.close() }
      if (previous && previous.directory !== directory) {
        await rm(join(this.root, previous.directory), { recursive: true, force: true }).catch((error) => {
          console.warn('Could not remove the inactive EmulatorJS runtime:', error instanceof Error ? error.message : error)
        })
      }
    } finally {
      await rm(stage, { recursive: true, force: true }).catch(() => undefined)
    }
    this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
  }

  private async disableOnlineUpdateCheck(path: string) {
    const file = await open(path, 'r+')
    try {
      const data = await file.readFile('utf8')
      const call = '&&this.checkForUpdates()'
      const count = data.split(call).length - 1
      if (count !== 1) throw new EmulatorJSError('The pinned EmulatorJS update-check hook changed; refusing an unreviewed patch.')
      await file.truncate(0)
      await file.write(data.replace(call, '&&void 0'), 0, 'utf8')
      await file.sync()
    } finally { await file.close() }
  }

  async remove() {
    return this.mutate(async () => {
      const active = this.readInstallation()
      this.operation = { phase: 'removing runtime', downloadedBytes: 0, totalBytes: 0 }
      if (active) {
        const lock = new Database(join(this.root, 'install-lock.sqlite'), { timeout: 5000 })
        try { lock.transaction(() => { const now = this.readInstallation(); if (now?.directory === active.directory) requireUnlink(this.current) }).immediate() }
        finally { lock.close() }
        await rm(join(this.root, active.directory), { recursive: true, force: true })
      }
      this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
      return this.info()
    })
  }

  async asset(directory: string, parts: string[]) {
    const active = this.installation()
    if (!active || active.directory !== directory || !parts.length || parts.some((part) => !segmentPattern.test(part) || part === '.' || part === '..')) return null
    const root = join(await realpath(this.root), directory)
    const file = join(root, ...parts)
    try {
      const canonical = await realpath(file)
      const metadata = await lstat(file)
      if (!inside(root, canonical) || !metadata.isFile() || metadata.isSymbolicLink()) return null
      return { file: canonical, size: metadata.size }
    } catch (error) { if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null; throw error }
  }

  async roms(): Promise<Rom[]> {
    const roots = await storageLocations.directories('roms')
    const result: Rom[] = []
    const walk = async (folder: string, rel: string, source: typeof roots[number]): Promise<void> => {
      for (const entry of await readdir(folder, { withFileTypes: true })) {
        if (result.length >= 500) return
        const path = join(folder, entry.name)
        const metadata = await lstat(path)
        if (metadata.isSymbolicLink()) continue
        if (metadata.isDirectory()) {
          await walk(path, rel ? `${rel}/${entry.name}` : entry.name, source)
        } else if (metadata.isFile()) {
          const core = coreForExtension(extname(entry.name))
          if (core && metadata.size > 0) result.push({ path: rel ? `${rel}/${entry.name}` : entry.name, name: entry.name, size: metadata.size, core, extension: extname(entry.name).slice(1).toUpperCase(), locationId: source.locationId, locationLabel: source.label })
        }
      }
    }
    for (const source of roots) {
      const root = await realpath(source.path).catch(() => null)
      if (!root) continue
      await walk(root, '', source).catch(() => undefined)
    }
    return result.sort((a, b) => a.path.localeCompare(b.path) || a.locationId.localeCompare(b.locationId))
  }

  async romFile(relativePath: string, locationId = 'internal-shared') {
    if (!relativePath || relativePath.includes('\0') || relativePath.includes('\\') || isAbsolute(relativePath)) return null
    const parts = relativePath.split('/')
    if (parts.some((part) => !segmentPattern.test(part) || part === '.' || part === '..')) return null
    const source = (await storageLocations.directories('roms')).find((directory) => directory.locationId === locationId)
    if (!source) return null
    const root = await realpath(source.path).catch(() => null)
    if (!root) return null
    const file = join(root, ...parts)
    try {
      const canonical = await realpath(file)
      const metadata = await lstat(file)
      if (!inside(root, canonical) || !metadata.isFile() || metadata.isSymbolicLink() || metadata.size === 0 || !coreForExtension(extname(file))) return null
      return { file: canonical, size: metadata.size, name: basename(file) }
    } catch (error) { if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null; throw error }
  }

  private async mutate<T>(operation: () => Promise<T>): Promise<T> {
    if (this.changing) throw new EmulatorJSError('An EmulatorJS operation is already in progress.')
    const task = operation()
    this.changing = task
    try { return await task } finally {
      if (this.changing === task) this.changing = null
      if (this.operation.phase !== 'idle') this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
    }
  }
}

async function writeSmallFile(path: string, contents: string) {
  const file = await open(path, 'w', 0o600)
  try { await file.writeFile(contents); await file.sync() } finally { await file.close() }
}

function requireRename(from: string, to: string) {
  renameSync(from, to)
}

function requireUnlink(path: string) {
  unlinkSync(path)
}

export const nativeEmulatorJS = new NativeEmulatorJS()
