// Local CDP assessment helper. Connect only to a deliberately opened test Chrome.
import fs from 'node:fs/promises'
const [port = '19226', action = 'tree', frameKind = 'parent', expression = ''] = process.argv.slice(2)
const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(5000) })).json()
const target = targets.find(t => t.type === 'page' && t.url.includes(':18770/'))
  ?? targets.find(t => t.type === 'page' && t.url.includes('127.0.0.1:18770/'))
if (!target) throw new Error('Assessment tab not found')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
let id = 0
const pending = new Map()
const contexts = new Map()
ws.onmessage = e => {
  const m = JSON.parse(e.data)
  if (m.method === 'Runtime.executionContextCreated') {
    const c = m.params.context
    if (c.auxData?.isDefault) contexts.set(c.auxData.frameId, c.id)
  }
  if (!m.id || !pending.has(m.id)) return
  const [resolve, reject, timer] = pending.get(m.id)
  clearTimeout(timer); pending.delete(m.id)
  m.error ? reject(new Error(m.error.message)) : resolve(m.result)
}
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const n = ++id
    const timer = setTimeout(() => { pending.delete(n); reject(new Error(method + ' timed out')) }, 12000)
    pending.set(n, [resolve, reject, timer]); ws.send(JSON.stringify({ id: n, method, params }))
  })
}
try {
  await send('Page.enable'); await send('Runtime.enable')
  if (action === 'reload') {
    await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true })
    await send('Page.reload', { ignoreCache: true })
    await new Promise(r => setTimeout(r, 6000))
    await send('Network.setCacheDisabled', { cacheDisabled: false })
  }
  const tree = (await send('Page.getFrameTree')).frameTree
  const flatten = t => [t.frame, ...(t.childFrames ?? []).flatMap(flatten)]
  const frames = flatten(tree)
  if (action === 'cookies') {
    await send('Network.enable')
    const c = await send('Network.getCookies', { urls: frames.map(f => f.url) })
    console.log(JSON.stringify(c.cookies.map(({name,domain,path,httpOnly,sameSite,secure}) => ({name,domain,path,httpOnly,sameSite,secure}))))
  } else if (action === 'tree' || action === 'reload') {
    console.log(JSON.stringify(frames.map(({ id, url, securityOrigin }) => ({ id, url: url.split('#')[0], securityOrigin })), null, 2))
  } else if (action === 'eval') {
    const f = frameKind === 'parent' ? frames[0] : frames.find(f => f.url.includes(frameKind === 'app' ? ':18771/' : ':18772/'))
    if (!f) throw new Error('Frame not found: ' + frameKind)
    let contextId
    if (frameKind !== 'parent') contextId = contexts.get(f.id)
    if (frameKind !== 'parent' && !contextId) throw new Error('Default frame context unavailable')
    const result = await send('Runtime.evaluate', { expression, contextId, returnByValue: true, awaitPromise: true, userGesture: true })
    console.log(JSON.stringify(result.result.value ?? result.exceptionDetails ?? result.result))
  } else if (action === 'shot') {
    const image = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false })
    await fs.writeFile(frameKind, Buffer.from(image.data, 'base64'))
  }
} finally { ws.close() }
