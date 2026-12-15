import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'

const packageRoot = process.env.NOMAD_RELEASE_TEST_ROOT || process.cwd()
const scratch = await mkdtemp(join(tmpdir(), 'nomad-kiwix-startup-'))
const data = join(scratch, 'data')
const config = join(scratch, 'config')
const logs = join(scratch, 'logs')
const localFiles = join(scratch, 'shared')
const redisDir = join(scratch, 'redis')
const reserved = []
let redis
let web
let worker

async function freePort() {
  const server = createServer()
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject))
  const { port } = server.address()
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  if (reserved.includes(port)) return freePort()
  reserved.push(port)
  return port
}

async function waitFor(predicate, message, timeoutMs = 30_000) {
  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    try { if (await predicate()) return } catch {}
    await delay(100)
  }
  assert.fail(message)
}

function launch(command, args, env) {
  const child = spawn(command, args, { cwd: packageRoot, env, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  child.stdout.on('data', (chunk) => { output = (output + chunk).slice(-8000) })
  child.stderr.on('data', (chunk) => { output = (output + chunk).slice(-8000) })
  child.output = () => output
  return child
}

after(async () => {
  for (const child of [worker, web, redis]) {
    if (!child || child.exitCode !== null || child.signalCode !== null) continue
    child.kill('SIGTERM')
    await Promise.race([once(child, 'exit'), delay(5000)])
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL')
      await Promise.race([once(child, 'exit'), delay(1000)])
    }
  }
  await rm(scratch, { recursive: true, force: true })
})

test('compiled native service boots, reports healthy, serves Kiwix settings and SQLite stays valid', async () => {
  await stat(join(packageRoot, 'build/bin/server.js'))
  await Promise.all([data, config, logs, localFiles, redisDir].map((path) => mkdir(path, { recursive: true })))
  const port = await freePort()
  const redisPort = await freePort()
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    REDIS_HOST: '127.0.0.1',
    REDIS_PORT: String(redisPort),
    NOMAD_HOME: scratch,
    NOMAD_STORAGE_PATH: data,
    NOMAD_CONFIG_PATH: config,
    NOMAD_LOG_PATH: logs,
    NOMAD_SHARED_FILES_PATH: localFiles,
    DB_FILENAME: join(data, 'nomad.db'),
    NOMAD_SERVICE_BACKEND: 'native',
    NOMAD_SECURE_COOKIE: 'false',
    NOMAD_START_WORKER: 'false',
  }
  delete env.APP_KEY
  const migrate = spawnSync(process.execPath, ['build/ace.js', 'migration:run', '--force'], {
    cwd: packageRoot, env, encoding: 'utf8', timeout: 30_000,
  })
  assert.equal(migrate.status, 0, `${migrate.stdout}\n${migrate.stderr}`)
  const seed = spawnSync(process.execPath, ['build/ace.js', 'db:seed'], {
    cwd: packageRoot, env, encoding: 'utf8', timeout: 30_000,
  })
  assert.equal(seed.status, 0, `${seed.stdout}\n${seed.stderr}`)

  redis = launch('redis-server', ['--bind', '127.0.0.1', '--port', String(redisPort), '--save', '', '--appendonly', 'no', '--dir', redisDir], env)
  await waitFor(() => redis.output().includes('Ready to accept connections'), redis.output())
  web = launch(process.execPath, ['build/bin/server.js'], env)
  const origin = `http://127.0.0.1:${port}`
  await waitFor(async () => (await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) })).ok,
    `Compiled app did not become healthy. ${web.output()}`)
  worker = launch(process.execPath, ['build/ace.js', 'queue:work', '--queue=downloads'], env)
  await waitFor(() => worker.output().includes('Workers ready: downloads'), `Download worker did not become ready. ${worker.output()}`)

  const health = await fetch(`${origin}/api/health`)
  assert.equal(health.status, 200)
  assert.equal((await health.json()).status, 'ok')
  assert.equal((await fetch(`${origin}/settings/kiwix`)).status, 200, 'Kiwix lifecycle and diagnostics remain accessible')
  const storage = await fetch(`${origin}/api/zim/storage`)
  assert.equal(storage.status, 200)
  const capacity = await storage.json()
  assert.ok(capacity.totalBytes > 0 && capacity.availableBytes >= 0 && capacity.availableBytes <= capacity.totalBytes)
  assert.equal((await fetch(`${origin}/api/zim/list`)).status, 200, 'Content Manager remains available')
  const library = await fetch(`${origin}/information-library`)
  assert.equal(library.status, 200, 'the library route boots and renders')
  assert.match(await library.text(), /information-library/, 'library guidance is rendered on unsupported hosts')
  const proxy = await fetch(`${origin}/kiwix-content/`)
  if (!(process.platform === 'android' && process.arch === 'arm64' && env.PREFIX)) assert.equal(proxy.status, 503)
  const asset = await fetch(`${origin}/kiwix-content/skin/kiwix.css`)
  if (!(process.platform === 'android' && process.arch === 'arm64' && env.PREFIX)) assert.equal(asset.status, 503)
  assert.equal((await fetch(`${origin}/kiwix-content/`, { method: 'POST' })).status, 404)

  const kiwixInfo = await fetch(`${origin}/api/kiwix`)
  if (process.platform === 'android' && process.arch === 'arm64' && env.PREFIX) {
    assert.equal(kiwixInfo.status, 200)
    assert.ok(['stopped', 'running', 'not-installed'].includes((await kiwixInfo.json()).status))
    const services = await (await fetch(`${origin}/api/system/services`)).json()
    const card = services.find((service) => service.service_name === 'nomad_kiwix_server')
    assert.equal(card?.ui_location, '/information-library', 'native card opens the library')
  } else {
    assert.equal(kiwixInfo.status, 503, 'unsupported hosts report native Kiwix unavailable')
  }

  const integrity = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import Database from 'better-sqlite3'
    const db = new Database(${JSON.stringify(join(data, 'nomad.db'))}, { readonly: true })
    const result = db.pragma('integrity_check', { simple: true })
    db.close()
    if (result !== 'ok') process.exit(1)
  `], { cwd: packageRoot, env, encoding: 'utf8', timeout: 10_000 })
  assert.equal(integrity.status, 0, `${integrity.stdout}\n${integrity.stderr}`)
})
