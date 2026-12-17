import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { createHash, scryptSync } from 'node:crypto'
import { request as httpRequest } from 'node:http'
import { join } from 'node:path'
import { networkInterfaces, tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { brotliCompressSync, gzipSync, zstdCompressSync } from 'node:zlib'
import Database from 'better-sqlite3'
import JSZip from 'jszip'

const root = await mkdtemp(join(tmpdir(), 'nomad-production-'))
const sharedPath = `${root}-shared`
const fileSharingBytes = Buffer.alloc(4 * 1024 * 1024, 0x4e)
const dbPath = join(root, 'data', 'nomad.db')
const fakeRuntimeBin = join(root, 'fake-runtime-bin')
const password = 'test administrator password'
const owned = new Set()

async function freePort(exclude = []) {
  const server = createServer()
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject))
  const { port } = server.address()
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  if (exclude.includes(port)) return freePort(exclude)
  return port
}

const webPort = await freePort()
const redisPort = await freePort([webPort])
const copypartyPort = await freePort([webPort, redisPort])
const local = `http://127.0.0.1:${webPort}`
const env = {
  ...process.env, NODE_ENV: 'production', HOST: '', PORT: String(webPort),
  PATH: `${fakeRuntimeBin}:${process.env.PATH || ''}`,
  REDIS_PORT: String(redisPort), REDIS_HOST: '127.0.0.1',
  NOMAD_COPYPARTY_PORT: String(copypartyPort),
  NOMAD_HOME: root, NOMAD_STORAGE_PATH: join(root, 'data'), NOMAD_CONFIG_PATH: join(root, 'config'),
  NOMAD_SHARED_FILES_PATH: sharedPath,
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
  const result = await Promise.race([process.exit, delay(15000, null, { ref: false })])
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
  assert.fail(await diagnostics())
}

let redis
let web
let key
let customCardIds = []
let expectedDashboardOrderAfterRestart = []
const cookies = new Map()

async function request(path, options = {}) {
  const headers = new Headers(options.headers)
  if (options.auth) headers.set('Cookie', Array.from(cookies, ([k, v]) => `${k}=${v}`).join('; '))
  let response
  try { response = await fetch(local + path, { ...options, headers, redirect: 'manual', signal: AbortSignal.timeout(4000) }) }
  catch (error) {
    const appLog = await readFile(join(root, 'logs', 'admin.log'), 'utf8').catch(() => '')
    throw new Error(`Request ${options.method || 'GET'} ${path} failed: ${error instanceof Error ? error.message : error}\n${web?.output() || ''}\n${appLog.slice(-4000)}`, { cause: error })
  }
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

async function accessPage() {
  const response = await request('/settings/access', { auth: true, remember: true })
  assert.equal(response.status, 200)
  const body = await response.text()
  const page = body.match(/data-page="([^"]+)"/)?.[1]
  assert.ok(page, 'Expected Inertia access page props')
  return JSON.parse(page.replace(/&quot;/g, '"').replace(/&amp;/g, '&')).props.access
}

async function saveAccess(settings, includeCsrf = true) {
  const headers = { 'Content-Type': 'application/json', Origin: local }
  if (includeCsrf) headers['X-XSRF-TOKEN'] = cookies.get('XSRF-TOKEN')
  return request('/api/settings/access', {
    auth: true, remember: true, method: 'PUT', headers, body: JSON.stringify(settings),
  })
}

async function verifyServiceCardBrowserEdit(cards) {
  const chrome = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  if (!existsSync(chrome)) return false
  const profile = await mkdtemp(join(tmpdir(), 'nomad-chrome-cards-'))
  const browser = launch(chrome, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
  ])
  let socket
  try {
    const activePort = await awaitCondition(async () => {
      try { return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0] } catch { return null }
    }, browser.output)
    const targets = await (await fetch(`http://127.0.0.1:${activePort}/json/list`)).json()
    const target = targets.find((item) => item.type === 'page')
    assert.ok(target?.webSocketDebuggerUrl, 'Chrome exposes a page debugging socket')
    socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }) })
    let nextId = 0
    const pending = new Map()
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (!message.id) return
      const waiter = pending.get(message.id)
      if (waiter) {
        pending.delete(message.id)
        message.error ? waiter.reject(new Error(message.error.message)) : waiter.resolve(message.result)
      }
    })
    const command = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
    const evaluate = async (expression) => {
      const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Browser script failed')
      return result.result?.value
    }
    await command('Page.enable')
    await command('Runtime.enable')
    await command('Network.enable')
    await command('Network.setCookies', { cookies: Array.from(cookies, ([name, value]) => ({ name, value, url: local, path: '/' })) })
    await command('Page.navigate', { url: `${local}/settings/service-cards` })
    await awaitCondition(async () => await evaluate("document.body.innerText.includes('Custom Service Cards')"), async () => `The service card editor did not load in Chrome (${await evaluate('location.href')}): ${(await evaluate('document.body.innerText')).slice(0, 400)}`)
    for (const change of cards) {
      await evaluate(`(() => { const article = [...document.querySelectorAll('article')].find((item) => item.querySelector('h3')?.textContent === ${JSON.stringify(change.before.name)}); const button = [...(article?.querySelectorAll('button') ?? [])].find((item) => item.textContent.trim() === 'Edit'); if (!button) throw new Error('Edit button not found for ${change.before.name}'); button.click(); return true })()`)
      await awaitCondition(async () => await evaluate('Boolean(document.querySelector("form"))'), () => `The ${change.before.name} editor did not open.`)
      await evaluate(`(() => {
        const form = document.querySelector('form');
        const fields = [...form.querySelectorAll('input')];
        const setValue = (element, value, prototype) => { const setter = Object.getOwnPropertyDescriptor(prototype, 'value').set; setter.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); };
        setValue(fields.find((el) => el.type === 'text'), ${JSON.stringify(change.after.name)}, HTMLInputElement.prototype);
        setValue(fields.find((el) => el.type === 'url'), ${JSON.stringify(change.after.url)}, HTMLInputElement.prototype);
        setValue(fields.find((el) => el.type === 'color'), ${JSON.stringify(change.after.accentColor)}, HTMLInputElement.prototype);
        setValue(form.querySelector('textarea'), ${JSON.stringify(change.after.description)}, HTMLTextAreaElement.prototype);
        setValue(form.querySelector('select'), ${JSON.stringify(change.after.icon)}, HTMLSelectElement.prototype);
        const checks = [...form.querySelectorAll('input[type=checkbox]')];
        if (checks[0].checked !== ${JSON.stringify(change.after.openInNewTab)}) checks[0].click();
        if (checks[1].checked !== ${JSON.stringify(change.after.availabilityIndicator)}) checks[1].click();
        const save = [...form.querySelectorAll('button[type=submit]')].find((el) => el.textContent.includes('Save'));
        if (!save) throw new Error('Save button not found');
        save.click();
        return true;
      })()`)
      await awaitCondition(async () => await evaluate(`!document.querySelector('form') && document.querySelector('[role=status]')?.textContent === ${JSON.stringify(`${change.after.name} card saved.`)}`), () => `Clicking Save did not update ${change.before.name} in the card list.`)
      await evaluate(`(() => { const card = [...document.querySelectorAll('article')].find((item) => item.querySelector('h3')?.textContent === ${JSON.stringify(change.after.name)}); if (!card || !card.innerText.includes(${JSON.stringify(change.after.url)})) throw new Error('Updated card not visible immediately'); location.reload(); return true })()`)
      await awaitCondition(async () => await evaluate(`[...document.querySelectorAll('article')].some((item) => item.querySelector('h3')?.textContent === ${JSON.stringify(change.after.name)} && item.innerText.includes(${JSON.stringify(change.after.url)}))`), () => `The ${change.after.name} edit did not persist after reloading Chrome.`)
    }
    return true
  } finally {
    socket?.close()
    browser.child.kill('SIGTERM')
    await browser.exit.catch(() => {})
    await rm(profile, { recursive: true, force: true })
  }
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
  await rm(sharedPath, { recursive: true, force: true })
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
    assert.equal(db.prepare('SELECT count(*) AS count FROM services').get().count, 7)
    db.prepare('UPDATE services SET installed = 1 WHERE service_name = ?').run('nomad_kiwix_server')
  } finally {
    db.close()
  }
})

test('non-loopback listener rejects implicit opt-in and unconfirmed passwordless access', () => {
  for (const optIn of ['true', 'false']) {
    const result = run(['build/bin/server.js'], { HOST: '0.0.0.0', NOMAD_ALLOW_LAN: optIn })
    assert.equal(result.status, 1)
    assert.match(result.stdout + result.stderr, optIn === 'true' ? /Confirm unauthenticated LAN/ : /Non-loopback binding requires/)
  }
})

