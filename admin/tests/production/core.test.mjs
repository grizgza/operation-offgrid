import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { createServer } from 'node:net'
import { request as httpRequest } from 'node:http'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import Database from 'better-sqlite3'

const root = await mkdtemp(join(tmpdir(), 'nomad-production-'))
const dbPath = join(root, 'data', 'nomad.db')
const password = 'test administrator password'
const owned = new Set()

async function freePort() {
  const server = createServer()
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject))
  const { port } = server.address()
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  return port
}

const webPort = await freePort()
const redisPort = await freePort()
const local = `http://127.0.0.1:${webPort}`
const env = {
  ...process.env, NODE_ENV: 'production', HOST: '', PORT: String(webPort),
  REDIS_PORT: String(redisPort), REDIS_HOST: '127.0.0.1',
  NOMAD_HOME: root, NOMAD_STORAGE_PATH: join(root, 'data'), NOMAD_CONFIG_PATH: join(root, 'config'),
  NOMAD_LOG_PATH: join(root, 'logs'), DB_FILENAME: dbPath,
  NOMAD_ALLOW_LAN: 'false', NOMAD_SERVICE_BACKEND: 'native', NOMAD_SECURE_COOKIE: 'false',
}
delete env.HOST
delete env.APP_KEY

function run(args, overrides = {}) {
  const command = spawnSync(process.execPath, args, {
    env: { ...env, ...overrides }, encoding: 'utf8', timeout: 15_000,
  })
  if (command.error) throw command.error
  return command
}

function launch(exe, args, overrides = {}) {
  const child = spawn(exe, args, { env: { ...env, ...overrides }, stdio: ['ignore', 'pipe', 'pipe'] })
  owned.add(child)
  let output = ''
  child.stdout.on('data', (chunk) => { output += chunk })
  child.stderr.on('data', (chunk) => { output += chunk })
  const exit = new Promise((resolve, reject) => {
    child.once('exit', (code, signal) => resolve({ code, signal, output }))
    child.once('error', reject)
  })
  exit.catch(() => {})
  return { child, exit, output: () => output }
}

async function stop(process, signal = 'SIGTERM') {
  process.child.kill(signal)
  const result = await Promise.race([process.exit, delay(7000, null, { ref: false })])
  assert.ok(result, `process did not exit: ${process.output()}`)
  assert.equal(result.code, 0, result.output)
}

async function awaitCondition(predicate, diagnostics) {
  for (let i = 0; i < 70; i++) {
    try {
      const value = await predicate()
      if (value) return value
    } catch {}
    await delay(100)
  }
  assert.fail(diagnostics())
}

let redis
let web
let key
const cookies = new Map()

async function request(path, options = {}) {
  const headers = new Headers(options.headers)
  if (options.auth) headers.set('Cookie', Array.from(cookies, ([k, v]) => `${k}=${v}`).join('; '))
  const response = await fetch(local + path, { ...options, headers, redirect: 'manual', signal: AbortSignal.timeout(4000) })
  if (options.remember) {
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0]
      const equal = pair.indexOf('=')
      cookies.set(pair.slice(0, equal), pair.slice(equal + 1))
    }
  }
  return response
}

function token(html) {
  const match = html.match(/name="_csrf" value="([^"]+)"/)
  assert.ok(match, html)
  return match[1]
}

async function logIn(value = password) {
  const form = await request('/login', { auth: true, remember: true })
  assert.equal(form.status, 200)
  return request('/login', {
    auth: true,
    remember: true,
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: local },
    body: new URLSearchParams({ password: value, _csrf: token(await form.text()) }),
  })
}

after(async () => {
  for (const child of owned) {
    if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL')
  }
  await rm(root, { recursive: true, force: true })
})

before(async () => {
  await stat('build/bin/server.js')
})

const credentialBootstrap = `
  const { default: fs } = await import('node:fs')
  const { syncBuiltinESMExports } = await import('node:module')
  const denyLink = () => { throw Object.assign(new Error('hard links prohibited'), { code: 'EACCES' }) }
  fs.link = fs.linkSync = fs.promises.link = denyLink
  const rename = fs.renameSync
  fs.renameSync = (from, to) => {
    if (from.endsWith('.pending')) {
      if (process.env.TEST_INTERRUPT) process.kill(process.pid, 'SIGKILL')
      if (process.env.TEST_HOLD) {
        fs.writeSync(1, 'publishing')
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 700)
      }
    }
    rename(from, to)
  }
  syncBuiltinESMExports()
  const { loadAppKey, createAdministrator, verifyAdministrator } =
    await import('./build/app/services/local_credentials.js')
  try {
    await loadAppKey(process.env.TEST_CONFIGURED)
    if (process.env.TEST_ADMIN) {
      await createAdministrator(process.env.TEST_ADMIN)
      if (!(await verifyAdministrator(process.env.TEST_ADMIN))) process.exit(2)
    }
  } catch (error) {
    if (error.code === 'EEXIST' || error.message.includes('persisted key')) process.exit(3)
    throw error
  }
`

