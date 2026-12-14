import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises'
import { createServer as createHttpServer } from 'node:http'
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
let fakeKiwix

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
  if (fakeKiwix?.listening) await new Promise((resolve) => fakeKiwix.close(resolve))
  await rm(scratch, { recursive: true, force: true })
})

test('compiled Information Library starts and routes both root spellings without a duplicate route or loop', async () => {
  await stat(join(packageRoot, 'build/bin/server.js'))
  await Promise.all([data, config, logs, localFiles, redisDir].map((path) => mkdir(path, { recursive: true })))
  const port = await freePort()
  const redisPort = await freePort()
  const kiwixPort = await freePort()
  fakeKiwix = createHttpServer((request, response) => {
    if (request.url?.startsWith('/information-library/catalog/v2/entries')) {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      if (request.method !== 'HEAD') response.end(JSON.stringify({ entries: [{ id: 'fixture', title: 'Disposable fixture archive' }] }))
      else response.end()
      return
    }
    response.writeHead(200, { 'Content-Type': 'text/html' })
    if (request.method !== 'HEAD') response.end('<article>Disposable fixture article</article>')
    else response.end()
  })
  await new Promise((resolve, reject) => fakeKiwix.listen(kiwixPort, '127.0.0.1', resolve).once('error', reject))
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    REDIS_HOST: '127.0.0.1',
    REDIS_PORT: String(redisPort),
    NOMAD_KIWIX_PORT: String(kiwixPort),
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

  const bare = await fetch(`${origin}/information-library?source=smoke&keep=1`, { redirect: 'manual' })
  assert.equal(bare.status, 302)
  assert.equal(bare.headers.get('location'), '/information-library/?source=smoke&keep=1')
  const bareHead = await fetch(`${origin}/information-library?source=head`, { method: 'HEAD', redirect: 'manual' })
  assert.equal(bareHead.status, 302)
  assert.equal(bareHead.headers.get('location'), '/information-library/?source=head')

  const canonical = await fetch(`${origin}/information-library/?source=canonical`, { redirect: 'manual' })
  assert.equal(canonical.status, 302)
  assert.match(canonical.headers.get('location'), /^\/settings\/kiwix\?reason=(?:unavailable|no-archives)$/)
  assert.equal((await fetch(new URL(canonical.headers.get('location'), origin))).status, 200,
    'empty or unavailable guidance resolves instead of looping to the player root')
  const canonicalHead = await fetch(`${origin}/information-library/?source=head`, { method: 'HEAD', redirect: 'manual' })
  assert.equal(canonicalHead.status, 302)
  assert.match(canonicalHead.headers.get('location'), /^\/settings\/kiwix\?reason=(?:unavailable|no-archives)$/)

  const nested = await fetch(`${origin}/information-library/catalog/v2/entries?search=fixture`, { redirect: 'manual' })
  const nativeKiwix = process.platform === 'android' && process.arch === 'arm64' && Boolean(env.PREFIX)
  if (nativeKiwix) {
    assert.equal(nested.status, 200)
    assert.deepEqual(await nested.json(), { entries: [{ id: 'fixture', title: 'Disposable fixture archive' }] })
    assert.equal((await fetch(`${origin}/information-library/fixture/article`, { redirect: 'manual' })).status, 200)
    assert.equal((await fetch(`${origin}/information-library/catalog/v2/entries`, { method: 'HEAD' })).status, 200)
  } else {
    assert.equal(nested.status, 503, 'non-Android builds do not expose the native Kiwix proxy')
    assert.equal((await fetch(`${origin}/information-library/catalog/v2/entries`, { method: 'HEAD' })).status, 503)
  }
  assert.equal((await fetch(`${origin}/settings/kiwix`)).status, 200, 'Kiwix diagnostics remain accessible')

  const integrity = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import Database from 'better-sqlite3'
    const db = new Database(${JSON.stringify(join(data, 'nomad.db'))}, { readonly: true })
    const result = db.pragma('integrity_check', { simple: true })
    db.close()
    if (result !== 'ok') process.exit(1)
  `], { cwd: packageRoot, env, encoding: 'utf8', timeout: 10_000 })
  assert.equal(integrity.status, 0, `${integrity.stdout}\n${integrity.stderr}`)
})
