import { execFile as exec } from 'node:child_process'
import { constants } from 'node:fs'
import { access, lstat, mkdir, readFile, readdir, statfs } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { promisify } from 'node:util'
import { XMLParser } from 'fast-xml-parser'
import { applicationRoot, paths } from '#config/runtime'
import { isValidZimFile } from '../utils/fs.js'

const execFile = promisify(exec)
const state = join(paths.root, 'run', 'kiwix')
const helper = join(applicationRoot, 'resources', 'native', 'kiwix.sh')
const prefix = process.env.PREFIX
export const supportsNativeKiwix = process.platform === 'android' && process.arch === 'arm64' && Boolean(prefix)
export const kiwixPort = Number(process.env.NOMAD_KIWIX_PORT ?? 8081)
type Action = 'install' | 'update' | 'status' | 'version' | 'start' | 'stop' | 'restart' | 'refresh' | 'logs' | 'resources' | 'import' | 'remove'

export async function runKiwix(action: Action, extra: string[] = []) {
  if (!supportsNativeKiwix || !prefix) throw new Error('Kiwix requires native ARM64 Termux')
  if (!Number.isInteger(kiwixPort) || kiwixPort < 1024 || kiwixPort > 65535) {
    throw new Error('NOMAD_KIWIX_PORT must be an integer from 1024 to 65535')
  }
  const bin = join(prefix, 'bin')
  for (const tool of ['bash', 'flock', 'curl', 'apt-get']) await access(join(bin, tool), constants.X_OK)
  await mkdir(state, { recursive: true, mode: 0o700 })
  await mkdir(paths.zim, { recursive: true, mode: 0o700 })
  const packageAction = action === 'install' || action === 'update'
  const { stdout } = await execFile(join(bin, 'flock'), [
    '-w', packageAction ? '5' : '2', '--close', join(state, 'lock'), join(bin, 'bash'), helper,
    action, state, paths.zim, String(kiwixPort), prefix, ...extra,
  ], { timeout: packageAction ? 180_000 : 25_000, maxBuffer: 1024 * 1024 })
  return stdout.trim()
}

export async function kiwixStatus() {
  if (!supportsNativeKiwix) return 'unsupported'
  try { return await runKiwix('status') } catch { return 'failed' }
}

export async function refreshKiwixIfInstalled() {
  if (!supportsNativeKiwix) return
  if ((await kiwixStatus()) !== 'not-installed') await runKiwix('refresh')
}

export async function kiwixContent() {
  const files = await readdir(paths.zim, { withFileTypes: true })
  const fs = await statfs(paths.zim)
  let metadata: Record<string, unknown>[] = []
  try {
    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '' })
    const library = parser.parse(await readFile(join(state, 'library.xml'), 'utf8')).library
    metadata = library?.book ? [library.book].flat() : []
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  return {
    freeBytes: fs.bavail * fs.bsize,
    files: await Promise.all(files.filter((file) => file.isFile() && file.name.endsWith('.zim')).map(async (file) => {
      const book = metadata.find((entry) => typeof entry.path === 'string' && basename(entry.path) === file.name)
      return { name: file.name, bytes: (await lstat(join(paths.zim, file.name))).size, title: book?.title }
    })),
  }
}

function validateArchiveName(name: string) {
  if (!/^[\w][\w. -]{0,240}\.zim$/i.test(name)) throw new Error('Invalid ZIM filename')
}

export async function importKiwixArchive(source: string, name: string) {
  if (!(await isValidZimFile(source))) throw new Error('File does not have a valid ZIM header')
  validateArchiveName(name)
  const fs = await statfs(paths.zim)
  if ((await lstat(source)).size > fs.bavail * fs.bsize) throw new Error('Insufficient storage for this ZIM')
  await runKiwix('import', [source, name])
}

export async function removeKiwixArchive(name: string) {
  validateArchiveName(name)
  await runKiwix('remove', [name])
}
