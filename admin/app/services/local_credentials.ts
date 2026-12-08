import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { closeSync, fsyncSync, lstatSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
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

function withCredentialLock<T>(callback: () => T) {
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
    return lock.transaction(callback).immediate()
  } finally {
    lock.close()
  }
}

function publish(filename: string, value: string) {
  const temporary = `${filename}.pending`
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
}

function alreadyExists() {
  return Object.assign(new Error('Credential already exists'), { code: 'EEXIST' })
}

function writeOnce(filename: string, value: string) {
  withCredentialLock(() => {
    if (lstatSync(filename, { throwIfNoEntry: false })) throw alreadyExists()
    publish(filename, value)
  })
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

const administratorFile = join(paths.config, 'administrator')
const passwordPattern = /^[a-f0-9]{64}:[a-f0-9]{128}$/

type AccessSettings = {
  authEnabled: boolean
  passwordHash: string | null
  lanEnabled: boolean | null
  unauthenticatedLanConfirmed: boolean
  revision: string
}

export class AccessSettingsError extends Error {}

export async function readAccessSettings(): Promise<AccessSettings> {
  let value: string | null
  try {
    value = await readPrivateFile(administratorFile)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    value = null
  }
  if (value === null || passwordPattern.test(value)) {
    return {
      authEnabled: value !== null,
      passwordHash: value,
      lanEnabled: null,
      unauthenticatedLanConfirmed: false,
      revision: value === null ? 'initial' : 'legacy',
    }
  }
  const settings = JSON.parse(value) as AccessSettings | null
  if (
    !settings || typeof settings.authEnabled !== 'boolean' ||
    (settings.passwordHash !== null && !passwordPattern.test(settings.passwordHash)) ||
    (settings.authEnabled && !settings.passwordHash) ||
    (settings.lanEnabled !== null && typeof settings.lanEnabled !== 'boolean') ||
    typeof settings.unauthenticatedLanConfirmed !== 'boolean' ||
    !/^[a-f0-9]{32}$/.test(settings.revision)
  ) {
    throw new Error('Invalid administrator access settings')
  }
  return settings
}

export async function readAdministrator() {
  return (await readAccessSettings()).passwordHash
}

async function hashPassword(password: string) {
  if (password.length < 12 || Buffer.byteLength(password) > 256) {
    throw new AccessSettingsError('Use a password with at least 12 characters and at most 256 bytes.')
  }
  const salt = randomBytes(32).toString('hex')
  const hash = (await derive(password, salt)).toString('hex')
  return `${salt}:${hash}`
}

export async function createAdministrator(password: string) {
  await initializeRuntimeDirectories()
  const passwordHash = await hashPassword(password)
  const current = await readAccessSettings()
  if (current.passwordHash) throw alreadyExists()
  saveAccessSettings(current, {
    ...current, authEnabled: true, passwordHash, unauthenticatedLanConfirmed: false,
  })
}

function saveAccessSettings(current: AccessSettings, updated: AccessSettings) {
  return withCredentialLock(() => {
    const stat = lstatSync(administratorFile, { throwIfNoEntry: false })
    const contents = stat ? readFileSync(administratorFile, 'utf8').trim() : null
    const revision = contents === null
      ? 'initial'
      : passwordPattern.test(contents) ? 'legacy' : JSON.parse(contents).revision
    if (revision !== current.revision) throw new AccessSettingsError('Access settings changed. Reload and try again.')
    const next = { ...updated, revision: randomBytes(16).toString('hex') }
    publish(administratorFile, JSON.stringify(next))
    return next
  })
}

export async function updateAccessSettings(
  current: AccessSettings,
  update: { authEnabled: boolean; lanEnabled: boolean; confirmed: boolean; password?: string | null },
  activeLan: boolean
) {
  if (!update.authEnabled && (
    (update.lanEnabled && (current.authEnabled || !current.unauthenticatedLanConfirmed)) ||
    (current.authEnabled && activeLan)
  ) && !update.confirmed) {
    throw new AccessSettingsError('Confirm that devices with network access can manage this server without a password.')
  }
  const passwordHash = typeof update.password === 'string'
    ? await hashPassword(update.password)
    : update.password === null ? null : current.passwordHash
  if (update.authEnabled && !passwordHash) {
    throw new AccessSettingsError('Set an administrator password before enabling authentication.')
  }
  return saveAccessSettings(current, {
    authEnabled: update.authEnabled,
    passwordHash,
    lanEnabled: update.lanEnabled,
    unauthenticatedLanConfirmed: !update.authEnabled && update.lanEnabled,
    revision: current.revision,
  })
}

export async function verifyAdministrator(password: unknown, credential?: string | null) {
  if (typeof password !== 'string' || Buffer.byteLength(password) > 256) return false
  const stored = credential === undefined ? await readAdministrator() : credential
  if (!stored) return false
  const [salt, expected] = stored.split(':')
  return timingSafeEqual(await derive(password, salt), Buffer.from(expected, 'hex'))
}
