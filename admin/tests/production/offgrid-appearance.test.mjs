import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../../public/branding/offgrid-appearance.js', import.meta.url), 'utf8')
function fixture(values = {}, dark = false, inline = false) {
  const storage = new Map(Object.entries(values))
  const events = new Map(), mediaEvents = new Map()
  const media = { matches: dark, addEventListener: (name, fn) => mediaEvents.set(name, fn) }
  const document = { documentElement: { dataset: {} }, querySelector: () => null }
  const window = {
    __nomadInlinePlayer: inline,
    matchMedia: () => media,
    addEventListener: (name, fn) => events.set(name, fn),
    dispatchEvent: (event) => { events.get(event.type)?.(event) },
  }
  class CustomEvent { constructor(type, options) { this.type = type; this.detail = options.detail } }
  const localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }
  runInNewContext(source, { window, document, localStorage, CustomEvent })
  return { window, document, storage, events, changeSystem: (value) => { media.matches = value; mediaEvents.get('change')() } }
}
test('legacy preferences and defaults are preserved', () => {
  assert.equal(fixture().document.documentElement.dataset.theme, 'dark')
  assert.equal(fixture({ 'nomad:theme': 'day ops' }).document.documentElement.dataset.theme, 'light')
  assert.equal(fixture({ 'nomad:theme': 'dark' }).window.OffgridAppearance.get().preference, 'dark')
})
test('system follows OS changes and survives reload, while explicit themes remain fixed', () => {
  const f = fixture({}, false)
  f.window.OffgridAppearance.set('system')
  assert.equal(f.document.documentElement.dataset.theme, 'light')
  f.changeSystem(true)
  assert.equal(f.document.documentElement.dataset.theme, 'dark')
  assert.equal(f.storage.get('nomad:appearance'), 'system')
  const reloaded = fixture(Object.fromEntries(f.storage), false)
  assert.equal(reloaded.document.documentElement.dataset.theme, 'light')
  reloaded.window.OffgridAppearance.set('dark')
  reloaded.changeSystem(false)
  assert.equal(reloaded.document.documentElement.dataset.theme, 'dark')
})
test('cross-tab changes reconcile and fullscreen player remains untouched', () => {
  const f = fixture()
  f.storage.set('nomad:appearance', 'light')
  f.events.get('storage')({ key: 'nomad:appearance' })
  assert.equal(f.document.documentElement.dataset.theme, 'light')
  f.window.__nomadInlinePlayer = true
  f.window.OffgridAppearance.set('dark')
  assert.equal(f.document.documentElement.dataset.theme, 'light')
})
test('standalone library mounts shared footer outside the player and uses the shared appearance controller', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
  const controller = read('../../app/controllers/native_emulatorjs_controller.ts')
  const library = read('../../resources/native/emulatorjs/library.js')
  const footer = read('../../inertia/retro-footer.tsx')
  const layout = read('../../resources/views/inertia_layout.edge')
  assert.match(controller, /offgrid-appearance\.js/)
  assert.match(controller, /<\/main><div id="offgrid-retro-footer"/)
  assert.match(footer, /FooterContents/)
  assert.match(library, /__offgridUnmountRetroFooter\?\.\(\)[\s\S]*document\.body\.innerHTML/)
  assert.match(layout, /offgrid-appearance\.js/)
  const player = controller.split('const playerPage = ')[1].split('async function getSharedStylesheet')[0]
  assert.doesNotMatch(player, /offgrid-retro-footer/)
})
