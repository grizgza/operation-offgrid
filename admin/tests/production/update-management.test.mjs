import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const routeFile = new URL('../../start/routes.ts', import.meta.url)
const controllerFile = new URL('../../app/controllers/settings_controller.ts', import.meta.url)
const serviceFile = new URL('../../app/services/application_update_status_service.ts', import.meta.url)
const backendFile = new URL('../../app/services/application_update_backend_service.ts', import.meta.url)
const pageFile = new URL('../../inertia/pages/settings/application-updates.tsx', import.meta.url)
const navFile = new URL('../../inertia/layouts/SettingsLayout.tsx', import.meta.url)
const kernelFile = new URL('../../start/kernel.ts', import.meta.url)
const shieldFile = new URL('../../config/shield.ts', import.meta.url)

test('Application Updates stays distinct while exposing only the narrow update API and read-only recovery inspection', async () => {
  const routes = await readFile(routeFile, 'utf8')
  const controller = await readFile(controllerFile, 'utf8')
  const nav = await readFile(navFile, 'utf8')
  const [kernel, shield] = await Promise.all([kernelFile, shieldFile].map((file) => readFile(file, 'utf8')))
  assert.match(routes, /router\.get\('\/application-updates', \[SettingsController, 'applicationUpdates'\]\)/)
  assert.match(routes, /router\.put\('\/api\/application-updates\/packages'/)
  assert.match(routes, /router\.post\('\/api\/application-updates\/transactions\/\:id\/activate'/)
  assert.match(routes, /router\.get\('\/api\/application-updates\/transactions\/\:id\/recovery'/)
  assert.doesNotMatch(routes, /router\.post\('\/api\/application-updates\/[^']*(?:restore|recover)/i)
  assert.match(controller, /applicationUpdateStatus\.snapshot\(\)/)
  assert.match(controller, /applicationUpdateBackend\.capability\(\)/)
  assert.match(nav, /name: 'Application Updates',[\s\S]*?href: '\/settings\/application-updates'/)
  assert.match(kernel, /validate_origin_middleware/)
  assert.match(kernel, /require_admin_middleware/)
  assert.match(kernel, /shield_middleware/)
  assert.match(shield, /csrf:\s*\{\s*enabled: true/)
})

test('device-local authorization warns against entering update codes over unencrypted LAN HTTP', async () => {
  const page = await readFile(pageFile, 'utf8')
  assert.match(page, /browserUpdateEnabled && display\.authorizationMode === 'device-local-code'/)
  assert.match(page, /Use Android Chrome on this device with the isolated loopback runtime/)
  assert.match(page, /Never enter a one-time update code through unencrypted LAN HTTP/)
})

test('live readiness fails closed without isolated runtime markers and trusted signing configuration', async () => {
  const service = await readFile(backendFile, 'utf8')
  const controller = await readFile(controllerFile, 'utf8')
  assert.match(service, /descriptor\.productionTargetingDisabled !== true/)
  assert.match(service, /marker\.productionTargetingDisabled !== true/)
  assert.match(service, /updateTrustPurpose !== 'isolated-test-only'/)
  assert.match(service, /Legacy\/source-based and unapproved runtimes cannot use browser updates/)
  assert.match(controller, /mutationRoutesAvailable: capability\.eligible/)
})

test('synthetic previews remain development-only and live controls require backend eligibility', async () => {
  const controller = await readFile(controllerFile, 'utf8')
  const page = await readFile(pageFile, 'utf8')
  assert.match(controller, /developmentPreviewAllowed: process\.env\.NODE_ENV === 'development'/)
  assert.match(page, /developmentPreviewAllowed &&/)
  assert.match(page, /Synthetic data/)
  assert.match(page, /disabled=\{!browserUpdateEnabled/)
  assert.match(page, /IMPORT PACKAGE/)
  assert.match(page, /PREPARE PACKAGE/)
  assert.match(page, /transactionAction\('activate'/)
  assert.match(page, /transactionAction\('cancel'/)
  assert.match(page, /Inspect recovery details/)
  assert.match(page, /no browser restoration action exists/)
})

test('status UI covers transaction, storage, compatibility blockers, history and recovery states', async () => {
  const page = await readFile(pageFile, 'utf8')
  for (const phase of ['validating', 'staging', 'checkpointing', 'ready', 'stopping', 'migrating', 'activating', 'starting', 'health-checking', 'complete', 'failed', 'recovery-required']) {
    assert.ok(page.includes(`'${phase}'`), `missing phase ${phase}`)
  }
  for (const text of ['Platform and application compatibility', 'Database migrations', 'Storage', 'Interruption estimate', 'Checkpoint integrity', 'Recent transactions', 'No active update transaction']) {
    assert.ok(page.includes(text), `missing review/status item ${text}`)
  }
})