test('active LAN state follows the bound socket, including a listener before it binds', () => {
  const result = run(['--input-type=module', '-e', `
    import assert from 'node:assert/strict'
    import { once } from 'node:events'
    import { createServer } from 'node:http'
    import { boundToLan, trackHttpListener } from './build/app/services/access_network.js'

    const server = createServer()
    trackHttpListener(server)
    assert.equal(boundToLan(), false)
    for (const [address, expected] of [['127.0.0.1', false], ['0.0.0.0', true]]) {
      server.listen(0, address)
      await once(server, 'listening')
      assert.equal(boundToLan(), expected)
      server.close()
      await once(server, 'close')
      assert.equal(boundToLan(), false)
    }
  `], { HOST: '0.0.0.0' })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

test('production boot, authenticated dashboard, CSRF and native service isolation', async () => {
  redis = launch('redis-server', ['--bind', '127.0.0.1', '--port', String(redisPort), '--save', '', '--appendonly', 'no'])
  await awaitCondition(() => redis.output().includes('Ready to accept connections'), redis.output)
  await mkdir(join(root, 'data', 'models'), { recursive: true })
  await mkdir(fakeRuntimeBin, { recursive: true })
  const ggufKey = Buffer.from('general.architecture'), ggufValue = Buffer.from('llama')
  const validGguf = Buffer.alloc(24 + 8 + ggufKey.length + 4 + 8 + ggufValue.length + 1)
  validGguf.write('GGUF', 0, 'ascii'); validGguf.writeUInt32LE(3, 4); validGguf.writeBigUInt64LE(1n, 8); validGguf.writeBigUInt64LE(1n, 16)
  let ggufOffset = 24
  validGguf.writeBigUInt64LE(BigInt(ggufKey.length), ggufOffset); ggufOffset += 8; ggufKey.copy(validGguf, ggufOffset); ggufOffset += ggufKey.length
  validGguf.writeUInt32LE(8, ggufOffset); ggufOffset += 4; validGguf.writeBigUInt64LE(BigInt(ggufValue.length), ggufOffset); ggufOffset += 8; ggufValue.copy(validGguf, ggufOffset)
  await writeFile(join(root, 'data', 'models', 'fixture-qwen.gguf'), validGguf)
  await writeFile(join(root, 'data', 'models', 'nomic-embed-text-v1.5.Q4_K_M.gguf'), validGguf)
  await writeFile(join(root, 'data', 'models', 'corrupt.gguf'), Buffer.alloc(64, 0x61))
  await writeFile(join(fakeRuntimeBin, 'llama-server'), `#!/usr/bin/env node
import http from 'node:http'
import fs from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
if (process.argv.includes('--version')) { console.log('llama.cpp fixture 1.0'); process.exit(0) }
const arg = (key, fallback) => process.argv.includes(key) ? process.argv[process.argv.indexOf(key) + 1] : fallback
const host = arg('--host', '127.0.0.1'), port = Number(arg('--port', '11434')), model = arg('--alias', 'fixture')
const eventFile = process.env.NOMAD_HOME + '/data/fake-llama-events.json'
const events = () => { try { return JSON.parse(fs.readFileSync(eventFile, 'utf8')) } catch { return { max: 0, active: 0, pid: 0, requests: 0, starts: 0 } } }
const save = (next) => fs.writeFileSync(eventFile, JSON.stringify(next))
const server = http.createServer(async (req, res) => {
  if (req.url === '/health') { res.writeHead(200).end('{"status":"ok"}'); return }
  if (req.url === '/v1/models') { res.writeHead(200, {'content-type':'application/json'}).end(JSON.stringify({data:[{id:model,object:'model'}]})); return }
  if (req.url === '/v1/embeddings') {
    let body=''; for await (const chunk of req) body += chunk
    const count = JSON.parse(body).input.length
    res.writeHead(200, {'content-type':'application/json'}).end(JSON.stringify({data:Array.from({length:count}, (_,index) => ({index,embedding:Array(768).fill(0.125)}))}))
    return
  }
  if (req.url === '/v1/chat/completions') {
    let body=''; for await (const chunk of req) body += chunk
    const payload=JSON.parse(body), state=events(); state.active++; state.max=Math.max(state.max,state.active); state.requests++; state.pid=process.pid; save(state)
    if (payload.stream) {
      res.writeHead(200, {'content-type':'text/event-stream','cache-control':'no-cache'})
      res.write('data: {"choices":[{"delta":{"content":"native "},"finish_reason":null}]}\\n\\n')
      if (payload.messages.some((message) => message.content === 'hold until shutdown')) {
        await new Promise((resolve) => req.socket.once('close', resolve))
      }
      await delay(120)
      if (!res.destroyed) res.write('data: {"choices":[{"delta":{"content":"reply"},"finish_reason":null}]}\\n\\n')
      await delay(120)
      if (!res.destroyed) res.end('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\\n\\ndata: [DONE]\\n\\n')
    } else {
      await delay(120)
      if (!res.destroyed) res.writeHead(200, {'content-type':'application/json'}).end(JSON.stringify({id:'fixture',object:'chat.completion',model,choices:[{index:0,message:{role:'assistant',content:'native reply'},finish_reason:'stop'}]}))
    }
    const current=events(); current.active=Math.max(0,current.active-1); save(current)
    return
  }
  res.writeHead(404).end()
})
const startState=events(); startState.starts++; startState.pid=process.pid; save(startState)
server.listen(port, host)
` , { mode: 0o700 })
  web = launch(process.execPath, ['build/bin/server.js'], { PATH: `${fakeRuntimeBin}:${process.env.PATH}` })
  await awaitCondition(async () => (await request('/api/health')).ok, web.output)
  key = await readFile(join(root, 'config', 'app-key'), 'utf8')
  const initialHealth = await request('/api/health')
  assert.equal((await initialHealth.json()).status, 'ok')
  assert.match(initialHealth.headers.get('X-Nomad-Instance'), /^[0-9a-f-]{36}$/)


  const badHost = await new Promise((resolve, reject) => {
    httpRequest(local + '/api/health', { headers: { Host: 'nomad.invalid' } }, (response) => {
      response.resume()
      resolve(response.statusCode)
    }).on('error', reject).end()
  })
  assert.equal(badHost, 403)
  const initialHome = await request('/home')
  assert.equal(initialHome.status, 200, await readFile(join(root, 'logs', 'admin.log'), 'utf8').catch(() => web.output()))
  assert.equal((await request('/api/system/services')).status, 200)
  const kiwixInfo = await request('/api/kiwix')
  assert.ok([200, 503].includes(kiwixInfo.status), 'Kiwix may be available through a native package on Termux')
  if (kiwixInfo.status === 200) {
    assert.ok(['running', 'stopped'].includes((await kiwixInfo.json()).status))
  }
  assert.equal((await request('/api/system/services/install', {
    method: 'POST', headers: { Origin: 'http://other.invalid' },
  })).status, 403)
  const loginPage = await request('/login')
  assert.equal(loginPage.status, 302)
  assert.equal(loginPage.headers.get('Location'), '/home')
  const fresh = await accessPage()
  assert.equal(fresh.authEnabled, false)
  assert.equal(fresh.lanEnabled, false)
  assert.equal(fresh.activeLan, false)
  assert.match(fresh.listeningAddress, /^http:\/\/127\.0\.0\.1:/)
  assert.equal(fresh.localAccessAddress, `http://127.0.0.1:${webPort}`)
  assert.equal(fresh.restartRequired, false)
  assert.equal((await saveAccess({ ...fresh, restart: true })).status, 503,
    'unsupported hosts cannot persist settings through a Save & Restart request')
  assert.equal((await accessPage()).revision, fresh.revision)
  assert.equal((await saveAccess({ ...fresh, lanEnabled: true }, false)).status, 403)
  assert.equal((await saveAccess({ ...fresh, lanEnabled: true })).status, 400)
  assert.equal((await saveAccess({ ...fresh, authEnabled: true })).status, 400)

  const salt = 'a'.repeat(64)
  const legacy = salt + ':' + scryptSync(password, salt, 64).toString('hex')
  const file = join(root, 'config', 'administrator')
  await writeFile(file, legacy + '\n', { flag: 'wx', mode: 0o600 })
  assert.equal((await request('/home')).status, 302)
  assert.equal((await request('/api/system/services')).status, 401)
  assert.equal((await request('/__transmit/events')).status, 401)
  assert.equal(await readFile(file, 'utf8'), legacy + '\n')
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
  const nativeServices = await (await request('/api/system/services', { auth: true })).json()
  const inferenceService = nativeServices.find((service) => service.service_name === 'nomad_ollama')
  assert.equal(inferenceService?.status, 'stopped')
  assert.equal((await request('/api/system/services/install', { auth: true, method: 'POST', headers: { Accept: 'application/json' } })).status, 403)
  const csrf = cookies.get('XSRF-TOKEN')
  assert.ok(csrf)
  const postHeaders = { Origin: local, 'X-XSRF-TOKEN': csrf, 'Content-Type': 'application/json' }
  const fileSharingInstall = await request('/api/system/services/install', {
    auth: true, method: 'POST', headers: postHeaders,
    body: JSON.stringify({ service_name: 'nomad_file_sharing' }),
  })
  assert.equal(fileSharingInstall.status, 200, await fileSharingInstall.text())
  const fileSharingInfo = await (await request('/api/file-sharing', { auth: true })).json()
  assert.equal(fileSharingInfo.version, '1.20.29')
  assert.equal(fileSharingInfo.status, 'running')
  assert.equal(fileSharingInfo.port, copypartyPort)
  const fileSharingPage = await request('/settings/file-sharing', { auth: true })
  assert.equal(fileSharingPage.status, 200)
  assert.match(await fileSharingPage.text(), /1\.20\.29/)
  assert.match(await (await request('/home', { auth: true })).text(), /File Sharing/)
  const unauthenticatedFileUi = await request('/file-manager/')
  assert.equal(unauthenticatedFileUi.status, 302, 'File Sharing requires Command Center authentication')
  assert.equal(unauthenticatedFileUi.headers.get('location'), '/login')
  assert.equal((await request('/api/file-sharing')).status, 401, 'File Sharing status API requires administrator authentication')
  const fileUi = await request('/file-manager/', { auth: true })
  assert.equal(fileUi.status, 200)
  const copypartyHtml = await fileUi.text()
  assert.match(copypartyHtml, /File Name/)
  assert.match(copypartyHtml, /\/file-manager\/\.cpr\/w\/browser\.js/)
  assert.doesNotMatch(copypartyHtml, /(?:fonts\.googleapis\.com|cdnjs\.cloudflare\.com)/i)
  const folderForm = new FormData()
  folderForm.set('act', 'mkdir')
  folderForm.set('name', 'gateway-created')
  const folderCreate = await request('/file-manager/Downloads/', {
    auth: true, method: 'POST', headers: { Origin: local }, body: folderForm,
  })
  assert.ok([200, 201].includes(folderCreate.status), await folderCreate.text())
  assert.equal((await stat(join(sharedPath, 'Downloads', 'gateway-created'))).isDirectory(), true,
    'Copyparty multipart folder operations stream through the gateway')

  const uploadViaUp2k = async (name, bytes, resumeAfterFirstChunk = false) => {
    const chunkSize = 1024 * 1024
    const hashes = []
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      hashes.push(createHash('sha512').update(bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length))).digest().subarray(0, 33).toString('base64url'))
    }
    const handshake = { name, size: bytes.length, lmod: Math.floor(Date.now() / 1000), life: null, hash: hashes }
    const sendHandshake = () => request('/file-manager/Downloads/', {
      auth: true, method: 'POST', headers: { Origin: local, 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(handshake),
    })
    let response = await sendHandshake()
    const handshakeBody = await response.text()
    assert.equal(response.status, 200, `up2k handshake must pass through the gateway: ${handshakeBody}`)
    let session = JSON.parse(handshakeBody)
    assert.equal(session.name, name)
    assert.equal(session.hash.length, hashes.length)
    const uploadChunk = async (index) => {
      const start = index * chunkSize
      const chunk = bytes.subarray(start, Math.min(start + chunkSize, bytes.length))
      const uploaded = await request('/file-manager/Downloads/', {
        auth: true, method: 'POST',
        headers: {
          Origin: local, 'Content-Type': 'application/octet-stream',
          'X-Up2k-Hash': hashes[index], 'X-Up2k-Wark': session.wark,
        },
        body: chunk,
      })
      assert.equal(uploaded.status, 200, `up2k chunk ${index} must be accepted: ${await uploaded.text()}`)
    }

    let firstUnsent = 0
    for (; firstUnsent < hashes.length; firstUnsent++) {
      await uploadChunk(firstUnsent)
      if (resumeAfterFirstChunk && firstUnsent === 0 && hashes.length > 1) {
        firstUnsent++
        break
      }
    }
    if (resumeAfterFirstChunk && firstUnsent < hashes.length) {
      response = await sendHandshake()
      const resumedBody = await response.text()
      assert.equal(response.status, 200, `resumed up2k handshake must pass through the gateway: ${resumedBody}`)
      session = JSON.parse(resumedBody)
      assert.deepEqual(session.hash, hashes.slice(firstUnsent), 'resume handshake requests only the missing chunks')
      for (let index = firstUnsent; index < hashes.length; index++) await uploadChunk(index)
    }
    response = await sendHandshake()
    const completedBody = await response.text()
    assert.equal(response.status, 200, `up2k final handshake must pass through the gateway: ${completedBody}`)
    const completed = JSON.parse(completedBody)
    assert.deepEqual(completed.hash, [], 'final handshake confirms that no chunks are missing')
    const saved = await readFile(join(sharedPath, 'Downloads', name))
    assert.equal(createHash('sha256').update(saved).digest('hex'), createHash('sha256').update(bytes).digest('hex'))
  }
  await uploadViaUp2k('gateway-up2k-small.bin', Buffer.from('actual Copyparty up2k small upload'))
  const up2kLargeBytes = Buffer.alloc(2 * 1024 * 1024 + 137)
  up2kLargeBytes.fill(0x51, 0, 1024 * 1024)
  up2kLargeBytes.fill(0x52, 1024 * 1024, 2 * 1024 * 1024)
  up2kLargeBytes.fill(0x53, 2 * 1024 * 1024)
  await uploadViaUp2k('gateway-up2k-large-resume.bin', up2kLargeBytes, true)

  const fileUpload = await request('/file-manager/Downloads/gateway-large.bin', {
    auth: true, method: 'PUT', headers: { Origin: local }, body: fileSharingBytes,
  })
  assert.ok([200, 201].includes(fileUpload.status), await fileUpload.text())
  const fileDownload = await request('/file-manager/Downloads/gateway-large.bin', { auth: true })
  assert.equal(fileDownload.status, 200)
  assert.deepEqual(Buffer.from(await fileDownload.arrayBuffer()), fileSharingBytes)
  const fileRange = await request('/file-manager/Downloads/gateway-large.bin', { auth: true, headers: { Range: 'bytes=0-15' } })
  assert.equal(fileRange.status, 206)
  assert.equal((await fileRange.arrayBuffer()).byteLength, 16)
  assert.equal((await request('/file-manager/Downloads/no-origin.bin', { auth: true, method: 'PUT', body: 'blocked' })).status, 403,
    'gateway writes require an explicit same-origin Origin header')
  assert.equal((await request('/file-manager/Downloads/csrf-check.txt', { auth: true, method: 'PUT', headers: { Origin: 'http://other.invalid' }, body: 'blocked' })).status, 403,
    'gateway writes reject foreign origins')
  assert.equal((await request('/api/file-sharing', { auth: true, method: 'POST', headers: { Origin: local, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'stop' }) })).status, 403,
    'File Sharing management controls retain N.O.M.A.D. CSRF protection')
  assert.deepEqual((await readdir(join(sharedPath, 'Downloads'))).sort(), [
    'gateway-created', 'gateway-large.bin', 'gateway-up2k-large-resume.bin', 'gateway-up2k-small.bin',
  ])
  assert.equal((await request('/api/custom-service-cards', { auth: true, method: 'POST', headers: { Origin: local, 'Content-Type': 'application/json' }, body: '{}' })).status, 403,
    'custom card mutations require CSRF')
  assert.equal((await request('/api/custom-service-cards', { auth: true, method: 'POST', headers: { ...postHeaders, Origin: 'http://other.invalid' }, body: '{}' })).status, 403,
    'custom card mutations reject foreign origins')
  assert.equal((await request('/api/custom-service-cards')).status, 401, 'custom card APIs require administrator authentication')
  const serviceCardSettingsPage = await request('/settings/service-cards', { auth: true, headers: { Accept: 'text/html' } })
  assert.equal(serviceCardSettingsPage.status, 200)
  const pageData = (await serviceCardSettingsPage.text()).match(/data-page="([^"]+)"/)?.[1]
  assert.ok(pageData, 'service card editor exposes its server-provided page properties')
  const decodedPageData = JSON.parse(pageData.replace(/&quot;/g, '"').replace(/&amp;/g, '&'))
  assert.ok(Object.hasOwn(decodedPageData.props, 'detectedLanIp'), 'Plex template receives LAN address detection from the backend')
  assert.ok(decodedPageData.props.detectedLanIp === null || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(decodedPageData.props.detectedLanIp), 'detected address is a private LAN IPv4 address or null')

  const cardPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jLZ8AAAAASUVORK5CYII=', 'base64')
  const plexForm = new FormData()
  for (const [name, value] of Object.entries({
    name: 'Plex', description: 'Local media server', url: 'http://203.0.113.10', port: '32400',
    icon: 'IconDeviceTv', accentColor: '#E5A00D', openInNewTab: 'true', availabilityIndicator: 'true',
  })) plexForm.set(name, value)
  plexForm.set('iconFile', new Blob([cardPng], { type: 'image/png' }), 'plex.png')
  const plexResponse = await request('/api/custom-service-cards', { auth: true, method: 'POST', headers: { Origin: local, 'X-XSRF-TOKEN': csrf }, body: plexForm })
  assert.equal(plexResponse.status, 201, await plexResponse.clone().text())
  const plexCard = (await plexResponse.json()).card
  assert.equal(plexCard.url, 'http://203.0.113.10:32400/')
  assert.equal(plexCard.port, 32400)
  assert.equal(plexCard.icon, 'IconDeviceTv')
  assert.equal(plexCard.openInNewTab, true)
  assert.equal(plexCard.availabilityIndicator, true)
  const anonymousPlexCheck = await request(`/api/custom-service-cards/${plexCard.id}/check-availability`)
  assert.ok([401, 404].includes(anonymousPlexCheck.status),
    'Plex reachability checks are hidden or rejected without administrator authentication')
  const plexAvailability = await request(`/api/custom-service-cards/${plexCard.id}/check-availability`, {
    auth: true, method: 'POST', headers: { Origin: local, 'X-XSRF-TOKEN': csrf, 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'http://127.0.0.1:32400/identity' }),
  })
  assert.equal(plexAvailability.status, 200, await plexAvailability.clone().text())
  const plexAvailabilityResult = (await plexAvailability.json()).result
  assert.equal(plexAvailabilityResult.status, 'offline')
  assert.match(plexAvailabilityResult.message, /private LAN address|hostname lookup|local network/i,
    'the check uses the saved Plex URL, ignores a client-supplied target, and reports actionable local reachability')
  const iconResponse = await request(plexCard.customIconUrl, { auth: true })
  assert.equal(iconResponse.status, 200)
  assert.match(iconResponse.headers.get('content-type'), /image\/png/)
  assert.equal(iconResponse.headers.get('x-content-type-options'), 'nosniff')
  const invalidScheme = await request('/api/custom-service-cards', { auth: true, method: 'POST', headers: postHeaders, body: JSON.stringify({
    name: 'Bad link', url: 'javascript:alert(1)', icon: 'IconWorld', accentColor: '#4D5530', openInNewTab: true, availabilityIndicator: false,
  }) })
  assert.equal(invalidScheme.status, 400)
  const invalidIcon = new FormData()
  for (const [name, value] of Object.entries({
    name: 'Bad image', description: '', url: 'http://library.local', port: '', icon: 'IconWorld',
    accentColor: '#4D5530', openInNewTab: 'true', availabilityIndicator: 'false',
  })) invalidIcon.set(name, value)
  invalidIcon.set('iconFile', new Blob(['<svg onload="alert(1)"></svg>'], { type: 'image/png' }), 'invalid.png')
  assert.equal((await request('/api/custom-service-cards', { auth: true, method: 'POST', headers: { Origin: local, 'X-XSRF-TOKEN': csrf }, body: invalidIcon })).status, 400)

  const secondCardResponse = await request('/api/custom-service-cards', { auth: true, method: 'POST', headers: postHeaders, body: JSON.stringify({
    name: 'Library', description: '<script>alert(1)</script>', url: 'https://library.local', port: null,
    icon: 'IconBooks', accentColor: '#336699', openInNewTab: false, availabilityIndicator: false,
  }) })
  assert.equal(secondCardResponse.status, 201, await secondCardResponse.clone().text())
  const libraryCard = (await secondCardResponse.json()).card
  customCardIds = [plexCard.id, libraryCard.id]
  assert.equal(libraryCard.url, 'https://library.local/')
  assert.equal(libraryCard.openInNewTab, false)
  const cardsPage = await request('/home', { auth: true, headers: { Accept: 'text/html' } })
  const cardsHtml = await cardsPage.text()
  assert.match(cardsHtml, /Plex/)
  assert.match(cardsHtml, /203\.0\.113\.10:32400/)
  assert.doesNotMatch(cardsHtml, /<script>alert\(1\)<\/script>/)
  const serviceCards = await (await request('/api/custom-service-cards', { auth: true })).json()
  assert.deepEqual(serviceCards.cards.map((card) => card.name), ['Plex', 'Library'])
  assert.equal((await request('/api/dashboard-cards/order')).status, 401, 'global dashboard ordering requires administrator authentication')
  const dashboardOrderResponse = await request('/api/dashboard-cards/order', { auth: true })
  assert.equal(dashboardOrderResponse.status, 200)
  const dashboardOrder = (await dashboardOrderResponse.json()).keys
  assert.ok(dashboardOrder.some((key) => key.startsWith('service:')), `global order includes registered services: ${dashboardOrder.join(', ')}`)
  for (const key of ['system:maps', `custom:${plexCard.id}`, `custom:${libraryCard.id}`]) {
    assert.ok(dashboardOrder.includes(key), `global ordering includes ${key}`)
  }
  assert.equal((await request('/api/dashboard-cards/reorder', { auth: true, method: 'POST', headers: { Origin: local, 'Content-Type': 'application/json' }, body: JSON.stringify({ keys: dashboardOrder }) })).status, 403,
    'global order mutations retain CSRF protection')
  const plexKey = `custom:${plexCard.id}`
  const mixedDashboardOrder = [...dashboardOrder.filter((key) => key !== plexKey)]
  mixedDashboardOrder.splice(1, 0, plexKey)
  expectedDashboardOrderAfterRestart = mixedDashboardOrder
  const dashboardPostHeaders = { Origin: local, 'X-XSRF-TOKEN': csrf, 'Content-Type': 'application/json' }
  const savedDashboardOrderResponse = await request('/api/dashboard-cards/reorder', {
    auth: true, method: 'POST', headers: dashboardPostHeaders, body: JSON.stringify({ keys: mixedDashboardOrder }),
  })
  assert.equal(savedDashboardOrderResponse.status, 200, await savedDashboardOrderResponse.clone().text())
  assert.deepEqual((await savedDashboardOrderResponse.json()).keys, mixedDashboardOrder, 'mixed built-in and custom order is saved as one list')
  const reorder = await request('/api/custom-service-cards/reorder', { auth: true, method: 'POST', headers: postHeaders, body: JSON.stringify({ ids: [libraryCard.id, plexCard.id] }) })
  assert.equal(reorder.status, 200, await reorder.clone().text())
  assert.deepEqual((await reorder.json()).cards.map((card) => card.id), [libraryCard.id, plexCard.id])
  const editPlex = new FormData()
  for (const [name, value] of Object.entries({
    name: 'Plex', description: 'Edited media server', url: 'http://plex.local/web', port: '32400',
    icon: 'IconWorld', accentColor: '#E5A00D', openInNewTab: '1', availabilityIndicator: '0',
  })) editPlex.set(name, value)
  const editedPlexResponse = await request(`/api/custom-service-cards/${plexCard.id}`, { auth: true, method: 'PUT', headers: { Origin: local, 'X-XSRF-TOKEN': csrf }, body: editPlex })
  assert.equal(editedPlexResponse.status, 200, await editedPlexResponse.clone().text())
  const editedPlex = (await editedPlexResponse.json()).card
  assert.deepEqual({ name: editedPlex.name, description: editedPlex.description, url: editedPlex.url, port: editedPlex.port, icon: editedPlex.icon, accentColor: editedPlex.accentColor, openInNewTab: editedPlex.openInNewTab, availabilityIndicator: editedPlex.availabilityIndicator }, {
    name: 'Plex', description: 'Edited media server', url: 'http://plex.local:32400/web', port: 32400, icon: 'IconWorld', accentColor: '#E5A00D', openInNewTab: true, availabilityIndicator: false,
  }, 'Plex edits accept numeric checkbox values and return normalized booleans')
  assert.equal((await request(plexCard.customIconUrl, { auth: true })).status, 404, 'selecting a built-in icon removes the replaced custom PNG')
  const editLibrary = new FormData()
  for (const [name, value] of Object.entries({
    name: 'Library edited', description: 'Updated custom service', url: 'https://library.local/books', port: '',
    icon: 'IconBooks', accentColor: '#445566', openInNewTab: '0', availabilityIndicator: '1',
  })) editLibrary.set(name, value)
  const editedLibraryResponse = await request(`/api/custom-service-cards/${libraryCard.id}`, { auth: true, method: 'PUT', headers: { Origin: local, 'X-XSRF-TOKEN': csrf }, body: editLibrary })
  assert.equal(editedLibraryResponse.status, 200, await editedLibraryResponse.clone().text())
  const editedLibrary = (await editedLibraryResponse.json()).card
  assert.deepEqual({ name: editedLibrary.name, description: editedLibrary.description, url: editedLibrary.url, icon: editedLibrary.icon, accentColor: editedLibrary.accentColor, openInNewTab: editedLibrary.openInNewTab, availabilityIndicator: editedLibrary.availabilityIndicator }, {
    name: 'Library edited', description: 'Updated custom service', url: 'https://library.local/books', icon: 'IconBooks', accentColor: '#445566', openInNewTab: false, availabilityIndicator: true,
  }, 'generic edits update editable fields and normalize numeric checkbox values')
  const restoreCardFixtures = async () => {
    for (const [id, values] of [
    [plexCard.id, { name: 'Plex', description: 'Local media server', url: 'http://plex.local:32400/', port: '32400', icon: 'IconWorld', accentColor: '#E5A00D', openInNewTab: 'true', availabilityIndicator: 'true' }],
      [libraryCard.id, { name: 'Library', description: 'Local library', url: 'https://library.local/', port: '', icon: 'IconBooks', accentColor: '#336699', openInNewTab: 'false', availabilityIndicator: 'false' }],
    ]) {
      const restore = new FormData()
      for (const [name, value] of Object.entries(values)) restore.set(name, value)
      assert.equal((await request(`/api/custom-service-cards/${id}`, { auth: true, method: 'PUT', headers: { Origin: local, 'X-XSRF-TOKEN': csrf }, body: restore })).status, 200, 'restore the isolated browser workflow fixture')
    }
  }
  try {
    await restoreCardFixtures()
    const browserEditVerified = await verifyServiceCardBrowserEdit([
      { before: { name: 'Plex' }, after: { name: 'Plex browser edit', description: 'Saved from Chrome', url: 'http://plex.local:32400/browser-edit', icon: 'IconDeviceTv', accentColor: '#AABBCC', openInNewTab: false, availabilityIndicator: true } },
      { before: { name: 'Library' }, after: { name: 'Library browser edit', description: 'Saved from Chrome too', url: 'https://library.local/browser-edit', icon: 'IconBooks', accentColor: '#556677', openInNewTab: true, availabilityIndicator: false } },
    ])
    if (process.platform === 'darwin' && existsSync(process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')) assert.equal(browserEditVerified, true, 'the regression test exercised the real Chrome edit form and Save buttons')
  } finally {
    await restoreCardFixtures()
  }

  const nativeStatus = await request('/api/ollama/runtime-status', { auth: true })
  assert.equal(nativeStatus.status, 200)
  const initialRuntime = await nativeStatus.json()
  assert.equal(initialRuntime.mode, 'native')
  assert.ok(['stopped', 'starting', 'ready', 'stopping', 'error'].includes(initialRuntime.lifecycle.phase))
  assert.equal(initialRuntime.lifecycle.pid, null)
  const nativeManagement = await request('/api/ollama/native-models', { auth: true })
  assert.equal(nativeManagement.status, 200, await nativeManagement.clone().text())
  const managementBody = await nativeManagement.json()
  assert.equal(managementBody.catalog.length, 4)
  assert.equal(managementBody.catalog.find((item) => item.id === 'qwen2.5-1.5b-q4km').revision, '91cad51170dc346986eccefdc2dd33a9da36ead9')
  const lightweight = managementBody.catalog.find((item) => item.id === 'qwen2.5-0.5b-q4km')
  assert.equal(lightweight.sizeBytes, 491_400_032)
  assert.equal(lightweight.sha256, '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db')
  const qwen3b = managementBody.catalog.find((item) => item.id === 'qwen2.5-3b-q4km')
  assert.equal(qwen3b.revision, '7dabda4d13d513e3e842b20f0d435c732f172cbe')
  assert.equal(qwen3b.sizeBytes, 2_104_932_768)
  assert.equal(qwen3b.sha256, '626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d')
  assert.ok(managementBody.availableStorageBytes > 0)
  assert.deepEqual(managementBody.installed.map((item) => item.name), ['fixture-qwen.gguf', 'nomic-embed-text-v1.5.Q4_K_M.gguf'])
  const validUpload = new FormData()
  validUpload.append('model', new Blob([validGguf]), 'imported-local-0.5b-Q4_K_M.gguf')
  const imported = await request('/api/ollama/native-models/import', { auth: true, method: 'POST', headers: { Origin: local, 'X-XSRF-TOKEN': csrf }, body: validUpload })
  const importedText = await imported.text()
  assert.equal(imported.status, 200, importedText)
  const importedBody = JSON.parse(importedText)
  assert.equal(importedBody.model.details.format, 'gguf')
  assert.equal(importedBody.model.details.quantization, 'Q4_K_M')
  const verifyImported = await request('/api/ollama/native-models/verify', { auth: true, method: 'POST', headers: { Origin: local, 'X-XSRF-TOKEN': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: importedBody.model.name }) })
  assert.equal(verifyImported.status, 200)
  assert.match((await verifyImported.json()).sha256, /^[a-f0-9]{64}$/)
  const invalidUpload = new FormData()
  invalidUpload.append('model', new Blob(['bad model bytes']), 'invalid.gguf')
  assert.equal((await request('/api/ollama/native-models/import', { auth: true, method: 'POST', headers: { Origin: local, 'X-XSRF-TOKEN': csrf }, body: invalidUpload })).status, 422)
  assert.equal((await request('/api/ollama/models', { auth: true, method: 'DELETE', headers: { Origin: local, 'X-XSRF-TOKEN': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: '../outside.gguf', confirmed: true }) })).status, 400)
  const importedChat = await request('/api/ollama/chat', { auth: true, method: 'POST', headers: { Origin: local, 'X-XSRF-TOKEN': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: importedBody.model.name, messages: [{ role: 'user', content: 'imported model inference' }] }) })
  assert.equal(importedChat.status, 200)
  const removeImported = await request('/api/ollama/models', { auth: true, method: 'DELETE', headers: { Origin: local, 'X-XSRF-TOKEN': csrf, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: importedBody.model.name, confirmed: true }) })
  assert.equal(removeImported.status, 200)
  assert.equal((await request('/api/ollama/runtime-status', { auth: true }).then((res) => res.json())).running, false, 'deleting an active model unloads its inference process')
  assert.equal((await request('/api/system/settings', {auth:true,method:'PATCH',headers:postHeaders,body:JSON.stringify({key:'ai.nativeModel',value:'../outside.gguf'})})).status, 400)
  assert.equal((await request('/api/system/settings', {auth:true,method:'PATCH',headers:postHeaders,body:JSON.stringify({key:'ai.nativeModel',value:'fixture-qwen.gguf'})})).status, 200)
  assert.equal((await request('/api/ollama/installed-models', { auth: true })).status, 200)
  assert.equal((await request('/api/system/settings', {auth:true,method:'PATCH',headers:postHeaders,body:JSON.stringify({key:'ai.nativeIdleSeconds',value:1})})).status, 200)
  const nativeChat = await request('/api/ollama/chat', { auth: true, method: 'POST', headers: postHeaders, body: JSON.stringify({ model: 'fixture-qwen.gguf', messages: [{role:'user',content:'Say hello'}] }) })
  const nativeChatBody = await nativeChat.json()
  assert.equal(nativeChat.status, 200, JSON.stringify(nativeChatBody))
  assert.equal(nativeChatBody.message.content, 'native reply')
  const afterNativeChat = await (await request('/api/ollama/runtime-status', { auth: true })).json()
  assert.equal(afterNativeChat.lifecycle.phase, 'ready')
  assert.ok(afterNativeChat.lifecycle.pid > 0)
  assert.ok(afterNativeChat.lifecycle.lastRequestDurationMs >= 100)
  assert.equal(afterNativeChat.lifecycle.lastExit.unexpected, false, 'prior model unloads are recorded as intentional')
  const streamedChat = await request('/api/ollama/chat', { auth: true, method: 'POST', headers: postHeaders, body: JSON.stringify({ model: 'fixture-qwen.gguf', stream: true, messages: [{role:'user',content:'Say hello'}] }) })
  assert.equal(streamedChat.status, 200)
  const streamText = await streamedChat.text()
  assert.match(streamText, /native /)
  assert.match(streamText, /reply/)
  let afterStream
  afterStream = await (await request('/api/ollama/runtime-status', { auth: true })).json()
  assert.ok(afterStream.lifecycle.lastFirstTokenMs >= 0)
  const warmPid = afterStream.lifecycle.pid
  await delay(700)
  const timerResetRequest = await request('/api/ollama/chat', { auth:true, method:'POST', headers:postHeaders, body:JSON.stringify({model:'fixture-qwen.gguf',messages:[{role:'user',content:'reset idle timer'}]}) })
  assert.equal(timerResetRequest.status, 200)
  await delay(450)
  const afterTimerReset = await (await request('/api/ollama/runtime-status', { auth:true })).json()
  assert.equal(afterTimerReset.lifecycle.pid, warmPid, 'a new request resets the unload deadline and reuses the resident model')
  assert.equal(afterTimerReset.lifecycle.phase, 'ready')
  const canceled = new AbortController()
  const cancelRequest = fetch(local + '/api/ollama/chat', { method:'POST', headers:{...postHeaders, Cookie:Array.from(cookies, ([k,v]) => `${k}=${v}`).join('; ')}, body:JSON.stringify({model:'fixture-qwen.gguf',stream:true,messages:[{role:'user',content:'cancel test'}]}), signal:canceled.signal })
  const cancelResponse = await cancelRequest
  const cancelReader = cancelResponse.body.getReader()
  await cancelReader.read()
  canceled.abort()
  await assert.rejects(cancelReader.read())
  const embedding = await request('/api/ollama/embeddings', {auth:true,method:'POST',headers:postHeaders,body:JSON.stringify({model:'nomic-embed-text:v1.5',input:['offline embedding fixture']})})
  const embeddingBody = await embedding.json()
  assert.equal(embedding.status, 200, JSON.stringify(embeddingBody))
  const vectors = embeddingBody.embeddings
  assert.equal(vectors.length, 1)
  assert.equal(vectors[0].length, 768)
  assert.equal((await request('/api/system/settings', {auth:true,method:'PATCH',headers:postHeaders,body:JSON.stringify({key:'ai.nativeEmbeddingModel',value:'fixture-qwen.gguf'})})).status, 200)
  const configuredEmbedding = await request('/api/ollama/embeddings', {auth:true,method:'POST',headers:postHeaders,body:JSON.stringify({model:'nomic-embed-text:v1.5',input:['selected embedding model']})})
  assert.equal(configuredEmbedding.status, 200, await configuredEmbedding.clone().text())
  const modelDetails = (await (await request('/api/ollama/installed-models',{auth:true})).json()).find((item) => item.name === 'fixture-qwen.gguf')
  assert.equal(modelDetails.details.format, 'gguf')
  assert.ok(modelDetails.size > 0)
  const concurrent = await Promise.all(Array.from({length:3}, () => request('/api/ollama/chat', {auth:true,method:'POST',headers:postHeaders,body:JSON.stringify({model:'fixture-qwen.gguf',messages:[{role:'user',content:'one'}]})})))
  assert.deepEqual(concurrent.map((response) => response.status), [200,200,200])
  assert.equal(JSON.parse(await readFile(join(root,'data','fake-llama-events.json'),'utf8')).max, 1)
  await awaitCondition(async () => !(await (await request('/api/ollama/runtime-status',{auth:true})).json()).running, web.output)
  const missingModel = await request('/api/ollama/chat', {auth:true,method:'POST',headers:postHeaders,body:JSON.stringify({model:'missing.gguf',messages:[{role:'user',content:'hello'}]})})
  assert.equal(missingModel.status, 404)
  const unsupported = await request('/api/ollama/models', {auth:true,method:'POST',headers:postHeaders,body:JSON.stringify({model:'any-model'})})
  assert.equal(unsupported.status, 400)
  assert.match((await unsupported.json()).message, /pinned download catalog/)
  const unsupportedDelete = await request('/api/ollama/models', {auth:true,method:'DELETE',headers:postHeaders,body:JSON.stringify({model:'fixture-qwen.gguf'})})
  assert.equal(unsupportedDelete.status, 400)
  assert.match((await unsupportedDelete.json()).message, /Confirm model removal/)
  const startControl = async (action) => request('/api/system/services/affect', {auth:true,method:'POST',headers:postHeaders,body:JSON.stringify({service_name:'nomad_ollama',action})})
  assert.equal((await startControl('start')).status, 200)
  const initialStarts = JSON.parse(await readFile(join(root,'data','fake-llama-events.json'),'utf8')).starts
  assert.equal((await startControl('start')).status, 200)
  assert.equal(JSON.parse(await readFile(join(root,'data','fake-llama-events.json'),'utf8')).starts, initialStarts)
  assert.equal((await startControl('restart')).status, 200)
  assert.equal(JSON.parse(await readFile(join(root,'data','fake-llama-events.json'),'utf8')).starts, initialStarts + 1)
  const crashedPid = JSON.parse(await readFile(join(root,'data','fake-llama-events.json'),'utf8')).pid
  process.kill(crashedPid, 'SIGKILL')
  await awaitCondition(async () => !(await (await request('/api/ollama/runtime-status',{auth:true})).json()).running, web.output)
  assert.equal((await request('/api/ollama/chat', {auth:true,method:'POST',headers:postHeaders,body:JSON.stringify({model:'fixture-qwen.gguf',messages:[{role:'user',content:'recover after crash'}]})})).status, 200)
  assert.equal(JSON.parse(await readFile(join(root,'data','fake-llama-events.json'),'utf8')).starts, initialStarts + 2)
  assert.equal((await startControl('stop')).status, 200)
  const intentionallyStopped = await (await request('/api/ollama/runtime-status',{auth:true})).json()
  assert.equal(intentionallyStopped.running, false)
  assert.equal(intentionallyStopped.lifecycle.phase, 'stopped')
  assert.equal(intentionallyStopped.lifecycle.lastExit.unexpected, false)
  assert.ok(['SIGTERM', 'SIGKILL'].includes(intentionallyStopped.lifecycle.lastExit.signal))
  const tooLong = await request('/api/ollama/chat', {auth:true,method:'POST',headers:postHeaders,body:JSON.stringify({model:'fixture-qwen.gguf',messages:[{role:'user',content:'x'.repeat(2000)}]})})
  assert.equal(tooLong.status, 413)
  assert.equal((await request('/api/system/restart', {
    method: 'POST', headers: { Origin: local, 'X-XSRF-TOKEN': csrf },
  })).status, 401, 'restart requires administrator authentication when enabled')
  assert.equal((await request('/api/system/restart', {
    auth: true, method: 'POST', headers: { Origin: local, 'Content-Type': 'application/json' }, body: '{}',
  })).status, 403, 'restart requires a CSRF token')
  assert.equal((await request('/api/system/restart', {
    auth: true, method: 'POST', headers: { Origin: 'http://other.invalid', 'X-XSRF-TOKEN': csrf },
  })).status, 403, 'restart rejects a foreign origin')
  const unsupportedRestart = await request('/api/system/restart', {
    auth: true, method: 'POST', headers: { Origin: local, 'X-XSRF-TOKEN': csrf, 'Content-Type': 'application/json' },
    body: JSON.stringify({ command: 'arbitrary input is ignored' }),
  })
  assert.equal(unsupportedRestart.status, 503, 'the lifecycle helper is only launched on managed Termux')
  assert.equal(await readFile(join(root, 'run', 'core', 'restart.request')).catch(() => ''), '')
  const helpers = run(['--input-type=module', '-e', `
    const m = await import('./build/app/services/core_restart_service.js')
    console.log(JSON.stringify({
      unavailable: m.coreRestartAvailability('darwin', '/prefix').supported,
      available: m.coreRestartAvailability('android', '/trusted/prefix').supported,
      changed: m.restartNeedsApply(true, false),
      same: m.restartNeedsApply(false, false),
      address: m.listeningAddress({ address: '0.0.0.0', family: 'IPv4', port: 8123 }),
      reservation: await Promise.allSettled([
        m.createRestartReservation(process.env.TEST_RUN_DIR, 'first'),
        m.createRestartReservation(process.env.TEST_RUN_DIR, 'second'),
      ]).then((values) => values.map((value) => value.status).sort()),
    }))
  `], { TEST_RUN_DIR: join(root, 'restart-reservation-test') })
  assert.equal(helpers.status, 0, helpers.stderr)
  assert.deepEqual(JSON.parse(helpers.stdout.trim()), {
    unavailable: false, available: true, changed: true, same: false, address: 'http://0.0.0.0:8123',
    reservation: ['fulfilled', 'rejected'],
  })
  await rm(join(root, 'restart-reservation-test'), { recursive: true, force: true })
  assert.equal(spawnSync('/bin/bash', ['-n', '../install/termux_core.sh']).status, 0)
  const blocked = await request('/api/system/services/install', {
    auth: true, method: 'POST', headers: { 'X-XSRF-TOKEN': csrf, Origin: local },
  })
  assert.equal(blocked.status, 503, await blocked.text())
  assert.equal((await request('/__transmit/subscribe', {
    auth: true, method: 'POST', headers: { Origin: 'http://other.invalid' },
  })).status, 403)
})