const credentialArgs = ['--input-type=module', '-e', credentialBootstrap]

test('credential initialization works without hard links and serializes independent writers', async () => {
  const config = join(root, 'concurrent-config')
  const firstKey = 'a'.repeat(64)
  const writers = {
    NOMAD_CONFIG_PATH: config,
    TEST_ADMIN: 'isolated test password',
  }
  const first = launch(process.execPath, credentialArgs, {
    ...writers, TEST_CONFIGURED: firstKey, TEST_HOLD: '1',
  })
  await awaitCondition(() => first.output().includes('publishing'), first.output)
  const second = launch(process.execPath, credentialArgs, {
    ...writers, TEST_CONFIGURED: 'b'.repeat(64),
  })
  assert.equal((await first.exit).code, 0, first.output())
  assert.equal((await second.exit).code, 3, second.output())
  const keyfile = join(config, 'app-key')
  const administrator = join(config, 'administrator')
  const original = await readFile(administrator, 'utf8')
  assert.equal((await readFile(keyfile, 'utf8')).trim(), firstKey)
  assert.equal(run(credentialArgs, {
    ...writers, TEST_CONFIGURED: firstKey, TEST_ADMIN: 'different test password',
  }).status, 3)
  assert.equal(await readFile(administrator, 'utf8'), original)
  for (const filename of [keyfile, administrator, join(config, 'credential-lock.sqlite')]) {
    assert.equal((await stat(filename)).mode & 0o777, 0o600)
  }
})

test('a process interrupted before credential publication can be retried safely', async () => {
  const config = join(root, 'interrupted-config')
  const interrupted = run(credentialArgs, {
    NOMAD_CONFIG_PATH: config, TEST_CONFIGURED: 'c'.repeat(64), TEST_INTERRUPT: '1',
  })
  assert.equal(interrupted.signal, 'SIGKILL')
  const keyfile = join(config, 'app-key')
  await assert.rejects(stat(keyfile), { code: 'ENOENT' })
  await stat(keyfile + '.pending')
  const nextKey = 'd'.repeat(64)
  const retried = run(credentialArgs, { NOMAD_CONFIG_PATH: config, TEST_CONFIGURED: nextKey })
  assert.equal(retried.status, 0, retried.stderr)
  assert.equal((await readFile(keyfile, 'utf8')).trim(), nextKey)
  await assert.rejects(stat(keyfile + '.pending'), { code: 'ENOENT' })
})

test('migrations and seeding exit successfully with Redis offline and preserve the database', () => {
  for (const args of [
    ['build/ace.js', 'migration:run', '--force'],
    ['build/ace.js', 'db:seed'],
    ['build/ace.js', 'db:seed'],
  ]) {
    const command = run(args)
    assert.equal(command.status, 0, command.stderr + command.stdout)
  }
  const db = new Database(dbPath)
  try {
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
    assert.ok(db.prepare('SELECT count(*) AS count FROM adonis_schema').get().count >= 26)
    assert.equal(db.prepare('SELECT count(*) AS count FROM services').get().count, 6)
    db.prepare('UPDATE services SET installed = 1 WHERE service_name = ?').run('nomad_kiwix_server')
  } finally {
    db.close()
  }
})

test('non-loopback listener is blocked even with explicit LAN opt-in before administrator setup', () => {
  for (const optIn of ['true', 'false']) {
    const result = run(['build/bin/server.js'], { HOST: '0.0.0.0', NOMAD_ALLOW_LAN: optIn })
    assert.equal(result.status, 1)
    assert.match(result.stdout + result.stderr, /admin:setup/)
  }
})

