// Local synthetic browser check; requires Chrome and uses a disposable browser profile.
import { createServer } from 'vite'
import tailwind from '@tailwindcss/vite'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '../..')
const profile = await mkdtemp(join(tmpdir(), 'offgrid-service-logs-chrome-'))
const virtual = {
  'virtual:service-entry': `import React from 'react'; import {createRoot} from 'react-dom/client';
    import '/inertia/css/app.css'; import Page from '/inertia/pages/settings/service-logs.tsx';
    const originalFetch = window.fetch.bind(window);
    window.fetch = (url, options) => String(url) === '/api/system/service-diagnostics'
      ? Promise.resolve(new Response(JSON.stringify({capturedAt: new Date().toISOString(), services: [
        {id:'web', name:'Web server', status:'running', uptimeSeconds:80, cpuPercent:2.5, memoryBytes:10485760, recovery:'Managed', logs:['Server ready'], history:['Restart completed successfully']},
        {id:'worker', name:'Download worker', status:'stopped', uptimeSeconds:null, cpuPercent:null, memoryBytes:null, recovery:'Managed', logs:[], history:[]}
      ]}), {status:200, headers:{'Content-Type':'application/json'}}))
      : originalFetch(url, options);
    createRoot(document.getElementById('root')).render(React.createElement(Page));`,
  'virtual:service-layout': `import React from 'react'; export default function Layout({children}) { return React.createElement('div', {}, children) }`,
  '@inertiajs/react': `export function Head() { return null }`,

}
const mock = { name: 'backup-visual-fixtures', enforce: 'pre',
  resolveId(id) { if (Object.hasOwn(virtual, id)) return '\0' + id },
  load(id) { if (id.startsWith('\0') && Object.hasOwn(virtual, id.slice(1))) return virtual[id.slice(1)] },
  configureServer(server) { server.middlewares.use((req, res, next) => {
    if (req.url !== '/') return next()
    res.setHeader('Content-Type', 'text/html')
    res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/@id/virtual:service-entry"></script></body></html>')
  }) },
}
let server, chrome, socket
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
try {
  server = await createServer({ root, configFile: false, plugins: [mock, tailwind()], esbuild: { jsx: 'automatic' },
    resolve: { alias: [{ find: /^~\/layouts\/SettingsLayout$/, replacement: 'virtual:service-layout' }, { find: /^~\//, replacement: root + '/inertia/' }] },
    server: { host: '127.0.0.1', port: 0, strictPort: false }, logLevel: 'error' })
  await server.listen()
  const port = server.httpServer.address().port
  chrome = spawn(process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' })
  let endpoint
  for (let i = 0; i < 100; i++) {
    try { endpoint = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; break } catch {}
    await delay(100)
  }
  assert.ok(endpoint, 'Chrome debugging endpoint did not start')
  const pages = await (await fetch('http://127.0.0.1:' + endpoint + '/json/list')).json()
  socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let nextId = 0
  const pending = new Map()
  socket.onmessage = e => {
    const message = JSON.parse(e.data)
    if (!message.id) return
    const entry = pending.get(message.id)
    if (!entry) return
    pending.delete(message.id)
    message.error ? entry.reject(new Error(message.error.message)) : entry.resolve(message.result)
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value
  await send('Page.navigate', { url: 'http://127.0.0.1:' + port + '/' })
  for (let i = 0; i < 100 && !await evaluate('document.body?.innerText.includes("Restart and recovery history")'); i++) await delay(100)
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    for (const theme of ['light', 'dark']) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false })
      const state = await evaluate(`document.documentElement.dataset.theme = '${theme}';
        ({ width: window.innerWidth, client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
          title: document.querySelector('h2')?.textContent, theme: document.documentElement.dataset.theme,
          color: getComputedStyle(document.documentElement).colorScheme,
          buttons: [...document.querySelectorAll('button')].map(x => x.textContent) })`)
      assert.equal(state.width, width)
      assert.ok(state.scroll <= state.client, 'horizontal overflow at ' + width + '/' + theme)
      assert.equal(state.color, theme, 'Theme CSS not applied: ' + JSON.stringify(await evaluate('({sheets: [...document.styleSheets].map(s=>s.href), styles: [...document.querySelectorAll("style")].map(s=>s.textContent.slice(0,100)), theme: document.documentElement.dataset.theme})')))
      assert.ok(state.buttons.includes('Refresh'))
      assert.ok(state.buttons.includes('Copy diagnostics'))
      console.log(width + 'px ' + theme + ': PASS')
    }
  }
  await evaluate(`[...document.querySelectorAll('button')].find(x => x.textContent.includes('Download worker')).click();
    document.body.innerText.includes('Web server diagnostics')`)
  await delay(100)
  assert.ok(await evaluate('document.body.innerText.includes("Download worker diagnostics")'))
  await evaluate(`[...document.querySelectorAll('button')].find(x => x.textContent === 'Refresh').click()`)
  await delay(100)
  assert.ok(await evaluate('document.body.innerText.includes("Download worker diagnostics")'))
  console.log('Service selection and refresh: PASS')
} finally {
  socket?.close()
  if (chrome && chrome.exitCode === null) {
    chrome.kill('SIGTERM')
    await new Promise(resolve => chrome.once('exit', resolve))
  }
  if (server) await server.close()
  await rm(profile, { recursive: true, force: true })
}