test('CyberChef validates, installs and atomically updates offline archives', async () => {
  const installRoot = join(root, 'data', 'cyberchef')
  const bootstrap = `
    import { NativeCyberChef } from './build/app/services/native_cyberchef.js'
    const release = JSON.parse(process.env.TEST_CYBERCHEF_RELEASE)
    const app = new NativeCyberChef(process.env.TEST_CYBERCHEF_ROOT, release)
    try {
      console.log(JSON.stringify(await app.install(process.env.TEST_CYBERCHEF_ZIP)))
    } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }`

  async function fixture(name, version, optionalFiles) {
    const zip = new JSZip()
    zip.file(`CyberChef_v${version}.html`, '<!doctype html><title>CyberChef</title><script src="assets/main.js"></script><script>console.log("boot")</script>')
    zip.file('assets/main.js', `console.log('${version}')`)
    zip.file('assets/main.css', 'body { color: black; }')
    zip.file('assets/local.woff2', Buffer.from('font fixture'))
    zip.file('modules/Compression.js', '/* local operation fixture */')
    optionalFiles?.(zip)
    const bytes = await zip.generateAsync({ type: 'nodebuffer', platform: 'UNIX' })
    const path = join(root, name + '.zip')
    await writeFile(path, bytes)
    return {
      TEST_CYBERCHEF_ROOT: installRoot, TEST_CYBERCHEF_ZIP: path,
      TEST_CYBERCHEF_RELEASE: JSON.stringify({ version, sha256: createHash('sha256').update(bytes).digest('hex') }),
    }
  }

  const oldArchive = await fixture('chef-old', '10.0.0')
  const unavailable = await request('/cyberchef', { auth: true })
  assert.equal(unavailable.status, 200)
  assert.match(await unavailable.text(), /data-tools/)
  const oldInstalled = run(['--input-type=module', '-e', bootstrap], oldArchive)
  assert.equal(oldInstalled.status, 0, oldInstalled.stderr)
  assert.equal(JSON.parse(oldInstalled.stdout).version, '10.0.0')
  const old = JSON.parse(await readFile(join(installRoot, 'current.json'), 'utf8'))

  for (const [name, modify, reason] of [
    ['traversal', (zip) => zip.file('assets/../../escaped.js', ''), /Unsafe path/],
    ['symlink', (zip) => zip.file('assets/link.js', '/tmp/outside', { unixPermissions: 0o120777 }), /Unsafe path or file type/],
    ['incomplete', (zip) => zip.remove('assets/main.css'), /distribution is incomplete/],
  ]) {
    const bad = await fixture(name, '11.7.0', modify)
    const result = run(['--input-type=module', '-e', bootstrap], bad)
    assert.equal(result.status, 1)
    assert.match(result.stderr, reason)
    assert.deepEqual(JSON.parse(await readFile(join(installRoot, 'current.json'), 'utf8')), old)
  }
  await assert.rejects(stat(join(root, 'escaped.js')), { code: 'ENOENT' })

  const candidate = await fixture('chef-next', '11.7.0')
  const installed = run(['--input-type=module', '-e', bootstrap], candidate)
  assert.equal(installed.status, 0, installed.stderr)
  assert.equal(JSON.parse(installed.stdout).version, '11.7.0')
  assert.equal((await request(`/cyberchef/${old.directory}/CyberChef_v10.0.0.html`, { auth: true })).status, 404)
})

