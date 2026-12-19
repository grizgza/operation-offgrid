import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { chmod, lstat, mkdtemp, mkdir, open, readFile, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

const root = resolve(new URL('../../../', import.meta.url).pathname)
const admin = resolve(root, 'admin')
const serviceFile = join(admin, 'app/services/application_update_backend_service.ts')
const controllerFile = join(admin, 'app/controllers/application_updates_controller.ts')
const routeFile = join(admin, 'start/routes.ts')
const pageFile = join(admin, 'inertia/pages/settings/application-updates.tsx')
const copyResourcesFile = join(admin, 'scripts/copy-update-resources.mjs')
const authHelper = join(admin, 'resources/update/issue_browser_authorization.py')
const runner = join(admin, 'resources/update/browser_update_runner.py')
const privateJson = async (path, value) => writeFile(path, `${JSON.stringify(value)}\n`, { mode: 0o600 })

test('exclusive update records use Android-compatible create-if-absent writes', async (t) => {
  const service = await readFile(serviceFile, 'utf8')
  assert.match(service, /if \(exclusive\)[\s\S]*?open\(file, 'wx', 0o600\)/)
  assert.doesNotMatch(service, /\blink\(/, 'Android app-private storage denies hard links')

  const fixture = await mkdtemp(join(tmpdir(), 'offgrid-exclusive-update-record-'))
  t.after(() => rm(fixture, { recursive: true, force: true }))
  const file = join(fixture, 'challenge.json')
  const first = await open(file, 'wx', 0o600)
  await first.writeFile('{"operation":"package-import"}\n')
  await first.sync()
  await first.close()
  assert.equal((await stat(file)).mode & 0o777, 0o600)
  await assert.rejects(open(file, 'wx', 0o600), { code: 'EEXIST' })
  assert.equal(await readFile(file, 'utf8'), '{"operation":"package-import"}\n')
})

test('update API is narrow, CSRF protected by the shared middleware, and never exposes recovery mutation', async () => {
  const [routes, service, controller, page] = await Promise.all([routeFile, serviceFile, controllerFile, pageFile].map((p) => readFile(p, 'utf8')))
  for (const path of ['status', 'authorization/challenges', 'authorization/grants', 'packages', 'transactions/:id/activate', 'transactions/:id/cancel', 'transactions/:id/recovery']) assert.ok(routes.includes(`/api/application-updates/${path}`), `missing ${path}`)
  assert.doesNotMatch(routes, /router\.post\('\/api\/application-updates\/[^']*(?:restore|recover)/i)
  assert.match(service, /productionTargetingDisabled !== true/)
  assert.match(service, /updateTrustPurpose !== 'isolated-test-only'/)
  assert.match(service, /runtime\.mode === 'android-test-only' \? '--android-test-only' : '--fixture-only'/)
  assert.match(service, /grant\.consumed \|\| grant\.expiresAt < Date\.now\(\)/)
  assert.match(service, /timingSafeEqual/)
  assert.match(service, /checkPrivateDirectory/)
  assert.match(service, /isSymbolicLink\(\).*unsafe permissions/)
  assert.match(service, /realpath\(process\.env\.PREFIX/)
  assert.match(service, /join\(dirname\(prefix\), 'home'\)/)
  assert.match(controller, /request\.request/)
  assert.match(page, /authorization\/challenges/)
  assert.match(page, /setTimeout\(poll, delay\)/)
  assert.match(page, /Inspect recovery details/)
})

test('production compatibility planner is included with managed update helpers', async () => {
  const copy = await readFile(copyResourcesFile, 'utf8')
  assert.match(copy, /production_runtime_adapter\.py/)
})

test('isolated Termux eligibility derives the app home from PREFIX when service HOME is private', async (t) => {
  const fixture = await mkdtemp(join(tmpdir(), 'offgrid-termux-home-'))
  t.after(() => rm(fixture, { recursive: true, force: true }))
  const prefix = join(fixture, 'com.termux', 'files', 'usr')
  const termuxHome = join(fixture, 'com.termux', 'files', 'home')
  const privateHome = join(termuxHome, 'offgrid-update-6b3a-test', 'private-home')
  await mkdir(prefix, { recursive: true })
  await mkdir(privateHome, { recursive: true })
  const python = `from termux_runtime_paths import termux_home_from_environment; p=termux_home_from_environment(); print(p if p else 'NONE')`
  const env = { ...process.env, PYTHONPATH: join(admin, 'resources/update'), PREFIX: prefix, TERMUX_VERSION: 'test', HOME: privateHome }
  const valid = spawnSync('python3', ['-c', python], { encoding: 'utf8', env })
  assert.equal(valid.status, 0, valid.stderr)
  assert.equal(valid.stdout.trim(), await realpath(termuxHome))

  const invalid = spawnSync('python3', ['-c', python], { encoding: 'utf8', env: { ...env, PREFIX: join(fixture, 'not-termux') } })
  assert.equal(invalid.status, 0, invalid.stderr)
  assert.equal(invalid.stdout.trim(), 'NONE')
})

test('device-local owner code is one-use, time-bound, isolated, and stored only as a verifier', async (t) => {
  const fixture = await mkdtemp(join(tmpdir(), 'offgrid-6b4b-owner-'))
  t.after(() => rm(fixture, { recursive: true, force: true }))
  const runtimeRoot = join(fixture, 'runtime')
  await mkdir(runtimeRoot, { recursive: true })
  await chmod(runtimeRoot, 0o700)
  const canonicalRoot = await realpath(runtimeRoot)
  const runtimeId = 'fixture-6b4b-runtime'
  const challengeId = randomUUID().replaceAll('-', '')
  const directories = [join(runtimeRoot, 'update/authorizations/challenges')]
  for (const directory of directories) await mkdir(directory, { recursive: true, mode: 0o700 })
  for (const directory of [join(runtimeRoot, 'update'), join(runtimeRoot, 'update/authorizations'), ...directories]) await chmod(directory, 0o700)
  const marker = { format: 1, runtimeId, canonicalRoot, productionTargetingDisabled: true, mode: 'fixture-only', protectedPaths: [join(fixture, 'protected')] }
  const descriptor = { format: 1, runtimeId, canonicalRoot, productionTargetingDisabled: true, fixtureOnly: true }
  await privateJson(join(runtimeRoot, '.offgrid-isolated-test.json'), marker)
  await privateJson(join(runtimeRoot, 'offgrid-runtime.json'), descriptor)
  const challengePath = join(runtimeRoot, 'update/authorizations/challenges', `${challengeId}.json`)
  await privateJson(challengePath, { format: 1, id: challengeId, runtimeId, consumed: false, expiresAt: Date.now() + 60_000, ownerCodeHash: null })
  const first = spawnSync('python3', [authHelper, '--runtime', runtimeRoot, '--challenge', challengeId], { encoding: 'utf8' })
  assert.equal(first.status, 0, first.stderr)
  const code = first.stdout.match(/\n([A-Za-z0-9_-]{24,})\n/)?.[1]
  assert.ok(code, 'one-use code is printed to the owner terminal')
  const saved = JSON.parse(await readFile(challengePath, 'utf8'))
  assert.equal(saved.ownerCodeHash, createHash('sha256').update(`${saved.ownerCodeSalt}:${code}`).digest('hex'))
  assert.equal(JSON.stringify(saved).includes(code), false)
  const replay = spawnSync('python3', [authHelper, '--runtime', runtimeRoot, '--challenge', challengeId], { encoding: 'utf8' })
  assert.notEqual(replay.status, 0)
  assert.equal(replay.stdout.includes(code), false)
  const expiredId = randomUUID().replaceAll('-', '')
  await privateJson(join(runtimeRoot, 'update/authorizations/challenges', `${expiredId}.json`), { format: 1, id: expiredId, runtimeId, consumed: false, expiresAt: Date.now() - 1 })
  const expired = spawnSync('python3', [authHelper, '--runtime', runtimeRoot, '--challenge', expiredId], { encoding: 'utf8' })
  assert.notEqual(expired.status, 0)
  assert.match(expired.stderr, /expired, consumed, or belongs/)
})

test('detached runner executes only the allowlisted updater for a disposable fixture and records reconnectable status', async (t) => {
  const fixture = await mkdtemp(join(tmpdir(), 'offgrid-6b4b-runner-'))
  t.after(() => rm(fixture, { recursive: true, force: true }))
  const runtimeRoot = join(fixture, 'runtime')
  await mkdir(runtimeRoot, { recursive: true })
  await chmod(runtimeRoot, 0o700)
  const canonicalRoot = await realpath(runtimeRoot)
  const protectedPath = join(fixture, 'protected')
  await mkdir(protectedPath)
  const runtimeId = 'fixture-6b4b-runner'
  const transactionId = randomUUID()
  const packageId = randomUUID()
  const bytes = Buffer.from('small disposable signed-package fixture')
  const digest = createHash('sha256').update(bytes).digest('hex')
  await mkdir(join(runtimeRoot, 'update/incoming'), { recursive: true })
  await mkdir(join(runtimeRoot, 'update/browser-jobs'), { recursive: true })
  await mkdir(join(runtimeRoot, 'update/transactions'), { recursive: true })
  for (const directory of [join(runtimeRoot, 'update'), join(runtimeRoot, 'update/incoming'), join(runtimeRoot, 'update/browser-jobs'), join(runtimeRoot, 'update/transactions')]) await chmod(directory, 0o700)
  await writeFile(join(runtimeRoot, 'update/incoming', `${packageId}.tar.gz`), bytes, { mode: 0o600 })
  await privateJson(join(runtimeRoot, '.offgrid-isolated-test.json'), { format: 1, runtimeId, canonicalRoot, productionTargetingDisabled: true, mode: 'fixture-only', protectedPaths: [protectedPath] })
  await privateJson(join(runtimeRoot, 'offgrid-runtime.json'), { format: 1, runtimeId, canonicalRoot, productionTargetingDisabled: true, fixtureOnly: true, updateTrustPublicKey: 'keys/test.pub' })
  const authorization = { grantId: 'a'.repeat(32), sessionHash: 'b'.repeat(64) }
  await privateJson(join(runtimeRoot, 'update/browser-jobs', `${transactionId}.prepare.json`), { format: 1, runtimeId, transactionId, operation: 'prepare', packageId, packageSha256: digest, authorization, phase: 'queued', createdAt: Date.now(), updatedAt: Date.now() })
  await writeFile(join(runtimeRoot, 'update/offgrid_update_prototype.py'), 'raise SystemExit(0)\n', { mode: 0o600 })
  const mismatch = spawnSync('python3', [runner, '--runtime', runtimeRoot, '--runtime-id', runtimeId, '--operation', 'prepare', '--transaction-id', transactionId, '--package-id', packageId, '--package-sha256', digest, '--authorization-id', 'c'.repeat(32), '--authorization-session-hash', authorization.sessionHash, '--fixture-only'], { encoding: 'utf8', timeout: 10_000 })
  assert.notEqual(mismatch.status, 0)
  const queued = JSON.parse(await readFile(join(runtimeRoot, 'update/browser-jobs', `${transactionId}.prepare.json`), 'utf8'))
  assert.equal(queued.phase, 'queued')
  const result = spawnSync('python3', [runner, '--runtime', runtimeRoot, '--runtime-id', runtimeId, '--operation', 'prepare', '--transaction-id', transactionId, '--package-id', packageId, '--package-sha256', digest, '--authorization-id', authorization.grantId, '--authorization-session-hash', authorization.sessionHash, '--fixture-only'], { encoding: 'utf8', timeout: 10_000 })
  assert.equal(result.status, 0, result.stderr)
  const job = JSON.parse(await readFile(join(runtimeRoot, 'update/browser-jobs', `${transactionId}.prepare.json`), 'utf8'))
  assert.equal(job.phase, 'submitted')
  assert.equal(job.updaterExitCode, 0)
  assert.equal(job.failure, null)
  assert.equal(job.authorization.sessionHash, authorization.sessionHash)
  assert.equal(job.authorization.grantId, authorization.grantId)
  assert.equal(JSON.stringify(job).includes('nomad-session'), false)

  const busyId = randomUUID()
  await privateJson(join(runtimeRoot, 'update/browser-jobs', `${busyId}.cancel.json`), { format: 1, runtimeId, transactionId: busyId, operation: 'cancel', authorization, phase: 'queued', createdAt: Date.now(), updatedAt: Date.now() })
  await writeFile(join(runtimeRoot, 'update/browser-jobs/runner.lock'), 'already active\n', { mode: 0o600 })
  const busy = spawnSync('python3', [runner, '--runtime', runtimeRoot, '--runtime-id', runtimeId, '--operation', 'cancel', '--transaction-id', busyId, '--authorization-id', authorization.grantId, '--authorization-session-hash', authorization.sessionHash, '--fixture-only'], { encoding: 'utf8', timeout: 10_000 })
  assert.equal(busy.status, 3)
  const busyJob = JSON.parse(await readFile(join(runtimeRoot, 'update/browser-jobs', `${busyId}.cancel.json`), 'utf8'))
  assert.equal(busyJob.phase, 'failed')
  assert.equal(busyJob.failure, 'another-update-operation-is-active')

  const outside = join(fixture, 'outside-update-data')
  await mkdir(outside, { mode: 0o700 })
  const incoming = join(runtimeRoot, 'update/incoming')
  await rename(incoming, `${incoming}.real`)
  await symlink(outside, incoming)
  assert.equal((await lstat(incoming)).isSymbolicLink(), true)
  const escapedId = randomUUID()
  const escapedPackageId = randomUUID()
  await writeFile(join(outside, `${escapedPackageId}.tar.gz`), bytes, { mode: 0o600 })
  await privateJson(join(runtimeRoot, 'update/browser-jobs', `${escapedId}.prepare.json`), {
    format: 1, runtimeId, transactionId: escapedId, operation: 'prepare', packageId: escapedPackageId,
    packageSha256: digest, authorization, phase: 'queued', createdAt: Date.now(), updatedAt: Date.now(),
  })
  const escaped = spawnSync('python3', [runner, '--runtime', runtimeRoot, '--runtime-id', runtimeId, '--operation', 'prepare', '--transaction-id', escapedId, '--package-id', escapedPackageId, '--package-sha256', digest, '--authorization-id', authorization.grantId, '--authorization-session-hash', authorization.sessionHash, '--fixture-only'], { encoding: 'utf8', timeout: 10_000 })
  assert.notEqual(escaped.status, 0, 'runner rejects a symlinked private path before reading staged data')
  assert.equal((await lstat(incoming)).isSymbolicLink(), true)
})

test('validation CLI rejects a symlinked package before resolving its target', async () => {
  const updater = await readFile(resolve(root, 'install/offgrid_update_prototype.py'), 'utf8')
  assert.match(updater, /supplied_archive\.is_symlink\(\)/)
  assert.match(updater, /Validate a signed package without changing runtime state/)
})

test('package SHA-256 validation drains the source stream instead of leaving an unconsumed Transform', async () => {
  const service = await readFile(serviceFile, 'utf8')
  assert.match(service, /for await \(const chunk of createReadStream\(file\)\) hash\.update\(chunk\)/)
  assert.doesNotMatch(service, /pipeline\(createReadStream\(file\),\s*new Transform/)
})

test('isolated Android updater subprocesses receive Termux HOME, not the app-private HOME', async () => {
  const service = await readFile(serviceFile, 'utf8')
  assert.match(service, /updaterEnvironment\(runtime: Runtime\)/)
  assert.match(service, /if \(runtime\.mode === 'android-test-only'\) env\.HOME = dirname\(runtime\.root\)/)
  assert.match(service, /timeout: 300_000,[\s\S]*?env: this\.updaterEnvironment\(runtime\)/)
  assert.match(service, /\.\.\.this\.updaterEnvironment\(runtime\), OFFGRID_UPDATE_RUNTIME/)
})
