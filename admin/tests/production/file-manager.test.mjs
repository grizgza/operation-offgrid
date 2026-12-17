import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { request as httpRequest } from 'node:http'
import { createServer } from 'node:net'
import { scryptSync, createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'

const packageRoot = process.env.NOMAD_RELEASE_TEST_ROOT || process.cwd()
const scratch = await mkdtemp(join(tmpdir(), 'nomad-file-manager-runtime-'))
const shared = join(scratch, 'shared')
const data = join(scratch, 'data')
const config = join(scratch, 'config')
const logs = join(scratch, 'logs')
const redisDir = join(scratch, 'redis')
const termuxHome = join(scratch, 'termux-home')
const password = 'isolated file manager password'
const salt = 'b'.repeat(64)
const cookies = new Map()
let web
let redis
let webPort
let redisPort

async function freePort() {
  const server = createServer()
  await new Promise((resolve, reject) =>
    server.listen(0, '127.0.0.1', resolve).once('error', reject)
  )
  const address = server.address()
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  )
  return address.port
}
function launch(command, args, env) {
  const child = spawn(command, args, { cwd: packageRoot, env, stdio: ['ignore', 'pipe', 'pipe'] })
  child.output = ''
  child.stdout.on('data', (chunk) => {
    child.output = (child.output + chunk).slice(-8000)
  })
  child.stderr.on('data', (chunk) => {
    child.output = (child.output + chunk).slice(-8000)
  })
  return child
}
async function waitFor(predicate, message) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    try {
      if (await predicate()) return
    } catch {}
    await delay(100)
  }
  assert.fail(message)
}
async function request(path, options = {}) {
  const headers = new Headers(options.headers)
  if (options.auth)
    headers.set('Cookie', Array.from(cookies, ([name, value]) => `${name}=${value}`).join('; '))
  const response = await fetch(`http://127.0.0.1:${webPort}${path}`, {
    ...options,
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  })
  if (options.remember)
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0]
      const at = pair.indexOf('=')
      cookies.set(pair.slice(0, at), pair.slice(at + 1))
    }
  return response
}
async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  child.kill('SIGTERM')
  await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(5000)])
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
}

after(async () => {
  await stop(web)
  await stop(redis)
  await rm(scratch, { recursive: true, force: true })
})

