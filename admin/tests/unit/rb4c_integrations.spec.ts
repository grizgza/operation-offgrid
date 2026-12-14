import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'

test('Copyparty OFFGRID skin uses its supported CSS hook and a protected gateway asset', async ({ assert }) => {
  const service = await readFile(new URL('../../app/services/native_copyparty_service.ts', import.meta.url), 'utf8')
  const controller = await readFile(new URL('../../app/controllers/native_file_sharing_controller.ts', import.meta.url), 'utf8')
  const css = await readFile(new URL('../../resources/native/copyparty/offgrid.css', import.meta.url), 'utf8')
  const themeScript = await readFile(new URL('../../resources/native/copyparty/offgrid-theme.js', import.meta.url), 'utf8')

  assert.match(service, /COPYPARTY_VERSION = '1\.20\.29'/)
  assert.match(service, /--css-browser=\/file-manager\//)
  assert.match(service, /--js-browser=\/file-manager\//)
  assert.match(controller, /assertProxyAllowed\([\s\S]*?\)/)
  assert.match(controller, /'\/file-manager\/.nomad-offgrid\.css'/)
  assert.match(controller, /'\/file-manager\/.nomad-offgrid\.js'/)
  assert.isBelow(controller.indexOf('await nativeCopyparty.assertProxyAllowed('), controller.indexOf('const skinAssets:'))
  assert.match(controller, /file: 'offgrid\.css'/)
  assert.match(controller, /file: 'offgrid-theme\.js'/)
  assert.match(themeScript, /localStorage\.getItem\(key\)/)
  assert.match(themeScript, /addEventListener\('storage'/)
  assert.match(css, /#files thead th/)
  assert.match(css, /#rcm/)
  assert.match(css, /#path::before/)
  assert.match(css, /#u2btn:hover/)
  assert.match(css, /#u2cards a\.act/)
  assert.match(css, /#u2tab td/)
  assert.match(css, /@media \(max-width: 45em\)/)
  assert.match(css, /html\.y, html\[data-nomad-theme='light'\]/)
  assert.match(css, /--btn-1-bg:\s*#a4aa72/)
})

test('PDF.js viewer follows the app theme through its same-origin frame without editing upstream assets', async ({ assert }) => {
  const page = await readFile(new URL('../../inertia/pages/documents.tsx', import.meta.url), 'utf8')
  const controller = await readFile(new URL('../../app/controllers/native_documents_controller.ts', import.meta.url), 'utf8')
  assert.match(page, /useThemeContext/)
  assert.match(page, /applyPdfTheme\(frameWindow!\.document, theme\)/)
  assert.match(page, /root\.style\.setProperty\(property, value\)/)
  assert.match(controller, /frame-ancestors 'self'/)
})

test('MDXEditor maps editor and popup palettes to OFFGRID tokens in both themes', async ({ assert }) => {
  const notes = await readFile(new URL('../../inertia/pages/notes.css', import.meta.url), 'utf8')
  const component = await readFile(new URL('../../inertia/pages/notes.tsx', import.meta.url), 'utf8')
  assert.match(component, /className=\{theme === 'dark' \? 'dark-theme' : 'light-theme'\}/)
  assert.match(notes, /:root\[data-theme='light'\][\s\S]*?--baseBase:/)
  assert.match(notes, /:root\[data-theme='dark'\][\s\S]*?--accentSolid:/)
  assert.match(notes, /\.notes-editor \.light-theme[\s\S]*?--blue-9: #58633d/)
  assert.match(notes, /\.notes-editor \.dark-theme[\s\S]*?--blue-9: #a4aa72/)
})
