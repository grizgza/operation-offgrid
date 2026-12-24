// Isolated HTTP integration test. All databases, credentials and services are disposable.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { randomBytes, scryptSync } from 'node:crypto'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import Database from 'better-sqlite3'

async function port() {
  const server = createServer()
  await new Promise((ok, fail) => server.listen(0, '127.0.0.1', ok).once('error', fail))
  const p = server.address().port
  await new Promise((ok, fail) => server.close(error => error ? fail(error) : ok()))
  return p
}
async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  child.kill('SIGTERM')
  await Promise.race([new Promise(ok => child.once('exit', ok)), delay(6000)])
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
}
async function until(check) {
  for (let i = 0; i < 300; i++) {
    try { if (await check()) return } catch {}
    await delay(100)
  }
  throw Error('Isolated server did not become ready')
}
test('isolated HTTP sessions require CSRF, persist across restart and can be revoked', { timeout: 90000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'offgrid-session-http-'))
  const config = join(root, 'config'), data = join(root, 'data'), logs = join(root, 'logs')
  let redis, web, output = ''
  try {
    for (const dir of [config, data, logs, join(root, 'home'), join(root, 'shared')]) await mkdir(dir, { recursive: true })
    const password = 'isolated test password', salt = 'a'.repeat(64)
    await writeFile(join(config, 'administrator'), salt + ':' + scryptSync(password, salt, 64).toString('hex') + '\n', { mode: 0o600 })
    const db = new Database(join(data, 'nomad.db'))
    db.exec('CREATE TABLE kv_store (key TEXT PRIMARY KEY, value TEXT)')
    db.close()
    const webPort = await port(), redisPort = await port()
    const base = 'http://127.0.0.1:' + webPort
    const env = { ...process.env, HOME: join(root, 'home'), NODE_ENV: 'test', APP_KEY: randomBytes(32).toString('hex'),
      NOMAD_HOME: root, NOMAD_CONFIG_PATH: config, NOMAD_STORAGE_PATH: data, NOMAD_LOG_PATH: logs,
      NOMAD_SHARED_FILES_PATH: join(root, 'shared'), DB_FILENAME: join(data, 'nomad.db'),
      HOST: '127.0.0.1', PORT: String(webPort), REDIS_HOST: '127.0.0.1', REDIS_PORT: String(redisPort),
      NOMAD_SERVICE_BACKEND: 'native', NOMAD_ALLOW_LAN: 'false', NOMAD_SECURE_COOKIE: 'false' }
    delete env.NOMAD_ENV_FILE
    delete env.PREFIX
    function launch(command, args) {
      const child = spawn(command, args, { cwd: resolve(import.meta.dirname, '../..'), env, stdio: ['ignore', 'pipe', 'pipe'] })
      child.stdout.on('data', chunk => { output = (output + chunk).slice(-5000) })
      child.stderr.on('data', chunk => { output = (output + chunk).slice(-5000) })
      return child
    }
    redis = launch('redis-server', ['--bind', '127.0.0.1', '--port', String(redisPort), '--save', '', '--appendonly', 'no', '--dir', root])
    const start = async () => {
      web = launch(process.execPath, ['--import=ts-node-maintained/register/esm', 'bin/server.ts'])
      try { await until(async () => (await fetch(base + '/api/health')).ok) }
      catch { throw Error('Isolated app startup failed: ' + output.replace(/https?:\/\/[^\s]+/g, '[url]')) }
    }
    const request = async (jar, path, options = {}) => {
      const headers = new Headers(options.headers)
      if (jar.size) headers.set('Cookie', [...jar].map(([k, v]) => k + '=' + v).join('; '))
      const response = await fetch(base + path, { ...options, headers, redirect: 'manual' })
      for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(';')[0], split = pair.indexOf('=')
        jar.set(pair.slice(0, split), pair.slice(split + 1))
      }
      return response
    }
    const login = async () => {
      const jar = new Map()
      const page = await request(jar, '/login')
      const csrf = (await page.text()).match(/name="_csrf" value="([^"]+)"/)?.[1]
      assert.ok(csrf, 'login form has CSRF')
      const result = await request(jar, '/login', { method: 'POST', headers: { Origin: base },
        body: new URLSearchParams({ password, _csrf: csrf }) })
      assert.equal(result.status, 302)
      return jar
    }
    const activity = (jar, csrf = true) => request(jar, '/api/session/activity', { method: 'POST',
      headers: { Origin: base, ...(csrf ? { 'X-XSRF-TOKEN': jar.get('XSRF-TOKEN') } : {}) } })
    await start()
    const a = await login(), b = await login()
    assert.equal((await activity(a)).status, 204)
    const registry = new Database(join(config, 'admin-sessions.sqlite'), { readonly: true })
    const activities = () => registry.prepare('SELECT id,activity FROM admin_sessions ORDER BY id').all()
    const beforePolling = activities()
    const diagnostic = await request(a, '/api/system/service-diagnostics')
    assert.equal(diagnostic.status, 200)
    assert.ok((await diagnostic.json()).services.some(service => service.id === 'web'))
    assert.equal((await request(new Map(), '/api/system/service-diagnostics')).status, 401)
    const reviewPath = '/api/application-updates/production/review'
    const review = (jar, headers) => request(jar, reviewPath, { method: 'POST', headers })
    assert.equal((await review(new Map(), { Origin: base })).status, 401, 'production review requires administrator')
    assert.notEqual((await review(a, { Origin: base })).status, 200, 'production review requires CSRF')
    assert.equal((await review(a, { Origin: 'http://example.invalid', 'X-XSRF-TOKEN': a.get('XSRF-TOKEN'),
      'Sec-Fetch-Site': 'cross-site' })).status, 403, 'cross-origin review is rejected')
    assert.equal((await review(a, { Origin: base, 'X-XSRF-TOKEN': a.get('XSRF-TOKEN') })).status, 503,
      'non-Termux runtime cannot review production packages')
    assert.deepEqual(activities(), beforePolling, 'background diagnostics do not extend sessions')
    registry.close()
    assert.notEqual((await activity(a, false)).status, 204, 'CSRF required')
    const oldB = new Map(b)
    await stop(web); await start()
    assert.equal((await activity(a)).status, 204, 'session persists across restart')
    const policy = await request(a, '/api/session/revoke', { method: 'POST',
      headers: { Origin: base, 'X-XSRF-TOKEN': a.get('XSRF-TOKEN'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'all' }) })
    assert.equal(policy.status, 200)
    assert.equal((await activity(oldB)).status, 401, 'revoked cookie cannot access protected endpoint')
    const c = await login()
    const previous = new Map(c)
    const logout = await request(c, '/logout', { method: 'POST',
      headers: { Origin: base, 'X-XSRF-TOKEN': c.get('XSRF-TOKEN') } })
    assert.equal(logout.status, 302)
    assert.equal((await activity(previous)).status, 401, 'logout invalidates the old cookie')
    const d = await login()
    const db2 = new Database(join(config, 'admin-sessions.sqlite'))
    db2.prepare('UPDATE admin_sessions SET activity=? WHERE revoked=0').run(Date.now() - 31 * 60_000)
    db2.close()
    assert.equal((await activity(d)).status, 401, 'expired sessions cannot refresh themselves')
  } finally { await stop(web); await stop(redis); await rm(root, { recursive: true, force: true }) }
})