test('production boot, authenticated dashboard, CSRF and native service isolation', async () => {
  redis = launch('redis-server', ['--bind', '127.0.0.1', '--port', String(redisPort), '--save', '', '--appendonly', 'no'])
  await awaitCondition(() => redis.output().includes('Ready to accept connections'), redis.output)
  web = launch(process.execPath, ['build/bin/server.js'])
  await awaitCondition(async () => (await request('/api/health')).ok, web.output)
  key = await readFile(join(root, 'config', 'app-key'), 'utf8')
  assert.equal(await (await request('/api/health')).json().then((body) => body.status), 'ok')
  const badHost = await new Promise((resolve, reject) => {
    httpRequest(local + '/api/health', { headers: { Host: 'nomad.invalid' } }, (response) => {
      response.resume()
      resolve(response.statusCode)
    }).on('error', reject).end()
  })
  assert.equal(badHost, 403)
  assert.equal((await request('/home')).status, 302)
  assert.equal((await request('/api/system/services')).status, 401)
  assert.equal((await request('/__transmit/events')).status, 401)
  assert.match(await (await request('/login')).text(), /admin:setup/)

  const setup = run(['--input-type=module', '-e', `
    const { createAdministrator } = await import('./build/app/services/local_credentials.js')
    await createAdministrator(${JSON.stringify(password)})
  `])
  assert.equal(setup.status, 0, setup.stderr + setup.stdout)
  assert.equal((await logIn('incorrect password')).status, 401)
  const result = await logIn()
  assert.equal(result.status, 302, await result.text())
  assert.match(result.headers.getSetCookie().join('; '), /HttpOnly/i)
  const home = await request('/home', { auth: true, remember: true, headers: { Accept: 'text/html' } })
  assert.equal(home.status, 200, home.ok ? undefined : await readFile(join(root, 'logs', 'admin.log'), 'utf8'))
  const html = await home.text()
  assert.match(html, /\/assets\//)
  assert.doesNotMatch(html, /(?:href|src)="https?:\/\//)
  for (const [, asset] of html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)) {
    assert.equal((await request(asset)).status, 200, asset)
  }
  const apps = await request('/settings/apps', { auth: true })
  assert.equal(apps.status, 200)
  assert.match(await apps.text(), /unsupported/)
  assert.deepEqual(await (await request('/api/system/services', { auth: true })).json(), [])
  assert.equal((await request('/api/system/services/install', { auth: true, method: 'POST', headers: { Accept: 'application/json' } })).status, 403)
  const csrf = cookies.get('XSRF-TOKEN')
  assert.ok(csrf)
  const blocked = await request('/api/system/services/install', {
    auth: true, method: 'POST', headers: { 'X-XSRF-TOKEN': csrf, Origin: local },
  })
  assert.equal(blocked.status, 503, await blocked.text())
  assert.equal((await request('/__transmit/subscribe', {
    auth: true, method: 'POST', headers: { Origin: 'http://other.invalid' },
  })).status, 403)
})

test('workers and HTTP shut down on signals, restart with persisted state, and logout invalidates session', async () => {
  assert.ok(web)
  const worker = launch(process.execPath, ['build/ace.js', 'queue:work', '--queue=downloads'])
  await awaitCondition(() => worker.output().includes('Workers ready'), worker.output)
  await stop(worker, 'SIGINT')
  await stop(web)
  web = launch(process.execPath, ['build/bin/server.js'])
  await awaitCondition(async () => (await request('/api/health')).ok, web.output)
  assert.equal(await readFile(join(root, 'config', 'app-key'), 'utf8'), key)
  const db = new Database(dbPath, { readonly: true })
  assert.equal(db.prepare("SELECT installed FROM services WHERE service_name = 'nomad_kiwix_server'").get().installed, 1)
  db.close()

  const form = await request('/logout', { auth: true, remember: true })
  assert.equal(form.status, 200)
  const oldSession = new Map(cookies)
  const logout = await request('/logout', {
    auth: true, remember: true, method: 'POST',
    body: new URLSearchParams({ _csrf: token(await form.text()) }),
  })
  assert.equal(logout.status, 302)
  for (const [name, value] of oldSession) cookies.set(name, value)
  assert.equal((await request('/api/system/services', { auth: true })).status, 401)

  for (let attempt = 0; attempt < 10; attempt++) {
    assert.equal((await logIn('incorrect password')).status, 401)
  }
  const limited = await logIn()
  assert.equal(limited.status, 429)
  assert.ok(Number(limited.headers.get('Retry-After')) > 0)
  await stop(web, 'SIGINT')
  await stop(redis)
})
