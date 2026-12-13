import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'

test('native Information Library dashboard cards open the Kiwix catalog through N.O.M.A.D.', async ({ assert }) => {
  const system = await readFile(new URL('../../app/services/system_service.ts', import.meta.url), 'utf8')
  const routes = await readFile(new URL('../../start/routes.ts', import.meta.url), 'utf8')
  const controller = await readFile(new URL('../../app/controllers/native_kiwix_controller.ts', import.meta.url), 'utf8')

  assert.match(system, /const isNativeKiwix = !isDocker && service\.service_name === SERVICE_NAMES\.KIWIX/)
  assert.match(system, /isNativeKiwix \? '\/information-library'/)
  assert.include(routes, "router.get('/information-library', [NativeKiwixController, 'open'])")
  assert.include(routes, "router.get('/information-library/', [NativeKiwixController, 'proxy'])")
  assert.include(routes, "router.get('/information-library/*', [NativeKiwixController, 'proxy'])")

  assert.match(controller, /response\.redirect\('\/settings\/kiwix\?reason=no-archives'\)/)
  assert.match(controller, /response\.redirect\('\/settings\/kiwix\?reason=unavailable'\)/)
  assert.match(controller, /new URL\(rawUrl, 'http:\/\/nomad\.invalid'\)/)
  assert.match(controller, /target\.pathname !== `\$\{serviceRoot\}\/` && !target\.pathname\.startsWith\(`\$\{serviceRoot\}\/`\)/)
  assert.match(controller, /method !== 'GET' && method !== 'HEAD'/)
  assert.match(controller, /host: '127\.0\.0\.1', port: kiwixPort/)
  assert.match(controller, /reply\.pipe\(outgoing\)/)
})

test('native Kiwix serves its catalog under the protected Information Library prefix', async ({ assert }) => {
  const helper = await readFile(new URL('../../resources/native/kiwix.sh', import.meta.url), 'utf8')
  const lanProxy = await readFile(new URL('../../app/services/kiwix_lan.ts', import.meta.url), 'utf8')
  const settings = await readFile(new URL('../../inertia/pages/settings/kiwix.tsx', import.meta.url), 'utf8')

  assert.include(helper, '--urlRootLocation=/information-library')
  assert.include(helper, '127.0.0.1:$port/information-library/catalog/v2/entries')
  assert.include(helper, 'legacy_healthy()')
  assert.include(lanProxy, "incoming.method !== 'GET' && incoming.method !== 'HEAD'")
  assert.include(settings, 'href="/information-library/"')
  assert.include(settings, 'No ZIM archives are installed yet')
})
