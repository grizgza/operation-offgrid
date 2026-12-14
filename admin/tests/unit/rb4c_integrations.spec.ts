import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'

test('Copyparty OFFGRID skin uses its supported CSS hook and a protected gateway asset', async ({ assert }) => {
  const service = await readFile(new URL('../../app/services/native_copyparty_service.ts', import.meta.url), 'utf8')
  const controller = await readFile(new URL('../../app/controllers/native_file_sharing_controller.ts', import.meta.url), 'utf8')
  const css = await readFile(new URL('../../resources/native/copyparty/offgrid.css', import.meta.url), 'utf8')

  assert.match(service, /COPYPARTY_VERSION = '1\.20\.29'/)
  assert.match(service, /--css-browser=\/file-manager\//)
  assert.match(controller, /assertProxyAllowed\([\s\S]*?\)/)
  assert.match(controller, /requestedPath === '\/file-manager\/.nomad-offgrid\.css'/)
  assert.isBelow(controller.indexOf('await nativeCopyparty.assertProxyAllowed('), controller.indexOf("requestedPath === '/file-manager/.nomad-offgrid.css'"))
  assert.match(controller, /join\(applicationRoot, 'resources\/native\/copyparty\/offgrid\.css'\)/)
  assert.match(css, /html\.y\s*\{/)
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
