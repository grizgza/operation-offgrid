import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const root = new URL('../../resources/native/kolibri/', import.meta.url)
const css = await readFile(new URL('offgrid-theme.css', root), 'utf8')
const bridge = await readFile(new URL('offgrid-bridge.js', root), 'utf8')

function luminance(hex) {
  if (hex.length === 4) hex = '#' + [...hex.slice(1)].map(v => v + v).join('')
  const rgb = hex.match(/[a-f\d]{2}/gi).map(v => parseInt(v, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test('theme text and action pairs meet ordinary text contrast', () => {
  for (const theme of ['light', 'dark']) {
    const block = css.match(new RegExp('html\\[data-offgrid-theme="' + theme + '"\\]\\s*\\{([^}]+)\\}'))[1]
    const tokens = Object.fromEntries([...block.matchAll(/--og-([\w-]+):\s*(#[\da-f]{3,6})/gi)].map(m => [m[1], m[2]]))
    const muted = css.match(new RegExp('html\\[data-offgrid-theme="' + theme + '"\\]\\s*\\{([^}]+)\\}', 'g'))
      .join(' ').match(/--og-muted:\s*(#[\da-f]{6})/i)[1]
    for (const surface of ['page', 'surface', 'elevated']) {
      assert.ok(contrast(tokens.text, tokens[surface]) >= 4.5, theme + ' text on ' + surface)
      assert.ok(contrast(tokens.action, tokens[surface]) >= 4.5, theme + ' action on ' + surface)
      assert.ok(contrast(muted, tokens[surface]) >= 4.5, theme + ' muted on ' + surface)
    }
    assert.ok(contrast(tokens.on, tokens.action) >= 4.5, theme + ' action label')
  }
})

test('theme bridge accepts only the parent origin and source and retains the auth heading scope', () => {
  const handlers = {}, stored = {}, parent = { postMessage() {} }
  const heading = { textContent: 'Kolibri' }
  const html = { dataset: {} }
  const document = {
    currentScript: { dataset: { parentOrigin: 'http://example.test:8080' } },
    documentElement: html, body: {},
    querySelectorAll(s) { return s.includes('.kolibri-title') ? [heading] : [] },
    addEventListener() {},
  }
  const window = { parent, addEventListener(type, fn) { handlers[type] = fn } }
  const context = {
    document, window, URL,
    sessionStorage: { getItem(k) { return stored[k] }, setItem(k, v) { stored[k] = v } },
    MutationObserver: class { constructor(fn) { this.fn = fn } observe() { this.fn() } },
    requestAnimationFrame(fn) { fn() },
  }
  vm.runInNewContext(bridge, context)
  assert.equal(html.dataset.offgridTheme, 'light')
  assert.equal(heading.textContent, 'Education Platform')
  handlers.message({ origin: 'http://evil.test', source: parent, data: { type: 'offgrid:theme', theme: 'dark' } })
  handlers.message({ origin: 'http://example.test:8080', source: {}, data: { type: 'offgrid:theme', theme: 'dark' } })
  handlers.message({ origin: 'http://example.test:8080', source: parent, data: { type: 'offgrid:theme', theme: 'dark', extra: true } })
  assert.equal(html.dataset.offgridTheme, 'light')
  handlers.message({ origin: 'http://example.test:8080', source: parent, data: { type: 'offgrid:theme', theme: 'dark' } })
  assert.equal(html.dataset.offgridTheme, 'dark')
  assert.equal(stored['offgrid-kolibri-theme'], 'dark')
})

test('scoped overrides pair card and dialog surfaces and constrain the auth logo', () => {
  assert.match(css, /\.card-main-wrapper[\s\S]*?background-color:var\(--og-surface\)/)
  assert.match(css, /\.modal-overlay > \.modal\s*\{[\s\S]*?color:var\(--og-text\)/)
  assert.match(css, /\.fh \.box img\.logo\s*\{[\s\S]*?width:64px !important; height:64px !important/)
  assert.match(css, /\.default-folder-icon\s*\{[\s\S]*?background-color:var\(--og-elevated\)/)
})
