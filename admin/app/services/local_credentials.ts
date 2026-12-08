import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { closeSync, fsyncSync, lstatSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { lstat, readFile } from 'node:fs/promises'
import Database from 'better-sqlite3'
import { join } from 'node:path'
import { initializeRuntimeDirectories, paths } from '#config/runtime'

function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => error ? reject(error) : resolve(key))
  })
}

async function readPrivateFile(filename: string) {
  const stat = await lstat(filename)
  if (!stat.isFile() || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) {
    throw new Error(`Expected a private regular file (mode 600): ${filename}`)
  }
  return (await readFile(filename, 'utf8')).trim()
}

function createPrivateFile(filename: string) {
  return openSync(filename, 'wx', 0o600)
}

function writeOnce(filename: string, value: string) {
  const lockPath = join(paths.config, 'credential-lock.sqlite')
  try {
    closeSync(createPrivateFile(lockPath))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  const lockFile = lstatSync(lockPath)
  if (!lockFile.isFile() || (process.platform !== 'win32' && (lockFile.mode & 0o077) !== 0)) {
    throw new Error(`Expected a private regular file (mode 600): ${lockPath}`)
  }

  // SQLite releases the writer reservation on process exit. Keep this short
  // section synchronous so another caller in this process cannot block it.
  const lock = new Database(lockPath, { fileMustExist: true, timeout: 5000 })
  try {
    lock.transaction(() => {
      if (lstatSync(filename, { throwIfNoEntry: false })) {
        throw Object.assign(new Error(`Credential already exists: ${filename}`), { code: 'EEXIST' })
      }
      const temporary = `${filename}.pending`
      // Only the reservation holder may discard a previous interrupted write.
      rmSync(temporary, { force: true })
      const fd = createPrivateFile(temporary)
      try {
        try {
          writeFileSync(fd, value + '\n')
          fsyncSync(fd)
        } finally {
          closeSync(fd)
        }
        renameSync(temporary, filename)
      } finally {
        rmSync(temporary, { force: true })
      }
    }).immediate()
  } finally {
    lock.close()
  }
}

export async function loadAppKey(configured?: string) {
  await initializeRuntimeDirectories()
  const filename = join(paths.config, 'app-key')
  try {
    const existing = await readPrivateFile(filename)
    if (existing.length < 32 || (configured && existing !== configured)) {
      throw new Error('APP_KEY does not match the persisted key or is shorter than 32 characters')
    }
    return existing
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  if (configured && (configured.length < 32 || configured === 'some_random_key')) {
    throw new Error('APP_KEY must be at least 32 characters. Remove sample keys to generate one.')
  }
  try {
    writeOnce(filename, configured || randomBytes(32).toString('hex'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  return loadAppKey(configured)
}

export async function readAdministrator() {
  try {
    const value = await readPrivateFile(join(paths.config, 'administrator'))
    if (!/^[a-f0-9]{64}:[a-f0-9]{128}$/.test(value)) {
      throw new Error('Invalid administrator credential file')
    }
    return value
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function createAdministrator(password: string) {
  if (password.length < 12 || Buffer.byteLength(password) > 256) {
    throw new Error('Use a password with at least 12 characters and at most 256 bytes.')
  }
  await initializeRuntimeDirectories()
  const salt = randomBytes(32).toString('hex')
  const hash = (await derive(password, salt)).toString('hex')
  writeOnce(join(paths.config, 'administrator'), `${salt}:${hash}`)
}

export async function verifyAdministrator(password: unknown) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 256) return false
  const credential = await readAdministrator()
  if (!credential) return false
  const [salt, expected] = credential.split(':')
  return timingSafeEqual(await derive(password, salt), Buffer.from(expected, 'hex'))
}