test('isolated production File Manager authenticates and streams multi-megabyte files within configured storage', async () => {
  for (const path of [shared, data, config, logs, redisDir, join(data, 'models')])
    await mkdir(path, { recursive: true })
  await mkdir(termuxHome, { recursive: true })
  for (const name of [
    'Books',
    'Documents',
    'Downloads',
    'Music',
    'Photos',
    'ROMs',
    'Software',
    'Videos',
  ])
    await mkdir(join(shared, name), { recursive: true })
  await writeFile(
    join(config, 'storage-locations.json'),
    JSON.stringify({
      assignments: { books: ['removable-A1B2-C3D4'] },
      knownLocations: [
        {
          id: 'removable-A1B2-C3D4',
          label: 'Disconnected SD fixture',
          path: join(termuxHome, 'storage', 'external-1'),
          kind: 'removable',
        },
      ],
    })
  )
  await writeFile(
    join(config, 'administrator'),
    `${salt}:${scryptSync(password, salt, 64).toString('hex')}\n`,
    { mode: 0o600 }
  )
  webPort = await freePort()
  redisPort = await freePort()
  const env = {
    ...process.env,
    HOME: termuxHome,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(webPort),
    REDIS_HOST: '127.0.0.1',
    REDIS_PORT: String(redisPort),
    NOMAD_HOME: scratch,
    NOMAD_STORAGE_PATH: data,
    NOMAD_CONFIG_PATH: config,
    NOMAD_LOG_PATH: logs,
    NOMAD_SHARED_FILES_PATH: shared,
    DB_FILENAME: join(data, 'nomad.db'),
    NOMAD_SERVICE_BACKEND: 'native',
    NOMAD_SECURE_COOKIE: 'false',
    NOMAD_START_WORKER: 'false',
    NOMAD_ALLOW_LAN: 'false',
  }
  delete env.APP_KEY
  const migrate = spawnSync(process.execPath, ['build/ace.js', 'migration:run', '--force'], {
    cwd: packageRoot,
    env,
    encoding: 'utf8',
    timeout: 30_000,
  })
  assert.equal(migrate.status, 0, `${migrate.stdout}\n${migrate.stderr}`)
  const seed = spawnSync(process.execPath, ['build/ace.js', 'db:seed'], {
    cwd: packageRoot,
    env,
    encoding: 'utf8',
    timeout: 30_000,
  })
  assert.equal(seed.status, 0, `${seed.stdout}\n${seed.stderr}`)
  redis = launch(
    'redis-server',
    [
      '--bind',
      '127.0.0.1',
      '--port',
      String(redisPort),
      '--save',
      '',
      '--appendonly',
      'no',
      '--dir',
      redisDir,
    ],
    env
  )
  await waitFor(
    () => redis.output.includes('Ready to accept connections'),
    `Redis did not start: ${redis.output}`
  )
  web = launch(process.execPath, ['build/bin/server.js'], env)
  const origin = `http://127.0.0.1:${webPort}`
  await waitFor(
    async () => (await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) })).ok,
    `N.O.M.A.D. did not start: ${web.output}`
  )
  assert.equal(
    (await request('/files')).status,
    302,
    'File Manager page is protected by administrator authentication'
  )
  const loginPage = await request('/login', { remember: true })
  assert.equal(loginPage.status, 200)
  const html = await loginPage.text()
  const token = html.match(/name="_csrf" value="([^"]+)"/)?.[1]
  assert.ok(token, 'login page exposes its session CSRF token')
  assert.match(html, /Welcome back/)
  assert.match(html, /operation-offgrid-light-transparent\.png/)
  assert.match(html, /operation-offgrid-dark-transparent\.png/)
  assert.match(html, /data-password-toggle/)
  assert.match(html, /href="\/branding\/offgrid-tokens\.css"/)
  assert.match(loginPage.headers.get('content-security-policy'), /script-src 'self'/)
  assert.match(loginPage.headers.get('content-security-policy'), /form-action 'self'/)
  assert.equal(loginPage.headers.get('cache-control'), 'no-store')
  for (const asset of ['/login.css', '/login.js', '/branding/offgrid-tokens.css', '/branding/operation-offgrid-light-transparent.png', '/branding/operation-offgrid-dark-transparent.png']) {
    const response = await request(asset)
    assert.equal(response.status, 200, `${asset} is served locally for offline login`)
  }
  const failedLogin = await request('/login', {
    auth: true,
    remember: true,
    method: 'POST',
    headers: { 'Origin': origin, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password: 'incorrect password', _csrf: token }),
  })
  assert.equal(failedLogin.status, 401)
  assert.match(await failedLogin.text(), /The password did not match/)
  const login = await request('/login', {
    auth: true,
    remember: true,
    method: 'POST',
    headers: { 'Origin': origin, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password, _csrf: token }),
  })
  assert.equal(login.status, 302, await login.text())
  const page = await request('/files', { auth: true })
  assert.equal(page.status, 200)
  assert.match(
    await page.text(),
    /&quot;component&quot;:&quot;file-manager&quot;/,
    'the native manager Inertia page is served'
  )
  const roots = await (await request('/api/file-manager/roots', { auth: true })).json()
  assert.ok(roots.roots.some((root) => root.id === 'downloads:internal-shared'))
  assert.equal(
    roots.roots.find((root) => root.id === 'books:removable-A1B2-C3D4')?.state,
    'disconnected'
  )
  assert.equal(
    roots.roots.some((root) => root.id === 'books:internal-shared'),
    false,
    'an unavailable SD assignment is not silently redirected to internal storage'
  )
  assert.equal(Object.hasOwn(roots.roots[0], 'path'), false)
  assert.equal((await request('/api/file-manager/roots')).status, 401)
  assert.equal(
    (await request('/api/file-manager/list?rootId=books%3Aremovable-A1B2-C3D4', { auth: true }))
      .status,
    410
  )
  const xsrf = decodeURIComponent(cookies.get('XSRF-TOKEN') || '')
  const payload = Buffer.alloc(8 * 1024 * 1024, 0x5a)
  const uploaded = await request(
    '/api/file-manager/upload?rootId=downloads%3Ainternal-shared&path=&name=streamed.bin',
    {
      auth: true,
      method: 'PUT',
      headers: {
        'Origin': origin,
        'X-XSRF-TOKEN': xsrf,
        'Content-Type': 'application/octet-stream',
      },
      body: payload,
    }
  )
  assert.equal(uploaded.status, 201, await uploaded.text())
  assert.deepEqual(await readFile(join(shared, 'Downloads', 'streamed.bin')), payload)
  const download = await request(
    '/api/file-manager/download?rootId=downloads%3Ainternal-shared&path=streamed.bin',
    { auth: true }
  )
  assert.equal(download.status, 200)
  assert.equal(
    createHash('sha256')
      .update(Buffer.from(await download.arrayBuffer()))
      .digest('hex'),
    createHash('sha256').update(payload).digest('hex')
  )
  const sessionCookie = Array.from(cookies, ([name, value]) => `${name}=${value}`).join('; ')
  await new Promise((resolve) => {
    const req = httpRequest(
      `http://127.0.0.1:${webPort}/api/file-manager/upload?rootId=downloads%3Ainternal-shared&path=&name=cancelled.bin`,
      {
        method: 'PUT',
        headers: {
          'Cookie': sessionCookie,
          'Origin': origin,
          'X-XSRF-TOKEN': xsrf,
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(8 * 1024 * 1024),
        },
      },
      (res) => {
        res.resume()
        res.once('end', resolve)
      }
    )
    req.once('error', resolve)
    req.write(Buffer.alloc(1024, 0x31))
    setTimeout(() => req.destroy(), 120)
  })
  await delay(180)
  assert.equal(
    await readFile(join(shared, 'Downloads', 'cancelled.bin')).catch(() => null),
    null,
    'cancelled uploads never appear as completed files'
  )
  assert.equal(
    (await (await import('node:fs/promises')).readdir(join(shared, 'Downloads'))).some((name) =>
      name.startsWith('.nomad-')
    ),
    false,
    'cancelled upload staging files are cleaned up'
  )
  const headers = { 'Origin': origin, 'X-XSRF-TOKEN': xsrf, 'Content-Type': 'application/json' }
  const created = await request('/api/file-manager/folders', {
    auth: true,
    method: 'POST',
    headers,
    body: JSON.stringify({ rootId: 'downloads:internal-shared', path: '', name: 'folder' }),
  })
  assert.equal(created.status, 200, await created.text())
  const collision = await request('/api/file-manager/transfer', {
    auth: true,
    method: 'POST',
    headers,
    body: JSON.stringify({
      rootId: 'downloads:internal-shared',
      sourcePath: 'streamed.bin',
      destinationRootId: 'downloads:internal-shared',
      destinationPath: '',
      mode: 'copy',
    }),
  })
  assert.equal(collision.status, 409, 'copies never overwrite an existing destination')
  const escape = join(shared, 'Downloads', 'outside-link')
  await symlink(join(config, 'administrator'), escape)
  const blocked = await request(
    '/api/file-manager/download?rootId=downloads%3Ainternal-shared&path=outside-link',
    { auth: true }
  )
  assert.equal(blocked.status, 403, 'the configured category root rejects symlink escapes')
  await rm(escape, { force: true })
  assert.equal((await request('/api/health')).status, 200)
})