test('CyberChef serves authenticated local assets and requires verified installs and confirmed removal', async () => {
  const options = { auth: true, remember: true }
  const settings = await request('/settings/cyberchef', options)
  assert.equal(settings.status, 200)
  assert.match(await settings.text(), /11\.7\.0/)
  const services = await (await request('/api/system/services', options)).json()
  const chef = services.find((service) => service.service_name === 'nomad_cyberchef')
  assert.equal(chef.native_version, '11.7.0')
  assert.equal(chef.ui_location, '/cyberchef')

  const launchPage = await request('/cyberchef', options)
  assert.equal(launchPage.status, 200)
  const shell = await launchPage.text()
  assert.match(shell, /data-tools/)
  const directoryId = shell.match(/release-[A-Za-z0-9]{6}/)?.[0]
  assert.ok(directoryId)
  const path = `/cyberchef/${directoryId}/CyberChef_v11.7.0.html`
  const page = await request(path, options)
  assert.equal(page.status, 200)
  assert.match(page.headers.get('content-type'), /text\/html/)
  assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/)
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'self'/)
  assert.equal(page.headers.get('x-frame-options'), 'SAMEORIGIN')
  const inlineHash = createHash('sha256').update('console.log("boot")').digest('base64')
  assert.ok(page.headers.get('content-security-policy').includes(`'sha256-${inlineHash}'`))
  assert.doesNotMatch(page.headers.get('content-security-policy'), /script-src[^;]*unsafe-inline/)
  assert.equal(page.headers.get('cache-control'), 'private, no-store')

  const directory = path.slice(0, path.lastIndexOf('/'))
  for (const file of ['assets/main.js', 'assets/main.css', 'assets/local.woff2', 'modules/Compression.js', 'LICENSE.txt']) {
    const publicResponse = await request(`${directory}/${file}`)
    assert.equal(publicResponse.status, 302)
    assert.equal(publicResponse.headers.get('location'), '/login')
    assert.equal((await request(`${directory}/${file}`, options)).status, 200)
  }
  assert.equal((await request(`${directory}/assets%2Fmain.js`, options)).status, 404)
  assert.equal((await request('/api/cyberchef', { method: 'POST' })).status, 401)
  const form = new FormData()
  form.set('action', 'import')
  form.set('archive', new Blob([await readFile(join(root, 'chef-next.zip'))]), 'unverified.zip')
  const csrf = { Origin: local, 'X-XSRF-TOKEN': cookies.get('XSRF-TOKEN') }
  const beforeUpload = await readdir(join(root, 'tmp'))
  const upload = await request('/api/cyberchef', { ...options, method: 'POST', headers: csrf, body: form })
  assert.equal(upload.status, 400)
  assert.match((await upload.json()).error, /SHA-256/)
  assert.deepEqual(await readdir(join(root, 'tmp')), beforeUpload)
  assert.equal((await request(path, options)).status, 200)

  const remove = (confirmed, headers) => request('/api/cyberchef', {
    ...options, method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ action: 'remove', confirmed }),
  })
  assert.equal((await remove(true, { Origin: local })).status, 403)
  assert.equal((await remove(true, { ...csrf, Origin: 'http://other.invalid' })).status, 403)
  assert.equal((await remove(false, csrf)).status, 400)
  const removed = await remove(true, csrf)
  assert.equal(removed.status, 200)
  assert.equal((await removed.json()).version, null)
  assert.equal((await request(path, options)).status, 404)
  const remaining = await (await request('/api/system/services', options)).json()
  assert.ok(!remaining.some((service) => service.service_name === 'nomad_cyberchef'))
})

