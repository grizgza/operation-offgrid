import { test } from '@japa/runner'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import JSZip from 'jszip'
import { EmulatorJSError, NativeEmulatorJS } from '#services/native_emulatorjs'

async function distribution(version: string, unsafe = false) {
  const zip = new JSZip()
  zip.file('data/loader.js', 'window.localLoader = true')
  zip.file('data/emulator.min.js', 'check&&this.checkForUpdates()')
  zip.file('data/emulator.min.css', 'body{}')
  zip.file('data/cores/cores.json', '[]')
  zip.file('LICENSE', 'GPL-3.0')
  if (unsafe) zip.file('../outside.txt', 'blocked')
  const bytes = await zip.generateAsync({ type: 'nodebuffer' })
  const path = join(tmpdir(), `emulatorjs-${version}-${Date.now()}.7z`)
  await writeFile(path, bytes)
  return { bytes, path, release: { version, sha256: createHash('sha256').update(bytes).digest('hex'), url: 'https://release.invalid/emulatorjs.7z' } }
}

test('EmulatorJS verifies, stages and atomically activates the pinned distribution', async ({ assert }) => {
  if (spawnSync('bsdtar', ['--version']).error) return
  const root = await mkdtemp(join(tmpdir(), 'nomad-emulatorjs-install-'))
  const fixture = await distribution('4.2.3')
  const app = new NativeEmulatorJS(root, fixture.release)
  try {
    assert.equal((await app.install(fixture.path)).version, '4.2.3')
    const active = app.installation()
    assert.isNotNull(active)
    assert.equal(active!.archiveSha256, fixture.release.sha256)
    const patched = await readFile(join(root, active!.directory, 'data', 'emulator.min.js'), 'utf8')
    assert.equal(patched, 'check&&void 0')
    assert.equal(await readFile(join(root, active!.directory, 'data', 'NOMAD-LICENSE-AND-VERSION.txt'), 'utf8').then((text) => text.includes(fixture.release.sha256)), true)

    const corrupt = join(root, 'corrupt.7z')
    await writeFile(corrupt, Buffer.from('not the pinned archive'))
    await assert.rejects(() => app.install(corrupt), EmulatorJSError)
    assert.equal(app.installation()?.directory, active!.directory, 'a failed update keeps the prior runtime active')

    const unsafe = await distribution('4.2.4', true)
    const unsafeApp = new NativeEmulatorJS(root, unsafe.release)
    await assert.rejects(() => unsafeApp.install(unsafe.path), /unsafe or unexpected path/)
    assert.equal(app.installation()?.directory, active!.directory, 'an unsafe update does not replace the working runtime')
    await app.remove()
    assert.isNull(app.installation())
  } finally {
    await rm(fixture.path, { force: true })
    await rm(root, { recursive: true, force: true })
  }
})

test('the local player leaves EmulatorJS Start Game visible and clickable', async ({ assert }) => {
  const css = await readFile(new URL('../../resources/native/emulatorjs/player.css', import.meta.url), 'utf8')
  const player = await readFile(new URL('../../resources/native/emulatorjs/player.js', import.meta.url), 'utf8')
  const controller = await readFile(new URL('../../app/controllers/native_emulatorjs_controller.ts', import.meta.url), 'utf8')
  assert.match(css, /#game\s*\{[^}]*overflow:\s*visible/s)
  assert.match(css, /body\.emulator-active\s+#message\s*\{[^}]*pointer-events:\s*none/s)
  assert.match(player, /document\.body\.classList\.add\('emulator-active'\)/)
  assert.match(css, /#game \.ejs_menu_bar\s*\{[^}]*flex-wrap:\s*wrap/s)
  assert.match(css, /#game \.ejs_menu_bar\s*\{[^}]*transform:\s*none\s*!important/s)
  assert.match(css, /#game \.ejs_menu_bar \.ejs_menu_button\s*\{[^}]*min-width:\s*0/s)
  assert.match(css, /#game \.ejs_settings_parent\s*\{[^}]*position:\s*fixed[^}]*width:\s*min\(32rem, calc\(100% - 1rem\)\)[^}]*max-height:[^}]*overflow-y:\s*auto/s)
  assert.match(css, /#game \.ejs_settings_parent\.ejs_settings_center_left, #game \.ejs_settings_parent\.ejs_settings_center_right\s*\{[^}]*left:\s*auto\s*!important/s)
  assert.match(css, /#game \.ejs_parent_option_div\s*\{[^}]*flex-wrap:\s*wrap/s)
  assert.match(css, /#game \.ejs_option_row, #game \.ejs_back_button\s*\{[^}]*white-space:\s*normal/s)
  assert.match(controller, /<section id="emulator-shell"[^>]*>[\s\S]*<nav id="player-toolbar"[\s\S]*id="back-library"[\s\S]*id="fullscreen"[\s\S]*<div id="game"/)
  assert.match(css, /#player-toolbar\s*\{[^}]*justify-content:\s*space-between/s)
  assert.match(css, /#player-toolbar button\s*\{[^}]*min-width:\s*0/s)
  assert.match(css, /#emulator-shell:fullscreen[^}]*width:\s*100vw/s)
  assert.match(css, /#emulator-shell:fullscreen #back-library[^}]*display:\s*none/s)
  assert.match(css, /#emulator-shell:fullscreen #game[^}]*flex:\s*1 1 auto/s)
  assert.match(player, /emulatorShell\.requestFullscreen\(\{ navigationUI: 'hide' \}\)/)
  assert.match(player, /document\.exitFullscreen\(\)/)
  assert.match(player, /aria-label', active \? 'Exit Fullscreen' : 'Fullscreen'/)
  assert.match(player, /fullscreenButton\.addEventListener\('click', toggleFullscreen\)/)
  assert.match(player, /document\.addEventListener\('fullscreenchange', syncFullscreenState\)/)
  assert.match(player, /fullscreenIcons\[active \? 'exit' : 'enter'\]/)
  assert.match(player, /startButton\.addEventListener\('click', startGame\)/, 'fullscreen controls do not replace the existing game-start gesture')
  assert.notMatch(css, /(?:html|body)\s*\{[^}]*overflow-x:\s*hidden/s)
})
