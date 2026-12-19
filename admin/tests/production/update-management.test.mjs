import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const routeFile = new URL('../../start/routes.ts', import.meta.url)
const controllerFile = new URL('../../app/controllers/settings_controller.ts', import.meta.url)
const serviceFile = new URL('../../app/services/application_update_status_service.ts', import.meta.url)
const pageFile = new URL('../../inertia/pages/settings/application-updates.tsx', import.meta.url)
const navFile = new URL('../../inertia/layouts/SettingsLayout.tsx', import.meta.url)

test('Application Updates is a distinct read-only Settings route', async () => {
  const routes = await readFile(routeFile, 'utf8')
  const controller = await readFile(controllerFile, 'utf8')
  const nav = await readFile(navFile, 'utf8')
  assert.match(routes, /router\.get\('\/application-updates', \[SettingsController, 'applicationUpdates'\]\)/)
  assert.doesNotMatch(routes, /router\.(?:post|put|patch|delete)\('\/api\/application-updates/)
  assert.match(controller, /applicationUpdateStatus\.snapshot\(\)/)
  assert.match(nav, /name: 'Application Updates',[\s\S]*?href: '\/settings\/application-updates'/)
})

test('live readiness fails closed without isolated runtime markers and trusted signing configuration', async () => {
  const service = await readFile(serviceFile, 'utf8')
  assert.match(service, /descriptor\.productionTargetingDisabled === true/)
  assert.match(service, /marker\.productionTargetingDisabled === true/)
  assert.match(service, /state: 'blocked'/)
  assert.match(service, /Production signing trust is not configured/)
  assert.match(service, /mutationRoutesAvailable: false/)
})

test('fixtures are development-only and update, activation, upload, and recovery controls remain disabled', async () => {
  const controller = await readFile(controllerFile, 'utf8')
  const page = await readFile(pageFile, 'utf8')
  assert.match(controller, /developmentPreviewAllowed: process\.env\.NODE_ENV === 'development'/)
  assert.match(page, /developmentPreviewAllowed &&/)
  assert.match(page, /Synthetic data/)
  assert.match(page, /disabled className=.*Validate package/)
  assert.match(page, /disabled className=.*Prepare update/)
  assert.match(page, /disabled className=.*Activate update/)
  assert.match(page, /disabled className=.*Recovery controls unavailable/)
  assert.doesNotMatch(page, /axios\.(?:post|put|patch|delete)\(/)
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