test('Retro Gaming keeps the verified runtime local and serves only shared ROM files', async () => {
  const runtime = join(root, 'data', 'emulatorjs')
  const directory = 'release-ABC123'
  const release = join(runtime, directory)
  const romRoot = join(sharedPath, 'ROMs')
  await mkdir(join(release, 'data', 'cores'), { recursive: true })
  await mkdir(romRoot, { recursive: true })
  await writeFile(join(runtime, 'current.json'), JSON.stringify({
    version: '4.2.3', directory,
    archiveSha256: '07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b',
  }))
  await writeFile(join(release, 'data', 'loader.js'), '/* pinned local loader fixture */')
  await writeFile(join(release, 'data', 'emulator.min.js'), '/* local emulator runtime */')
  await writeFile(join(release, 'data', 'emulator.min.css'), '/* local player style */')
  await writeFile(join(release, 'data', 'cores', 'cores.json'), '[]')
  await writeFile(join(release, 'LICENSE'), 'GPL-3.0 fixture')
  const romBytes = Buffer.from('local-homebrew-rom-content')
  await writeFile(join(romRoot, 'test.nes'), romBytes)
  await writeFile(join(romRoot, 'test.png'), Buffer.from('89504e470d0a1a0a00000000', 'hex'))
  const privateFile = join(root, 'data', 'nomad.db')
  await symlink(privateFile, join(romRoot, 'escape.nes'))

  const options = { auth: true, remember: true }
  assert.equal((await request('/settings/emulatorjs')).status, 302)
  const settings = await request('/settings/emulatorjs', options)
  assert.equal(settings.status, 200)
  assert.match(await settings.text(), /07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b/)

  const apps = await (await request('/settings/apps', options)).text()
  assert.match(apps, /Retro Gaming/)
  const services = await (await request('/api/system/services', options)).json()
  const emulator = services.find((service) => service.service_name === 'nomad_emulatorjs')
  assert.equal(emulator.native_version, '4.2.3')
  assert.equal(emulator.ui_location, '/retro-gaming')

  const unauthenticated = await request('/retro-gaming')
  assert.equal(unauthenticated.status, 302)
  assert.equal(unauthenticated.headers.get('location'), '/login')
  const libraryPage = await request('/retro-gaming', options)
  assert.equal(libraryPage.status, 200)
  assert.equal(libraryPage.headers.get('cache-control'), 'private, no-store, max-age=0')
  assert.doesNotMatch(libraryPage.headers.get('content-security-policy'), /https:/)
  assert.match(libraryPage.headers.get('content-security-policy'), /script-src 'self'/)
  assert.match(libraryPage.headers.get('content-security-policy'), /worker-src 'self' blob:/)
  assert.match(libraryPage.headers.get('content-security-policy'), /wasm-unsafe-eval/)
  const libraryHtml = await libraryPage.text()
  assert.match(libraryHtml, /id="categories"/)
  assert.match(libraryHtml, /id="search"/)
  assert.match(libraryHtml, /id="rescan"/)
  assert.match(libraryHtml, /id="download-artwork"/)
  assert.match(libraryHtml, /id="grid-view"/)
  assert.doesNotMatch(libraryHtml, /https?:\/\//)
  const player = await request('/retro-gaming/player', options)
  assert.equal(player.status, 200)
  assert.equal(player.headers.get('cache-control'), 'private, no-store, max-age=0')
  assert.match(player.headers.get('content-security-policy'), /script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'/)
  assert.match(player.headers.get('content-security-policy'), /style-src 'self' 'unsafe-inline'/)
  assert.match(player.headers.get('content-security-policy'), /connect-src 'self' blob: data:/)
  assert.doesNotMatch(player.headers.get('content-security-policy'), /https:/)
  const playerHtml = await player.text()
  assert.match(playerHtml, /id="launch-overlay"/)
  assert.match(playerHtml, /id="loading-fullscreen-exit"/)
  assert.match(playerHtml, /id="emulator-menu-toggle"/)
  assert.match(playerHtml, /id="retro-diagnostics-copy"/)
  assert.match(playerHtml, /id="launch-stage"[^>]*>Loading game/)
  assert.doesNotMatch(playerHtml, /Load Game|id="launcher"|id="start"/)

  const playerJs = await request('/emulatorjs/player.js', options)
  assert.equal(playerJs.status, 200)
  assert.equal(playerJs.headers.get('cache-control'), 'private, no-store, max-age=0')
  const playerJsBody = await playerJs.text()
  assert.match(playerJsBody, /EJS_startOnLoaded = !isIOSWebKit/)
  assert.match(playerJsBody, /EJS_onGameStart/)
  assert.match(playerJsBody, /#game-activation/)
  assert.match(playerJsBody, /Tap to Play/)
  assert.match(playerJsBody, /upstream-auto-menu-mousemove-blocked/)
  assert.match(playerJsBody, /diagnostics-enabled-local-only/)
  assert.match(playerJsBody, /history\.back\(\)/)
  assert.doesNotMatch(playerJsBody, /EJS_startButtonName|id="start"|launcher\.hidden/)
  assert.equal((await request('/emulatorjs/player.js')).status, 302)
  const libraryJs = await request('/emulatorjs/library.js', options)
  assert.equal(libraryJs.status, 200)
  const libraryJsBody = await libraryJs.text()
  assert.match(libraryJsBody, /loading = 'lazy'/)
  assert.match(libraryJsBody, /Choose artwork manually/)
  const libraryCss = await request('/emulatorjs/library.css', options)
  assert.equal(libraryCss.status, 200)
  assert.match(await libraryCss.text(), /@media\s*\(\s*max-width:\s*620px\s*\)/)
  const localLoader = await request(`/emulatorjs/${directory}/data/loader.js`, options)
  assert.equal(localLoader.status, 200)
  assert.equal(localLoader.headers.get('cache-control'), 'private, max-age=31536000, immutable')
  assert.equal((await request(`/emulatorjs/${directory}/data/loader.js`)).status, 302)

  const romList = await (await request('/api/emulatorjs/roms', options)).json()
  assert.deepEqual(romList.roms.map((rom) => [rom.path, rom.core]), [['test.nes', 'nes']])
  const gamesResponse = await request('/api/emulatorjs/library', options)
  assert.equal(gamesResponse.status, 200)
  const games = await gamesResponse.json()
  assert.equal(games.total, 1)
  const game = games.games[0]
  assert.equal(game.title, 'test')
  assert.ok(game.id)
  assert.equal(game.artworkPath, 'test.png')
  assert.equal((await request('/api/emulatorjs/library')).status, 401)
  assert.equal((await request('/api/emulatorjs/artwork/job')).status, 401)
  assert.equal((await request(`/api/emulatorjs/artwork/candidates/${game.id}`)).status, 401, 'manual artwork candidate lookup retains authentication')
  assert.equal((await request(`/api/emulatorjs/artwork/select/${game.id}`, { ...options, method: 'POST', headers: { Origin: local, 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: 'test.png' }) })).status, 403, 'manual artwork selection retains CSRF protection')
  assert.equal((await request('/api/emulatorjs/artwork', { ...options, method: 'POST', headers: { Origin: local, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'download', scope: 'all' }) })).status, 403, 'artwork downloads retain CSRF protection')
  assert.equal((await request(`/api/emulatorjs/library/${game.id}`, { ...options, method: 'POST', headers: { Origin: local, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'favorite', favorite: true }) })).status, 403, 'favorite updates retain CSRF protection')
  const artwork = await request(`/api/emulatorjs/library/${game.id}/artwork`, options)
  assert.equal(artwork.status, 200)
  assert.equal(artwork.headers.get('content-type'), 'image/png')
  const csrf = { Origin: local, 'X-XSRF-TOKEN': cookies.get('XSRF-TOKEN'), 'Content-Type': 'application/json' }
  assert.equal((await request(`/api/emulatorjs/library/${game.id}`, { ...options, method: 'POST', headers: csrf, body: JSON.stringify({ action: 'favorite', favorite: true }) })).status, 200)
  assert.equal((await (await request('/api/emulatorjs/library?view=favorites', options)).json()).total, 1)
  assert.equal((await request('/api/emulatorjs/library/settings', { ...options, method: 'POST', headers: csrf, body: JSON.stringify({ preferences: { view: 'list', sort: 'recent' } }) })).status, 200)
  assert.equal((await request('/api/emulatorjs/library/rescan', { ...options, method: 'POST', headers: csrf, body: '{}' })).status, 200)
  const play = await request(`/api/emulatorjs/library/${game.id}`, { ...options, method: 'POST', headers: csrf, body: JSON.stringify({ action: 'play' }) })
  assert.equal(play.status, 200)
  assert.match((await play.json()).url, /^\/retro-gaming\/launch\?rom=/)
  assert.equal((await (await request('/api/emulatorjs/library?view=recent', options)).json()).total, 1)
  assert.equal((await request('/api/emulatorjs/roms')).status, 401)
  assert.equal((await request('/api/emulatorjs', { method: 'POST' })).status, 401)
  assert.equal((await request('/api/emulatorjs', {
    ...options, method: 'POST', headers: { Origin: local, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'remove', confirmed: true }),
  })).status, 403, 'runtime management keeps the existing CSRF protection')
  assert.equal((await request('/api/emulatorjs', {
    ...options, method: 'POST', headers: { Origin: 'http://other.invalid', 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'remove', confirmed: true }),
  })).status, 403, 'runtime management keeps same-origin validation')
  const fullRom = await request('/api/emulatorjs/rom?path=test.nes', options)
  assert.equal(fullRom.status, 200)
  assert.deepEqual(Buffer.from(await fullRom.arrayBuffer()), romBytes)
  const rangeRom = await request('/api/emulatorjs/rom?path=test.nes', { ...options, headers: { Range: 'bytes=5-10' } })
  assert.equal(rangeRom.status, 206)
  assert.equal(rangeRom.headers.get('content-range'), `bytes 5-10/${romBytes.length}`)
  assert.deepEqual(Buffer.from(await rangeRom.arrayBuffer()), romBytes.subarray(5, 11))
  assert.equal((await request('/api/emulatorjs/rom?path=escape.nes', options)).status, 404)
  assert.equal((await request('/api/emulatorjs/rom?path=..%2F..%2Fdata%2Fnomad.db', options)).status, 404)
  const launch = await request('/retro-gaming/launch?rom=test.nes&core=nes&from=library&fullscreen=1&spa=1', options)
  assert.equal(launch.status, 302)
  assert.match(launch.headers.get('location'), /^\/retro-gaming\/player\?rom=/)
  const launchQuery = new URL(launch.headers.get('location'), local).searchParams
  assert.equal(launchQuery.get('from'), 'library')
  assert.equal(launchQuery.get('fullscreen'), '1')
  assert.equal(launchQuery.get('spa'), '1')
  const launchAgain = await request('/retro-gaming/launch?rom=test.nes&core=nes', options)
  assert.notEqual(new URL(launch.headers.get('location'), local).searchParams.get('launch'),
    new URL(launchAgain.headers.get('location'), local).searchParams.get('launch'), 'each game launch receives a fresh URL token')
  assert.equal((await request('/retro-gaming/launch?rom=escape.nes&core=nes', options)).status, 404)
  assert.equal((await request('/api/emulatorjs', options)).status, 200)
})

