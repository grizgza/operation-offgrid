import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, readFile, realpath, rename, rm, statfs, readdir } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { Transform, type Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { spawn } from 'node:child_process'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { HttpContext } from '@adonisjs/core/http'
import { applicationRoot, paths } from '#config/runtime'
import { readAccessSettings, verifyAdministrator } from '#services/local_credentials'
import { resolveDeclaredPath } from '#services/declared_path'
import { productionReviewArgs } from '#services/production_update_review'

const execFileAsync = promisify(execFile)
const PACKAGE_LIMIT = 512 * 1024 * 1024
const SPACE_RESERVE = 256 * 1024 * 1024
const AUTH_TTL_MS = 2 * 60 * 1000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const DIGEST = /^[a-f0-9]{64}$/i
const ACTIONS = new Set(['package-import', 'prepare', 'activate', 'cancel'])

type Runtime = {
  root: string
  id: string
  activeRelease: string
  descriptor: Record<string, any>
  marker: Record<string, any>
  mode: 'fixture-only' | 'android-test-only'
  trustedKey: string
  updater: string
}
type Scope = { operation: string; transactionId?: string; packageId?: string; digest?: string }

function sha(value: string | Buffer) { return createHash('sha256').update(value).digest('hex') }
function safeEqualHex(a: unknown, b: unknown) {
  if (typeof a !== 'string' || typeof b !== 'string' || !/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
}
function isInside(path: string, parent: string) {
  const rel = relative(parent, path)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}
function validRel(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !value.includes('\\') && !value.includes('\0') &&
    !value.startsWith('/') && value.split('/').every((part) => part && part !== '.' && part !== '..')
}
function serializable(value: unknown) { return `${JSON.stringify(value)}\n` }

async function checkPrivateDirectory(directory: string, root: string, create = false) {
  const target = resolve(directory)
  const boundary = resolve(root)
  if (!isInside(target, boundary)) throw new UpdateApiError(503, 'Private update storage is outside the eligible runtime.')
  const chain: string[] = []
  let current = target
  while (isInside(current, boundary)) {
    chain.push(current)
    if (current === boundary) break
    current = dirname(current)
  }
  if (chain.at(-1) !== boundary) throw new UpdateApiError(503, 'Private update storage has an invalid path boundary.')
  for (const path of chain.reverse()) {
    let info = await lstat(path).catch(() => null)
    if (!info && create) {
      try { await mkdir(path, { mode: 0o700 }) } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      }
      info = await lstat(path).catch(() => null)
    }
    if (!info) return false
    const canonical = await realpath(path).catch(() => '')
    if (!info.isDirectory() || info.isSymbolicLink() || (info.mode & 0o077) !== 0 || !canonical || !isInside(canonical, boundary)) {
      throw new UpdateApiError(503, 'Private update storage is missing or has unsafe permissions.')
    }
  }
  return true
}

async function ensurePrivateDirectory(directory: string, root: string) {
  await checkPrivateDirectory(directory, root, true)
}

async function regularJson(file: string) {
  const stat = await lstat(file)
  if (!stat.isFile() || stat.isSymbolicLink() || (stat.mode & 0o077) !== 0) throw new Error('Protected update metadata is missing or has unsafe permissions.')
  return JSON.parse(await readFile(file, 'utf8')) as Record<string, any>
}

async function writePrivate(file: string, data: unknown, root: string, exclusive = false) {
  await ensurePrivateDirectory(dirname(file), root)
  if (exclusive) {
    // Android/Termux denies hard links in its app-private filesystem. Create the
    // final, private name atomically with O_EXCL instead. Callers do not publish
    // the random challenge or dispatch ID until this write has been synced and
    // closed; a crash leaves an unusable record that fails closed on retry.
    let handle: Awaited<ReturnType<typeof open>> | undefined
    let created = false
    try {
      handle = await open(file, 'wx', 0o600)
      created = true
      await handle.writeFile(serializable(data))
      await handle.sync()
      await handle.close()
      handle = undefined
    } catch (error) {
      await handle?.close().catch(() => {})
      if (created) await rm(file, { force: true }).catch(() => {})
      throw error
    }
    return
  }
  const temp = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
  const handle = await open(temp, 'wx', 0o600)
  try { await handle.writeFile(serializable(data)); await handle.sync() } finally { await handle.close() }
  await rename(temp, file)
}

async function lock(root: string) {
  const file = join(root, 'update', 'authorizations', 'operation.lock')
  await mkdir(dirname(file), { recursive: true, mode: 0o700 })
  let handle
  try { handle = await open(file, 'wx', 0o600) } catch { throw new UpdateApiError(409, 'Another update authorization operation is in progress; stale locks require local review.') }
  await handle.writeFile(`${process.pid}\n${Date.now()}\n`)
  await handle.sync()
  return async () => { await handle?.close(); await rm(file, { force: true }) }
}

export class UpdateApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export class ApplicationUpdateBackendService {

  async runtime(): Promise<Runtime> {
    const rootInfo = await lstat(paths.root).catch(() => null)
    if (!rootInfo?.isDirectory() || rootInfo.isSymbolicLink() || (rootInfo.mode & 0o077) !== 0) throw new UpdateApiError(503, 'This installation is not an eligible isolated update runtime.')
    const root = await realpath(paths.root)
    if (root !== resolve(paths.root)) throw new UpdateApiError(503, 'Runtime path identity is ambiguous.')
    for (const path of ['update', 'update/transactions', 'update/incoming', 'update/browser-jobs', 'update/authorizations',
      'update/authorizations/challenges', 'update/authorizations/grants', 'update/authorizations/rate']) {
      await checkPrivateDirectory(join(root, path), root)
    }
    const descriptor = await regularJson(join(root, 'offgrid-runtime.json')).catch(() => null)
    const marker = await regularJson(join(root, '.offgrid-isolated-test.json')).catch(() => null)
    const runtimeIdValid = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{7,79}$/.test(value)
    if (!descriptor || !marker || descriptor.format !== 1 || marker.format !== 1 ||
      descriptor.runtimeId !== marker.runtimeId || !runtimeIdValid(descriptor.runtimeId) ||
      descriptor.canonicalRoot !== root || marker.canonicalRoot !== root ||
      descriptor.productionTargetingDisabled !== true || marker.productionTargetingDisabled !== true ||
      marker.mode !== 'isolated-android-test' && marker.mode !== 'fixture-only') {
      throw new UpdateApiError(503, 'Runtime markers do not positively identify an update-isolated target.')
    }
    const isTermux = Boolean(process.env.TERMUX_VERSION && process.env.PREFIX && process.arch === 'arm64')
    let mode: Runtime['mode']
    if (isTermux && marker.mode === 'isolated-android-test' && descriptor.isolatedAndroidTestOnly === true) {
      const prefix = await realpath(process.env.PREFIX || '').catch(() => '')
      if (!prefix || basename(prefix) !== 'usr' || basename(dirname(prefix)) !== 'files') {
        throw new UpdateApiError(503, 'Termux runtime prefix is unavailable or ambiguous.')
      }
      const home = await realpath(join(dirname(prefix), 'home')).catch(() => '')
      if (!home || dirname(root) !== home || !/^offgrid-update-6b3a-[a-z0-9-]+$/i.test(root.split(sep).at(-1) ?? '')) {
        throw new UpdateApiError(503, 'Android update target is outside the approved isolated runtime location.')
      }
      mode = 'android-test-only'
    } else if (process.env.NODE_ENV !== 'production' && marker.mode === 'fixture-only' && descriptor.fixtureOnly === true) {
      const temp = await realpath('/tmp').catch(() => '/tmp')
      if (!isInside(root, temp)) throw new UpdateApiError(503, 'Fixture update target must be under the test temporary directory.')
      mode = 'fixture-only'
    } else {
      throw new UpdateApiError(503, 'Legacy/source-based and unapproved runtimes cannot use browser updates.')
    }
    const protectedPaths = marker.protectedPaths
    if (mode === 'android-test-only' && (!Array.isArray(protectedPaths) || !protectedPaths.length)) {
      throw new UpdateApiError(503, 'Isolated runtime does not enumerate protected production paths.')
    }
    for (const path of protectedPaths ?? []) {
      if (typeof path !== 'string') throw new UpdateApiError(503, 'Protected path declaration is malformed.')
      let canonical: string
      try { canonical = await resolveDeclaredPath(path) } catch { throw new UpdateApiError(503, 'A declared protected production path cannot be resolved safely; the update target cannot be verified.') }
      if (isInside(root, canonical) || isInside(canonical, root)) throw new UpdateApiError(503, 'Isolated runtime overlaps a protected production path.')
    }
    if (!validRel(descriptor.activePointer)) throw new UpdateApiError(503, 'Runtime active release pointer is missing or unsafe.')
    const activePointer = join(root, descriptor.activePointer)
    const pointerInfo = await lstat(activePointer).catch(() => null)
    if (!pointerInfo?.isSymbolicLink()) throw new UpdateApiError(503, 'Runtime active release pointer is not a managed symlink.')
    const activeRelease = await realpath(activePointer).catch(() => '')
    const activeInfo = activeRelease ? await lstat(activeRelease).catch(() => null) : null
    if (!activeRelease || !activeInfo?.isDirectory() || !isInside(activeRelease, root) || activeRelease === root) {
      throw new UpdateApiError(503, 'Runtime active release resolves outside the isolated target.')
    }
    const keyName = descriptor.updateTrustPublicKey
    if (!validRel(keyName) || descriptor.updateTrustPurpose !== 'isolated-test-only') {
      throw new UpdateApiError(503, 'No isolated-test-only signing trust is configured for this runtime.')
    }
    const trustedKey = resolve(root, keyName)
    const keyInfo = await lstat(trustedKey).catch(() => null)
    if (!keyInfo?.isFile() || keyInfo.isSymbolicLink() || !isInside(await realpath(trustedKey), root)) {
      throw new UpdateApiError(503, 'Configured isolated signing public key is missing or unsafe.')
    }
    const updater = resolve(root, 'update/offgrid_update_prototype.py')
    const updaterInfo = await lstat(updater).catch(() => null)
    if (!updaterInfo?.isFile() || updaterInfo.isSymbolicLink() || !isInside(await realpath(updater), root)) {
      throw new UpdateApiError(503, 'Verified isolated staged updater is unavailable.')
    }
    return { root, id: descriptor.runtimeId, activeRelease, descriptor, marker, mode, trustedKey, updater }
  }

  private packagePath(runtime: Runtime, packageId: string) {
    if (!UUID.test(packageId)) throw new UpdateApiError(400, 'Invalid package identifier.')
    return join(runtime.root, 'update', 'incoming', `${packageId}.tar.gz`)
  }

  private async sessionFingerprint(request: HttpContext['request']) {
    const raw = request.header('cookie') ?? ''
    const items = raw.split(';').map((x) => x.trim()).filter((x) => x.startsWith('nomad-session='))
    if (items.length !== 1 || !items[0].slice('nomad-session='.length)) throw new UpdateApiError(401, 'A browser session is required for update authorization.')
    return sha(items[0].slice('nomad-session='.length))
  }

  async createChallenge(request: HttpContext['request'], scope: Scope) {
    const runtime = await this.runtime()
    if (!ACTIONS.has(scope.operation)) throw new UpdateApiError(400, 'Unsupported update authorization operation.')
    if (['activate', 'cancel'].includes(scope.operation)) {
      if (!UUID.test(scope.transactionId ?? '') || scope.packageId || scope.digest) throw new UpdateApiError(400, 'A transaction ID is required for this authorization scope.')
    } else if (scope.transactionId) throw new UpdateApiError(400, 'Unexpected transaction ID in package authorization scope.')
    if (scope.operation === 'prepare') {
      if (!UUID.test(scope.packageId ?? '') || !DIGEST.test(scope.digest ?? '')) throw new UpdateApiError(400, 'Preparation authorization must name the reviewed package and digest.')
    } else if (scope.packageId || scope.digest) throw new UpdateApiError(400, 'Unexpected package identity in this authorization scope.')
    const sessionHash = await this.sessionFingerprint(request)
    const now = Date.now()
    const rateRelease = await lock(runtime.root)
    try {
      const rateFile = join(runtime.root, 'update', 'authorizations', 'rate', `${sessionHash}.json`)
      const record = await regularJson(rateFile).catch(() => null)
      const current = record && now - record.start < 60_000 ? record : { start: now, count: 0 }
      if (current.count >= 3) throw new UpdateApiError(429, 'Too many update authorization challenges. Wait one minute and try again.')
      await writePrivate(rateFile, { start: current.start, count: current.count + 1 }, runtime.root)
    } finally { await rateRelease() }
    const id = randomBytes(16).toString('hex')
    const challenge = { format: 1, id, runtimeId: runtime.id, scope, sessionHash, createdAt: now, expiresAt: now + AUTH_TTL_MS, ownerCodeSalt: null, ownerCodeHash: null, ownerCodeIssuedAt: null, attempts: 0, consumed: false }
    await writePrivate(join(runtime.root, 'update', 'authorizations', 'challenges', `${id}.json`), challenge, runtime.root, true)
    const ownerScript = join(applicationRoot, 'resources/update/issue_browser_authorization.py')
    const scriptInfo = await lstat(ownerScript).catch(() => null)
    if (!scriptInfo?.isFile() || scriptInfo.isSymbolicLink() || await realpath(ownerScript) !== resolve(ownerScript)) {
      throw new UpdateApiError(503, 'Device-local owner authorization helper is unavailable in this isolated release.')
    }
    return { challengeId: id, expiresAt: new Date(challenge.expiresAt).toISOString(), operation: scope.operation,
      ownerCommand: `python '${ownerScript.replaceAll("'", "'\\''")}' --runtime '${runtime.root.replaceAll("'", "'\\''")}' --challenge ${id}` }
  }

  async issueGrant(ctx: HttpContext, input: { challengeId: string; confirmation: string; password?: string; ownerCode?: string }) {
    const runtime = await this.runtime()
    if (!/^[a-f0-9]{32}$/i.test(input.challengeId)) throw new UpdateApiError(400, 'Invalid challenge identifier.')
    const sessionHash = await this.sessionFingerprint(ctx.request)
    const release = await lock(runtime.root)
    try {
      const file = join(runtime.root, 'update', 'authorizations', 'challenges', `${input.challengeId}.json`)
      const challenge = await regularJson(file).catch(() => null)
      if (!challenge || challenge.runtimeId !== runtime.id || challenge.sessionHash !== sessionHash || challenge.consumed || challenge.expiresAt < Date.now()) {
        throw new UpdateApiError(401, 'Authorization challenge is missing, expired, consumed, or belongs to another session.')
      }
      const scope = challenge.scope as Scope
      const required = scope.operation === 'activate' ? `ACTIVATE ${scope.transactionId}` : scope.operation === 'cancel' ? `CANCEL ${scope.transactionId}` : scope.operation === 'prepare' ? 'PREPARE PACKAGE' : 'IMPORT PACKAGE'
      if (input.confirmation !== required) throw new UpdateApiError(400, 'Confirmation text does not match the requested update operation.')
      const settings = await readAccessSettings()
      let accepted = false
      if (settings.authEnabled) {
        const session = ctx.session.get('administrator')
        if (session !== settings.revision) throw new UpdateApiError(401, 'Administrator login is required.')
        if (!await this.allowPasswordAttempt(runtime, sessionHash)) throw new UpdateApiError(429, 'Too many update password attempts. Wait one minute and try again.')
        accepted = await verifyAdministrator(input.password, settings.passwordHash)
        await this.recordPasswordResult(runtime, sessionHash, accepted)
      } else {
        if (!challenge.ownerCodeSalt || !challenge.ownerCodeHash || !challenge.ownerCodeIssuedAt || challenge.ownerCodeIssuedAt + AUTH_TTL_MS < Date.now() || typeof input.ownerCode !== 'string') {
          throw new UpdateApiError(401, 'Run the device-local Termux authorization command, then enter its one-time code.')
        }
      const candidate = sha(`${challenge.ownerCodeSalt}:${input.ownerCode}`)
        const expected = Buffer.from(challenge.ownerCodeHash, 'hex'); const actual = Buffer.from(candidate, 'hex')
        accepted = expected.length === actual.length && timingSafeEqual(expected, actual)
      }
      if (!accepted) {
        challenge.attempts = (challenge.attempts ?? 0) + 1
        if (challenge.attempts >= 5) challenge.consumed = true
        await writePrivate(file, challenge, runtime.root)
        throw new UpdateApiError(401, 'Owner authorization was not accepted.')
      }
      challenge.consumed = true
      challenge.ownerCodeHash = null
      await writePrivate(file, challenge, runtime.root)
      const grantId = randomBytes(16).toString('hex')
      const token = randomBytes(32).toString('base64url')
      const expiresAt = Date.now() + AUTH_TTL_MS
      await writePrivate(join(runtime.root, 'update', 'authorizations', 'grants', `${grantId}.json`), {
        format: 1, grantId, tokenHash: sha(token), runtimeId: runtime.id, sessionHash, scope, createdAt: Date.now(), expiresAt, consumed: false,
      }, runtime.root, true)
      return { grantId, token, expiresAt: new Date(expiresAt).toISOString(), scope }
    } finally { await release() }
  }

  private async allowPasswordAttempt(runtime: Runtime, session: string) {
    const file = join(runtime.root, 'update', 'authorizations', 'rate', `${session}.json`)
    const old = await regularJson(file).catch(() => null)
    return !(old && Date.now() - old.passwordStart < 60_000 && old.passwordCount >= 5)
  }

  private async recordPasswordResult(runtime: Runtime, session: string, success: boolean) {
    const file = join(runtime.root, 'update', 'authorizations', 'rate', `${session}.json`)
    const now = Date.now()
    const old = await regularJson(file).catch(() => null)
    const current = old && now - old.start < 60_000 ? old : { start: now, count: 0 }
    const recentFailures = old && now - old.passwordStart < 60_000
    await writePrivate(file, { ...current, passwordStart: recentFailures ? old.passwordStart : now,
      passwordCount: success ? 0 : (recentFailures ? old.passwordCount : 0) + 1 }, runtime.root)
  }

  private async consumeGrant(runtime: Runtime, request: HttpContext['request'], grantHeader: string | undefined, scope: Scope) {
    const parts = (grantHeader ?? '').split('.')
    if (parts.length !== 2 || !/^[a-f0-9]{32}$/i.test(parts[0]) || parts[1].length < 32) throw new UpdateApiError(401, 'A fresh single-use update authorization is required.')
    const sessionHash = await this.sessionFingerprint(request)
    const release = await lock(runtime.root)
    try {
      const file = join(runtime.root, 'update', 'authorizations', 'grants', `${parts[0]}.json`)
      const grant = await regularJson(file).catch(() => null)
      if (!grant || grant.consumed || grant.expiresAt < Date.now() || grant.runtimeId !== runtime.id || grant.sessionHash !== sessionHash ||
        grant.scope.operation !== scope.operation || grant.scope.transactionId !== scope.transactionId || grant.scope.packageId !== scope.packageId ||
        grant.scope.digest !== scope.digest || !safeEqualHex(sha(parts[1]), grant.tokenHash)) {
        throw new UpdateApiError(401, 'Update authorization is expired, replayed, or scoped to another operation.')
      }
      grant.consumed = true
      grant.consumedAt = Date.now()
      grant.tokenHash = null
      await writePrivate(file, grant, runtime.root)
      return { grantId: grant.grantId as string, sessionHash }
    } finally { await release() }
  }

  async uploadPackage(request: HttpContext['request'], stream: Readable, contentLength: number, grant: string | undefined) {
    const runtime = await this.runtime()
    if (!Number.isSafeInteger(contentLength) || contentLength < 1 || contentLength > PACKAGE_LIMIT) throw new UpdateApiError(413, 'Update archive must be 1 byte to 512 MiB.')
    const authorization = await this.consumeGrant(runtime, request, grant, { operation: 'package-import' })
    const fs = await statfs(runtime.root)
    const free = Number(fs.bavail) * Number(fs.bsize)
    if (free < contentLength + SPACE_RESERVE) throw new UpdateApiError(507, 'Insufficient free space for the upload plus its protected safety reserve.')
    const packageId = randomUUID()
    const directory = join(runtime.root, 'update', 'incoming')
    await ensurePrivateDirectory(directory, runtime.root)
    const file = this.packagePath(runtime, packageId)
    const digest = createHash('sha256'); let count = 0
    const meter = new Transform({ transform: async function (chunk: Buffer, _encoding, callback) {
      count += chunk.length
      if (count > PACKAGE_LIMIT || count > contentLength) return callback(new UpdateApiError(413, 'Update archive exceeded its declared size limit.'))
      if (count % (16 * 1024 * 1024) < chunk.length) {
        try {
          const currentFs = await statfs(runtime.root)
          if (Number(currentFs.bavail) * Number(currentFs.bsize) < SPACE_RESERVE) return callback(new UpdateApiError(507, 'Upload stopped because free space reached the protected reserve.'))
        } catch { return callback(new UpdateApiError(507, 'Upload stopped because available storage could not be checked.')) }
      }
      digest.update(chunk); callback(null, chunk)
    } })
    try {
      await pipeline(stream, meter, createWriteStream(file, { flags: 'wx', mode: 0o600 }))
      if (count !== contentLength) throw new UpdateApiError(400, 'Upload ended before the declared archive length.')
      const hash = digest.digest('hex')
      for (const name of await readdir(directory)) {
        if (!name.endsWith('.json')) continue
        try {
          const old = await regularJson(join(directory, name))
          if (old.sha256 === hash && UUID.test(old.packageId ?? '')) {
            const existing = await this.packageRecord(runtime, old.packageId)
            if (existing.record.bytes === count) { await rm(file, { force: true }); return { packageId: old.packageId, sha256: hash, bytes: count, duplicate: true } }
          }
        } catch { /* ignore malformed package indexes */ }
      }
      await writePrivate(join(directory, `${packageId}.json`), { format: 1, packageId, sha256: hash, bytes: count, createdAt: Date.now(),
        importAuthorization: authorization }, runtime.root, true)
      return { packageId, sha256: hash, bytes: count, duplicate: false }
    } catch (error) {
      await rm(file, { force: true })
      throw error
    }
  }

  private async packageRecord(runtime: Runtime, packageId: string) {
    const file = join(runtime.root, 'update', 'incoming', `${packageId}.json`)
    const record = await regularJson(file).catch(() => null)
    if (!record || record.packageId !== packageId || !DIGEST.test(record.sha256)) throw new UpdateApiError(404, 'Imported package was not found.')
    const archive = this.packagePath(runtime, packageId)
    const info = await lstat(archive).catch(() => null)
    if (!info?.isFile() || info.isSymbolicLink() || !isInside(await realpath(archive), runtime.root)) throw new UpdateApiError(404, 'Imported package is unavailable.')
    return { record, archive }
  }

  private python() {
    const prefix = process.env.PREFIX
    if (process.env.TERMUX_VERSION && prefix && isAbsolute(prefix)) return join(prefix, 'bin', 'python')
    return 'python3'
  }

  private updaterEnvironment(runtime: Runtime) {
    const env = { ...process.env }
    // The app service intentionally runs with a private HOME. The Android-only
    // updater validates that its target is directly under Termux HOME, so give
    // that child the already-validated parent of the isolated runtime instead.
    // Runtime identity, marker, and protected-path checks remain authoritative.
    if (runtime.mode === 'android-test-only') env.HOME = dirname(runtime.root)
    return env
  }

  async validatePackage(packageId: string) {
    const runtime = await this.runtime()
    const { record, archive } = await this.packageRecord(runtime, packageId)
    if (await this.fileSha256(archive) !== record.sha256) throw new UpdateApiError(409, 'Imported package checksum changed after upload.')
    const args = [runtime.updater, 'validate', '--runtime', runtime.root, '--archive', archive, '--trusted-key', runtime.trustedKey,
      runtime.mode === 'android-test-only' ? '--android-test-only' : '--fixture-only']
    if (runtime.mode === 'android-test-only') args.push('--runtime-id', runtime.id)
    try {
      const { stdout } = await execFileAsync(this.python(), args, { cwd: runtime.root, timeout: 300_000, maxBuffer: 1024 * 1024, shell: false, env: this.updaterEnvironment(runtime) })
      const result = JSON.parse(stdout.trim())
      if (result.archiveSha256 !== record.sha256 || result.valid !== true) throw new Error('Validation result did not match imported package.')
      return { ...result, packageId, blockers: result.storageSufficient ? [] : ['Available storage is below the signed requirement.'], signature: 'valid under isolated test-only trusted key', payloadIntegrity: 'sha256 verified', nativeModuleProbe: 'deferred to prepare; not executed during package review' }
    } catch (error) {
      throw new UpdateApiError(422, 'Package validation failed. Check the archive signature, compatibility manifest, and required migrations.')
    }
  }

  private async fileSha256(file: string) {
    const hash = createHash('sha256')
    // A Transform used as the final pipeline stage must be consumed from its
    // readable side. Here the output is intentionally discarded, so iterating
    // the source directly avoids backpressure stalling after the transform's
    // readable buffer fills (which otherwise leaves package validation pending).
    for await (const chunk of createReadStream(file)) hash.update(chunk)
    return hash.digest('hex')
  }

  async transaction(runtimeId: string, transactionId: string) {
    const runtime = await this.runtime()
    if (runtime.id !== runtimeId || !UUID.test(transactionId)) throw new UpdateApiError(404, 'Transaction was not found for this runtime.')
    const file = join(runtime.root, 'update', 'transactions', `${transactionId}.json`)
    const tx = await regularJson(file).catch(() => null)
    if (!tx) {
      for (const operation of ['prepare', 'activate', 'cancel']) {
        const job = await regularJson(join(runtime.root, 'update', 'browser-jobs', `${transactionId}.${operation}.json`)).catch(() => null)
        if (job?.runtimeId === runtime.id && job.transactionId === transactionId && job.operation === operation) {
          return { updateId: transactionId, phase: job.phase === 'failed' ? 'failed-preparation' : job.phase,
            previousRevision: null, proposedRevision: null, createdAt: job.createdAt, updatedAt: job.updatedAt,
            recoveryRequired: false, failure: job.failure ?? null }
        }
      }
      throw new UpdateApiError(404, 'Transaction was not found for this runtime.')
    }
    if (tx.runtimeId !== runtime.id || tx.targetRuntime !== runtime.root || tx.updateId !== transactionId) throw new UpdateApiError(404, 'Transaction was not found for this runtime.')
    const job = await this.activeJob(runtime, transactionId)
    const phase = job
      ? job.operation === 'activate' ? (job.phase === 'queued' ? 'queued' : 'activating')
        : job.operation === 'prepare' ? (job.phase === 'queued' ? 'queued' : 'preparing') : (job.phase === 'queued' ? 'queued' : 'running')
      : tx.phase
    return {
      updateId: transactionId, phase, previousRevision: tx.previousRevision, proposedRevision: tx.proposedRevision,
      createdAt: tx.createdAt, updatedAt: job?.updatedAt ?? tx.updatedAt, completedAt: tx.completedAt,
      requiredStorageBytes: tx.requiredStorageBytes ?? null,
      checkpoint: tx.checkpoint ? { available: true, integrity: 'recorded; integrity is checked only in read-only recovery inspection' } : null,
      recoveryRequired: tx.phase === 'recovery-required',
    }
  }

  private async activeJob(runtime: Runtime, transactionId: string) {
    for (const operation of ['prepare', 'activate', 'cancel'] as const) {
      const job = await regularJson(join(runtime.root, 'update', 'browser-jobs', `${transactionId}.${operation}.json`)).catch(() => null)
      if (job?.runtimeId === runtime.id && job.transactionId === transactionId && job.operation === operation && ['queued', 'running'].includes(job.phase)) return job
    }
    return null
  }

  async recovery(transactionId: string) {
    const runtime = await this.runtime()
    if (!UUID.test(transactionId)) throw new UpdateApiError(400, 'Invalid transaction identifier.')
    const file = join(runtime.root, 'update', 'transactions', `${transactionId}.json`)
    const tx = await regularJson(file).catch(() => null)
    if (!tx || tx.runtimeId !== runtime.id || tx.targetRuntime !== runtime.root) throw new UpdateApiError(404, 'Transaction was not found.')
    const record = tx.finalCheckpoint ?? tx.checkpoint
    if (!record || !validRel(record.path)) return { updateId: transactionId, phase: tx.phase, checkpoint: { available: false, integrity: 'not recorded' }, restorationAvailable: false }
    const root = runtime.root
    const checkpoint = resolve(root, record.path)
    if (!isInside(checkpoint, root) || !isInside(await realpath(checkpoint).catch(() => ''), root)) return { updateId: transactionId, phase: tx.phase, checkpoint: { available: false, integrity: 'path rejected' }, restorationAvailable: false }
    const metadata = await regularJson(join(checkpoint, 'checkpoint.json')).catch(() => null)
    let integrity = 'unverified'
    if (metadata) {
      const dbPath = join(checkpoint, 'database.sqlite')
      const stat = await lstat(dbPath).catch(() => null)
      if (stat?.isFile() && !stat.isSymbolicLink() && stat.size === metadata.databaseBytes && await this.fileSha256(dbPath) === metadata.databaseSha256) integrity = 'database digest verified; SQLite check not run by this view'
    }
    return { updateId: transactionId, phase: tx.phase, previousRevision: tx.previousRevision, proposedRevision: tx.proposedRevision,
      checkpoint: { available: true, integrity, createdAt: tx.updatedAt }, expectedChanges: 'Application release, database, and listed configuration would be restored together.',
      potentialLoss: 'Writes after checkpoint creation may be lost.', restorationAvailable: false }
  }

  async schedule(runtime: Runtime, operation: 'prepare' | 'activate' | 'cancel', transactionId: string, packageId?: string,
    expectedDigest?: string, authorization?: { grantId: string; sessionHash: string }) {
    if (!UUID.test(transactionId)) throw new UpdateApiError(400, 'Invalid transaction identifier.')
    const helper = join(applicationRoot, 'resources/update/browser_update_runner.py')
    const info = await lstat(helper).catch(() => null)
    if (!info?.isFile() || info.isSymbolicLink()) throw new UpdateApiError(503, 'Detached update runner is not installed in this application release.')
    const runner = await realpath(helper)
    if (operation === 'prepare') {
      if (!packageId || !expectedDigest || !DIGEST.test(expectedDigest)) throw new UpdateApiError(400, 'Prepared package identity is incomplete.')
      const { record, archive } = await this.packageRecord(runtime, packageId)
      if (record.sha256 !== expectedDigest || await this.fileSha256(archive) !== expectedDigest) throw new UpdateApiError(409, 'Package digest changed after review.')
      const latest = await this.validatePackage(packageId)
      if (!latest.storageSufficient || latest.blockers.length) throw new UpdateApiError(409, 'Package preflight has unresolved blocking conditions.')
    } else {
      const tx = await this.transaction(runtime.id, transactionId)
      if (operation === 'activate' && tx.phase !== 'prepared') throw new UpdateApiError(409, 'Only a prepared transaction can be activated.')
      if (operation === 'cancel' && !['validated', 'extracting', 'staged', 'prepared'].includes(tx.phase)) throw new UpdateApiError(409, 'Only a pre-activation transaction can be cancelled.')
    }
    const jobs = join(runtime.root, 'update', 'browser-jobs')
    await ensurePrivateDirectory(jobs, runtime.root)
    const dispatch = join(jobs, `${transactionId}.${operation}.json`)
    if (!authorization || !/^[a-f0-9]{32}$/i.test(authorization.grantId) || !DIGEST.test(authorization.sessionHash)) {
      throw new UpdateApiError(401, 'Update authorization context is incomplete.')
    }
    const job = { format: 1, runtimeId: runtime.id, transactionId, operation, packageId: packageId ?? null,
      packageSha256: expectedDigest ?? null, authorization, phase: 'queued', createdAt: Date.now(), updatedAt: Date.now() }
    try { await writePrivate(dispatch, job, runtime.root, true) } catch { throw new UpdateApiError(409, 'An identical update operation is already queued or has run.') }
    const env = { ...this.updaterEnvironment(runtime), OFFGRID_UPDATE_RUNTIME: runtime.root, OFFGRID_UPDATE_RUNTIME_ID: runtime.id }
    const args = [runner, '--runtime', runtime.root, '--runtime-id', runtime.id, '--operation', operation, '--transaction-id', transactionId,
      runtime.mode === 'android-test-only' ? '--android-test-only' : '--fixture-only']
    if (packageId) args.push('--package-id', packageId)
    if (expectedDigest) args.push('--package-sha256', expectedDigest)
    args.push('--authorization-id', authorization.grantId, '--authorization-session-hash', authorization.sessionHash)
    const child = spawn(this.python(), args, { cwd: runtime.root, detached: true, stdio: 'ignore', shell: false, env })
    child.on('error', () => { void writePrivate(dispatch, { ...job, phase: 'failed', failure: 'runner-start-failed', updatedAt: Date.now() }, runtime.root).catch(() => {}) })
    child.unref()
    return { updateId: transactionId, operation, phase: 'queued', accepted: true }
  }

  async cancel(runtimeId: string, transactionId: string, request: HttpContext['request'], grant: string | undefined) {
    const runtime = await this.runtime()
    if (runtime.id !== runtimeId) throw new UpdateApiError(404, 'Runtime identity changed.')
    const authorization = await this.consumeGrant(runtime, request, grant, { operation: 'cancel', transactionId })
    return this.schedule(runtime, 'cancel', transactionId, undefined, undefined, authorization)
  }

  async prepare(runtimeId: string, packageId: string, digest: string, request: HttpContext['request'], grant: string | undefined) {
    const runtime = await this.runtime()
    if (runtime.id !== runtimeId || !DIGEST.test(digest)) throw new UpdateApiError(409, 'Runtime or package identity changed.')
    const { record } = await this.packageRecord(runtime, packageId)
    if (record.sha256 !== digest) throw new UpdateApiError(409, 'Package digest does not match the reviewed package.')
    const authorization = await this.consumeGrant(runtime, request, grant, { operation: 'prepare', packageId, digest })
    return this.schedule(runtime, 'prepare', randomUUID(), packageId, digest, authorization)
  }

  async activate(runtimeId: string, transactionId: string, request: HttpContext['request'], grant: string | undefined) {
    const runtime = await this.runtime()
    if (runtime.id !== runtimeId) throw new UpdateApiError(409, 'Runtime identity changed.')
    const authorization = await this.consumeGrant(runtime, request, grant, { operation: 'activate', transactionId })
    return this.schedule(runtime, 'activate', transactionId, undefined, undefined, authorization)
  }

  async status() {
    const runtime = await this.runtime()
    const directory = join(runtime.root, 'update', 'transactions')
    const entries = await readdir(directory, { withFileTypes: true }).catch(() => [])
    const transactions: Array<{ updateId: string; phase: string; previousRevision: string | null; proposedRevision: string | null; updatedAt: number; completedAt?: number }> = []
    for (const entry of entries.filter((item) => item.isFile() && UUID.test(item.name.slice(0, -5))).slice(0, 100)) {
      try {
        const tx = await regularJson(join(directory, entry.name))
        if (tx.runtimeId !== runtime.id || tx.targetRuntime !== runtime.root) continue
        const job = await this.activeJob(runtime, tx.updateId)
        const phase = job
          ? job.operation === 'activate' ? (job.phase === 'queued' ? 'queued' : 'activating')
            : job.operation === 'prepare' ? (job.phase === 'queued' ? 'queued' : 'preparing') : (job.phase === 'queued' ? 'queued' : 'running')
          : tx.phase
        transactions.push({ updateId: tx.updateId, phase, previousRevision: tx.previousRevision, proposedRevision: tx.proposedRevision,
          updatedAt: Math.max(tx.updatedAt ?? 0, job?.updatedAt ?? 0), completedAt: tx.completedAt })
      } catch { /* malformed records are omitted */ }
    }
    const known = new Set(transactions.map((item) => item.updateId))
    const jobDirectory = join(runtime.root, 'update', 'browser-jobs')
    const jobs = await readdir(jobDirectory, { withFileTypes: true }).catch(() => [])
    for (const entry of jobs.filter((item) => item.isFile() && /^[0-9a-f-]{36}\.(?:prepare|activate|cancel)\.json$/i.test(item.name)).slice(-100)) {
      try {
        const job = await regularJson(join(jobDirectory, entry.name))
        if (job.runtimeId !== runtime.id || known.has(job.transactionId)) continue
        transactions.push({ updateId: job.transactionId, phase: job.phase === 'failed' ? 'failed-preparation' : job.phase,
          previousRevision: null, proposedRevision: null, updatedAt: job.updatedAt, completedAt: undefined })
        known.add(job.transactionId)
      } catch { /* malformed runner records are omitted */ }
    }
    transactions.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    return { runtime: { kind: runtime.mode, id: runtime.id, revision: runtime.descriptor.revision,
      activeReleaseIdentity: runtime.descriptor.revision },
      controls: { upload: true, validate: true, prepare: true, activate: true, cancel: true, recoveryMutation: false },
      authorizationMode: (await readAccessSettings()).authEnabled ? 'administrator-password' : 'device-local-code',
      transactions: transactions.slice(0, 20) }
  }

  private productionReviewArguments(packageReview = false) {
    return productionReviewArgs({
      platform: process.platform, arch: process.arch, prefix: process.env.PREFIX,
      root: paths.root, environmentFile: process.env.NOMAD_ENV_FILE,
      source: process.cwd(), pid: process.pid, signer: process.env.OFFGRID_PRODUCTION_SIGNER_ID,
      adapter: resolve(applicationRoot, 'resources/update/offgrid_production_trust_adapter.py'), packageReview,
    })
  }

  private async runProductionReview(packageReview: boolean) {
    const args = this.productionReviewArguments(packageReview)
    if (!args) throw new UpdateApiError(503, 'Production signing trust is not configured for this runtime.')
    try {
      const { stdout } = await execFileAsync(this.python(), ['-B', ...args], {
        cwd: process.cwd(), timeout: packageReview ? 300_000 : 15_000, maxBuffer: 1024 * 1024, shell: false,
      })
      const result = JSON.parse(stdout.trim())
      if (result.valid !== true || result.runtimeRoot !== paths.root ||
          result.keyId !== process.env.OFFGRID_PRODUCTION_SIGNER_ID ||
          (packageReview && (!DIGEST.test(result.packageSha256 ?? '') || !DIGEST.test(result.payloadSha256 ?? '')))) {
        throw new Error('Trust result mismatch')
      }
      // Never return paths, raw subprocess output, or key material to the browser.
      return { valid: true, keyId: result.keyId, ...(packageReview ? {
        packageSha256: result.packageSha256, payloadSha256: result.payloadSha256, revision: result.revision,
      } : {}), activation: 'disabled' }
    } catch {
      throw new UpdateApiError(422, 'Production trust or the staged signed package could not be verified.')
    }
  }

  async reviewProductionPackage() {
    return this.runProductionReview(true)
  }

  async capability() {
    try {
      const runtime = await this.runtime()
      return { eligible: true, kind: runtime.mode, runtimeId: runtime.id, revision: runtime.descriptor.revision,
        signingTrust: 'isolated-test-only key', authorizationMode: (await readAccessSettings()).authEnabled ? 'administrator-password' : 'device-local-code', reason: null }
    } catch (error) {
      if (this.productionReviewArguments()) {
        try {
          await this.runProductionReview(false)
          return { eligible: false, kind: 'production-review', runtimeId: null, revision: null,
            signingTrust: 'verified production public key', authorizationMode: null,
            reason: 'Production trust is verified for read-only package review. Browser activation remains disabled.' }
        } catch { /* Fail closed when host identity or trust cannot be verified. */ }
      }
      return { eligible: false, kind: 'unsupported', runtimeId: null, revision: null, signingTrust: 'unavailable',
        authorizationMode: null, reason: error instanceof UpdateApiError ? error.message : 'Update runtime is unavailable.' }
    }
  }
}

export const applicationUpdateBackend = new ApplicationUpdateBackendService()