test('local map archives require authentication and stream validated byte ranges', async () => {
  const directory = join(root, 'data', 'maps', 'pmtiles')
  await mkdir(directory, { recursive: true })
  const bytes = Buffer.alloc(144)
  bytes.write('PMTiles')
  bytes[7] = 3
  bytes.writeBigUInt64LE(127n, 8)
  bytes.writeBigUInt64LE(8n, 16)
  bytes.writeBigUInt64LE(135n, 56)
  bytes.writeBigUInt64LE(9n, 64)
  bytes[99] = 1
  await writeFile(join(directory, 'fixture.pmtiles'), bytes)
  await writeFile(join(directory, 'corrupt.pmtiles'), bytes.subarray(0, 127))
  await symlink(join(directory, 'fixture.pmtiles'), join(directory, 'linked.pmtiles'))

  const path = '/pmtiles/fixture.pmtiles'
  const headers = { Range: 'bytes=0-7', 'Accept-Encoding': 'gzip' }
  assert.equal((await request(path, { headers })).status, 302)
  const head = await request(path, { method: 'HEAD', headers, auth: true })
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('Content-Length'), '144')
  assert.equal(await head.text(), '')
  const response = await request(path, { headers, auth: true })
  assert.equal(response.status, 206)
  assert.equal(response.headers.get('Content-Range'), 'bytes 0-7/144')
  assert.equal(response.headers.get('Content-Encoding'), null)
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes.subarray(0, 8))
  assert.equal((await request(path, { auth: true, headers: { Range: 'bytes=900-' } })).status, 416)
  assert.equal((await request('/pmtiles/corrupt.pmtiles', { auth: true })).status, 404)
  assert.equal((await request('/pmtiles/linked.pmtiles', { auth: true })).status, 404)
  const regions = await (await request('/api/maps/regions', { auth: true })).json()
  assert.deepEqual(regions.files.map(({ name }) => name), ['fixture.pmtiles'])
  assert.equal(regions.files[0].schema, 'unsupported')
  assert.match(regions.files[0].warning, /Unrecognized vector layer schema/)

  const assetRoot = join(root, 'asset-fixture')
  const bundleRoot = join(assetRoot, 'bundle')
  const sprites = join(bundleRoot, 'basemaps-assets', 'sprites', 'v4')
  await mkdir(sprites, { recursive: true })
  await mkdir(join(bundleRoot, 'basemaps-assets', 'fonts'), { recursive: true })
  await writeFile(join(bundleRoot, 'nomad-base-styles.json'), JSON.stringify({
    version: 8,
    sprite: 'https://example.invalid/legacy-sprites',
    glyphs: 'https://example.invalid/legacy-fonts/{fontstack}/{range}.pbf',
    sources: { old: { type: 'vector', url: 'https://example.invalid/legacy-tiles' } },
    layers: [
      { id: 'legacy-earth', type: 'fill', source: 'old', 'source-layer': 'earth', filter: ['==', 'pmap:kind', 'earth'] },
    ],
  }))
  await writeFile(join(sprites, 'light.png'), Buffer.from('local sprite'))
  await writeFile(join(sprites, 'light.json'), '{}')
  await writeFile(join(bundleRoot, 'basemaps-assets', 'fonts', 'OFL.txt'), 'font license fixture')
  const bundlePath = join(assetRoot, 'base-assets.tar.gz')
  async function importAssets() {
    assert.equal(spawnSync('tar', ['-czf', bundlePath, '-C', assetRoot, 'bundle']).status, 0)
    const form = new FormData()
    form.set('assets', new Blob([await readFile(bundlePath)], { type: 'application/gzip' }), 'base-assets.tar.gz')
    return request('/api/maps/download-base-assets', {
      method: 'POST', auth: true, headers: { Origin: local, 'X-XSRF-TOKEN': cookies.get('XSRF-TOKEN') }, body: form,
    })
  }

  assert.equal((await request('/api/maps/styles', { auth: true })).status, 404)
  assert.equal((await importAssets()).status, 200)
  assert.equal(await readFile(join(root, 'data', 'maps', 'basemaps-assets', 'fonts', 'OFL.txt'), 'utf8'),
    'font license fixture')
  assert.equal((await request('/api/maps/styles', { auth: true })).status, 200)
  assert.equal(await (await request('/basemaps-assets/sprites/v4/light.png', { auth: true })).text(), 'local sprite')
  await symlink(join(directory, 'fixture.pmtiles'), join(sprites, 'linked.png'))
  assert.equal((await importAssets()).status, 400)
  assert.equal((await request('/basemaps-assets/sprites/v4/linked.png', { auth: true })).status, 404)
})

test('map imports report archive schema, center and compatibility without changing byte ranges', async () => {
  function makeArchive(metadata, compression) {
    const directory = Buffer.alloc(8)
    const tile = Buffer.alloc(9)
    const header = Buffer.alloc(127)
    header.write('PMTiles')
    header[7] = 3
    header.writeBigUInt64LE(127n, 8)
    header.writeBigUInt64LE(BigInt(directory.length), 16)
    header.writeBigUInt64LE(BigInt(header.length + directory.length), 24)
    header.writeBigUInt64LE(BigInt(metadata.length), 32)
    header.writeBigUInt64LE(BigInt(header.length + directory.length + metadata.length), 56)
    header.writeBigUInt64LE(BigInt(tile.length), 64)
    header[97] = compression
    header[99] = 1
    header[100] = 3
    header[101] = 14
    header.writeInt32LE(100000000, 102)
    header.writeInt32LE(430000000, 106)
    header.writeInt32LE(120000000, 110)
    header.writeInt32LE(450000000, 114)
    header[118] = 8
    header.writeInt32LE(112500000, 119)
    header.writeInt32LE(437500000, 123)
    return Buffer.concat([header, directory, metadata, tile])
  }

  function vectorLayers(ids, field) {
    return ids.map((id) => ({ id, fields: { [field]: 'String' } }))
  }

  const legacy = Buffer.from(JSON.stringify({
    name: 'Protomaps Basemap',
    version: '3.7.1',
    vector_layers: vectorLayers(['earth', 'water', 'roads', 'places'], 'pmap:kind'),
  }))
  const v4Metadata = {
    name: 'Protomaps Basemap',
    version: '4.15.2',
    vector_layers: vectorLayers(['earth', 'water', 'roads', 'places'], 'kind'),
  }
  const v4 = Buffer.from(JSON.stringify(v4Metadata))
  const other = Buffer.from(JSON.stringify({
    vector_layers: vectorLayers(['earth', 'roads', 'places'], 'kind'),
  }))
  const newer = Buffer.from(JSON.stringify({ ...v4Metadata, version: '5.0.0' }))
  const cases = [
    ['legacy', gzipSync(legacy), 2, 'nomad-legacy'],
    ['v4', gzipSync(v4), 2, 'protomaps-v4'],
    ['other', other, 1, 'unsupported', /Unrecognized vector layer schema/],
    ['newer', newer, 1, 'unsupported', /Unrecognized vector layer schema/],
    ['brotli', brotliCompressSync(legacy), 3, 'nomad-legacy', /uses gzip or no compression/],
    ['zstd', zstdCompressSync(legacy), 4, 'nomad-legacy', /uses gzip or no compression/],
    ['bad-metadata', Buffer.from('invalid gzip'), 2, 'unsupported', /Unrecognized vector layer schema/],
    ['oversized-metadata', gzipSync(Buffer.concat([legacy, Buffer.alloc(1024 ** 2, ' ')])), 2,
      'unsupported', /Unrecognized vector layer schema/],
  ]

  for (const [name, metadata, compression, schema, warning] of cases) {
    const filename = `${name}.pmtiles`
    const archive = makeArchive(metadata, compression)
    const form = new FormData()
    form.set('archive', new Blob([archive], { type: 'application/vnd.pmtiles' }), filename)
    const imported = await request('/api/maps/import', {
      method: 'POST', auth: true, headers: { Origin: local, 'X-XSRF-TOKEN': cookies.get('XSRF-TOKEN') }, body: form,
    })
    assert.equal(imported.status, 201, await imported.clone().text())
    const result = await imported.json()
    assert.equal(result.filename, filename)
    assert.deepEqual(result.center, { longitude: 11.25, latitude: 43.75, zoom: 8 })
    assert.deepEqual(result.bounds, [10, 43, 12, 45])
    assert.equal(result.minZoom, 3)
    assert.equal(result.maxZoom, 14)
    assert.equal(result.schema, schema, filename)
    if (warning) assert.match(result.warning, warning)
    else assert.equal(result.warning, undefined)

    const regions = await request('/api/maps/regions', { auth: true })
    assert.equal(regions.status, 200)
    const file = (await regions.json()).files.find((entry) => entry.name === filename)
    assert.deepEqual({
      filename: file.name, center: file.center, schema: file.schema, warning: file.warning,
      bounds: file.bounds, minZoom: file.minZoom, maxZoom: file.maxZoom,
    },
      { ...result, warning: result.warning })

    const partial = await request(`/pmtiles/${filename}`, { auth: true, headers: { Range: 'bytes=127-134' } })
    assert.equal(partial.status, 206)
    assert.equal(partial.headers.get('Content-Range'), `bytes 127-134/${archive.length}`)
    assert.deepEqual(Buffer.from(await partial.arrayBuffer()), archive.subarray(127, 135))
  }
})

test('map styles select a single compatible archive and use local assets', async () => {
  const styleFor = (archive) => request(`/api/maps/styles?${new URLSearchParams({ archive })}`, { auth: true })
  const legacy = await styleFor('legacy.pmtiles')
  assert.equal(legacy.status, 200)
  const legacyStyle = await legacy.json()
  assert.equal(legacyStyle.metadata['nomad:schema'], 'nomad-legacy')
  assert.deepEqual(legacyStyle.layers.map(({ id, source, filter }) => ({ id, source, filter })), [
    { id: 'legacy-earth', source: 'archive', filter: ['==', 'pmap:kind', 'earth'] },
  ])
  assert.equal(legacyStyle.sources.archive.url, `pmtiles://${local}/pmtiles/legacy.pmtiles`)
  assert.equal((await styleFor('v4.pmtiles')).status, 404)
  const unsupported = await styleFor('other.pmtiles')
  assert.equal(unsupported.status, 422)
  assert.match((await unsupported.json()).message, /Import a legacy N.O.M.A.D. or Protomaps v4 vector archive/)
  assert.equal((await styleFor('../legacy.pmtiles')).status, 404)

  const templatePath = join(root, 'data', 'maps', 'nomad-base-styles.json')
  const originalTemplate = await readFile(templatePath)
  try {
    await writeFile(templatePath, originalTemplate.toString().replace('pmap:kind', 'kind'))
    const fallback = await styleFor('legacy.pmtiles')
    assert.equal(fallback.status, 200)
    const fallbackStyle = await fallback.json()
    assert.ok(fallbackStyle.layers.some((layer) => layer['source-layer'] === 'roads' &&
      JSON.stringify(layer.filter).includes('pmap:kind')))
    assert.ok(!fallbackStyle.layers.some((layer) => layer.id === 'legacy-earth'))
  } finally {
    await writeFile(templatePath, originalTemplate)
  }

  const assets = join(root, 'data', 'maps', 'basemaps-assets')
  const sprites = join(assets, 'sprites', 'v4')
  await writeFile(join(sprites, 'light@2x.png'), 'test sprite')
  await writeFile(join(sprites, 'light@2x.json'), '{}')
  const fonts = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic', 'Noto Sans Devanagari Regular v1']
  for (const family of fonts) {
    const directory = join(assets, 'fonts', family)
    await mkdir(directory)
    await Promise.all(Array.from({ length: 256 }, (_, index) => {
      const codepoint = index * 256
      return writeFile(join(directory, `${codepoint}-${codepoint + 255}.pbf`), 'test glyph')
    }))
  }

  const v4 = await styleFor('v4.pmtiles')
  assert.equal(v4.status, 200)
  const style = await v4.json()
  assert.equal(style.metadata['nomad:schema'], 'protomaps-v4')
  assert.deepEqual(Object.keys(style.sources), ['archive'])
  assert.equal(style.sources.archive.url, `pmtiles://${local}/pmtiles/v4.pmtiles`)
  assert.equal(style.sources.archive.minzoom, 3)
  assert.equal(style.sources.archive.maxzoom, 14)
  assert.match(style.sources.archive.attribution, /OpenStreetMap/)
  assert.match(style.sources.archive.attribution, /Protomaps/)
  assert.ok(style.layers.some((layer) => layer.type === 'symbol' && layer['source-layer'] === 'pois'))
  assert.ok(['roads', 'water', 'buildings', 'landuse', 'places'].every(
    (name) => style.layers.some((layer) => layer.source === 'archive' && layer['source-layer'] === name)
  ))

  for (const selected of [legacyStyle, style]) {
    assert.equal(selected.sprite, `${local}/basemaps-assets/sprites/v4/light`)
    assert.equal(selected.glyphs, `${local}/basemaps-assets/fonts/{fontstack}/{range}.pbf`)
    assert.doesNotMatch(JSON.stringify(selected), /example\.invalid|protomaps\.github\.io/)
  }
  for (const suffix of ['.png', '.json', '@2x.png', '@2x.json']) {
    assert.equal((await request(new URL(style.sprite + suffix).pathname, { auth: true })).status, 200)
  }
  for (const family of fonts) {
    const path = style.glyphs.replace('{fontstack}', encodeURIComponent(family)).replace('{range}', '0-255')
    assert.equal((await request(new URL(path).pathname, { auth: true })).status, 200)
  }
  const worker = (await readdir('build/public/assets')).find((name) => /^maplibre-gl-worker.*\.js$/.test(name))
  assert.ok(worker, 'MapLibre worker is copied to the production assets')
  assert.equal((await request(`/assets/${worker}`, { auth: true })).status, 200)
})

test('workers and HTTP shut down on signals, restart with persisted state, and logout invalidates session', async () => {
  assert.ok(web)
  const oldInstance = (await request('/api/health')).headers.get('X-Nomad-Instance')
  const inferenceHeaders = { Origin: local, 'X-XSRF-TOKEN': cookies.get('XSRF-TOKEN'), 'Content-Type': 'application/json' }
  assert.equal((await request('/api/system/settings', {auth:true,method:'PATCH',headers:inferenceHeaders,body:JSON.stringify({key:'ai.nativeIdleSeconds',value:300})})).status, 200)
  const activeInference = await request('/api/ollama/chat', {auth:true,method:'POST',headers:inferenceHeaders,body:JSON.stringify({model:'fixture-qwen.gguf',messages:[{role:'user',content:'shutdown test'}]})})
  assert.equal(activeInference.status, 200, await activeInference.text())
  const inferencePid = JSON.parse(await readFile(join(root,'data','fake-llama-events.json'),'utf8')).pid
  assert.ok(inferencePid > 0)
  const shutdownStreamResponse = await fetch(local + '/api/ollama/chat', {
    method: 'POST',
    headers: { ...inferenceHeaders, Cookie: Array.from(cookies, ([k, v]) => `${k}=${v}`).join('; ') },
    body: JSON.stringify({ model: 'fixture-qwen.gguf', stream: true, messages: [{ role: 'user', content: 'hold until shutdown' }] }),
  })
  assert.equal(shutdownStreamResponse.status, 200)
  const shutdownStreamReader = shutdownStreamResponse.body.getReader()
  await awaitCondition(async () => {
    const events = JSON.parse(await readFile(join(root, 'data', 'fake-llama-events.json'), 'utf8'))
    return events.active > 0 && events.pid === inferencePid
  }, () => 'The fixture llama-server did not receive the active streaming request.')
  const worker = launch(process.execPath, ['build/ace.js', 'queue:work', '--queue=downloads'])
  await awaitCondition(() => worker.output().includes('Workers ready'), worker.output)
  await stop(worker, 'SIGINT')
  await stop(web)
  await shutdownStreamReader.cancel().catch(() => {})
  assert.throws(() => process.kill(inferencePid, 0), (error) => error.code === 'ESRCH', 'N.O.M.A.D. shutdown stops its managed llama-server child')
  web = launch(process.execPath, ['build/bin/server.js'])
  await awaitCondition(async () => {
    const health = await request('/api/health')
    return health.ok && health.headers.get('X-Nomad-Instance') !== oldInstance
  }, web.output)
  let fileSharingRestartStatus
  await awaitCondition(async () => {
    const result = await request('/api/file-sharing', { auth: true })
    fileSharingRestartStatus = { http: result.status, ...(result.headers.get('content-type')?.includes('json') ? await result.json() : { body: await result.text() }) }
    return fileSharingRestartStatus.status === 'running'
  }, async () => `${web.output()}\nFile Sharing after restart: ${JSON.stringify(fileSharingRestartStatus)}\nConfig: ${await readFile(join(root, 'config', 'file-sharing.json'), 'utf8').catch(() => 'missing')}`)
  assert.equal(await readFile(join(root, 'config', 'app-key'), 'utf8'), key)
  const fileSharingAfterRestart = await (await request('/api/file-sharing', { auth: true })).json()
  assert.equal(fileSharingAfterRestart.status, 'running', 'enabled Copyparty starts automatically after N.O.M.A.D. restarts')
  assert.deepEqual(await readFile(join(sharedPath, 'Downloads', 'gateway-large.bin')), fileSharingBytes)
  assert.equal(createHash('sha256').update(await readFile(join(sharedPath, 'Downloads', 'gateway-up2k-small.bin'))).digest('hex'),
    createHash('sha256').update('actual Copyparty up2k small upload').digest('hex'))
  const persistedCards = await (await request('/api/custom-service-cards', { auth: true })).json()
  assert.deepEqual(persistedCards.cards.map((card) => card.name), ['Library', 'Plex'], 'custom card settings remain intact across process restart')
  const persistedDashboardOrder = await (await request('/api/dashboard-cards/order', { auth: true })).json()
  assert.deepEqual(persistedDashboardOrder.keys.slice(0, expectedDashboardOrderAfterRestart.length), expectedDashboardOrderAfterRestart,
    'saved card order survives restart; newly registered cards are appended')
  assert.ok(persistedDashboardOrder.keys.slice(expectedDashboardOrderAfterRestart.length).every((cardKey) => cardKey.startsWith('service:')),
    'newly registered services are appended after the existing saved order')
  const postHeaders = { Origin: local, 'X-XSRF-TOKEN': cookies.get('XSRF-TOKEN'), 'Content-Type': 'application/json' }
  const resetDashboardOrder = await request('/api/dashboard-cards/reset', { auth: true, method: 'POST', headers: postHeaders })
  assert.equal(resetDashboardOrder.status, 200, await resetDashboardOrder.clone().text())
  assert.notDeepEqual((await resetDashboardOrder.json()).keys, [], 'default dashboard order can be restored')
  const stoppedFileSharing = await request('/api/file-sharing', {
    auth: true, method: 'POST', headers: postHeaders, body: JSON.stringify({ action: 'stop' }),
  })
  assert.equal(stoppedFileSharing.status, 200)
  assert.equal((await stoppedFileSharing.json()).enabled, false, 'the service can be disabled before unrelated application restart tests')
  for (const id of customCardIds) await request(`/api/custom-service-cards/${id}`, { auth: true, method: 'DELETE', headers: postHeaders })
  assert.deepEqual((await (await request('/api/custom-service-cards', { auth: true })).json()).cards, [])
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


test('access settings persist password rotation, confirmed LAN access and password removal', async () => {
  redis = launch('redis-server', ['--bind', '127.0.0.1', '--port', String(redisPort), '--save', '', '--appendonly', 'no'])
  await awaitCondition(() => redis.output().includes('Ready to accept connections'), redis.output)
  web = launch(process.execPath, ['build/bin/server.js'])
  await awaitCondition(async () => (await request('/api/health')).ok, web.output)
  assert.equal((await logIn()).status, 302)
  const previous = await accessPage()
  const previousCookies = new Map(cookies)
  const stream = await request('/__transmit/events?uid=settings-revocation', { auth: true })
  assert.equal(stream.status, 200)
  const streamClosed = stream.text()
  streamClosed.catch(() => {})
  const newPassword = 'different test administrator password'
  assert.equal((await saveAccess({ ...previous, password: newPassword, lanEnabled: true })).status, 200)
  await streamClosed
  for (const [name, value] of previousCookies) cookies.set(name, value)
  assert.equal((await request('/api/system/services', { auth: true })).status, 401)
  assert.equal((await logIn()).status, 401)
  assert.equal((await logIn(newPassword)).status, 302)
  let next = await accessPage()
  assert.equal(next.authEnabled, true)
  assert.equal(next.lanEnabled, true)
  assert.equal(next.activeLan, false)

  await stop(web)
  web = launch(process.execPath, ['build/bin/server.js'], { HOST: '192.0.2.1', NOMAD_ALLOW_LAN: 'false' })
  await awaitCondition(async () => (await request('/api/health')).ok, web.output)
  next = await accessPage()
  assert.equal(next.activeLan, true)
  const lanAddress = Object.values(networkInterfaces()).flat()
    .find((address) => address?.family === 'IPv4' && !address.internal)?.address
  const lanApi = lanAddress && `http://${lanAddress}:${webPort}/api/system/services`
  const lanCyberChef = lanAddress && `http://${lanAddress}:${webPort}/settings/cyberchef`
  if (lanApi) {
    assert.equal((await fetch(lanApi, { signal: AbortSignal.timeout(3000) })).status, 401)
    const authenticatedCookie = Array.from(cookies, ([name, value]) => `${name}=${value}`).join('; ')
    assert.equal((await fetch(lanApi, {
      headers: { Cookie: authenticatedCookie }, signal: AbortSignal.timeout(3000),
    })).status, 200, 'valid administrator session can access the API through the LAN listener')
  }
  if (lanCyberChef) {
    const page = await fetch(lanCyberChef, { redirect: 'manual', signal: AbortSignal.timeout(3000) })
    assert.equal(page.status, 302)
    assert.equal(page.headers.get('location'), '/login')
  }
  assert.equal((await saveAccess({ ...next, authEnabled: false })).status, 400)
  assert.equal((await saveAccess({ ...next, authEnabled: false, lanEnabled: false })).status, 400)
  assert.equal((await saveAccess({ ...next, authEnabled: false, confirmed: true })).status, 200)
  if (lanApi) assert.equal((await fetch(lanApi, { signal: AbortSignal.timeout(3000) })).status, 200)
  if (lanCyberChef) assert.equal((await fetch(lanCyberChef, { signal: AbortSignal.timeout(3000) })).status, 200)
  assert.equal((await request('/api/system/services')).status, 200)

  await stop(web)
  web = launch(process.execPath, ['build/bin/server.js'])
  await awaitCondition(async () => (await request('/api/health')).ok, web.output)
  next = await accessPage()
  assert.equal(next.activeLan, true)
  assert.equal(next.authEnabled, false)
  assert.equal(next.hasPassword, true)
  assert.equal((await saveAccess({ ...next, lanEnabled: false, password: null })).status, 200)
  next = await accessPage()
  assert.equal(next.lanEnabled, false)
  assert.equal(next.activeLan, true)
  if (lanApi) assert.equal((await fetch(lanApi, { signal: AbortSignal.timeout(3000) })).status, 403)
  if (lanCyberChef) assert.equal((await fetch(lanCyberChef, { signal: AbortSignal.timeout(3000) })).status, 403)
  assert.equal(JSON.parse(await readFile(join(root, 'config', 'administrator'), 'utf8')).passwordHash, null)
  await stop(web)
  web = launch(process.execPath, ['build/bin/server.js'], { HOST: '0.0.0.0', NOMAD_ALLOW_LAN: 'true' })
  await awaitCondition(async () => (await request('/api/health')).ok, web.output)
  next = await accessPage()
  assert.equal(next.activeLan, false)
  assert.equal(next.lanEnabled, false)
  if (lanApi) {
    await assert.rejects(fetch(lanApi, { signal: AbortSignal.timeout(3000) }),
      (error) => error.cause?.code === 'ECONNREFUSED')
  }
  assert.equal(next.hasPassword, false)
  assert.equal(next.authEnabled, false)
  assert.equal(await readFile(join(root, 'config', 'app-key'), 'utf8'), key)
  await stop(web)
  await stop(redis)
})
