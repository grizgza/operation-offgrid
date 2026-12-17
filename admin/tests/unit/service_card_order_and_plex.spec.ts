import { test } from '@japa/runner'
import { isAllowedPlexAddress, classifyPlexIdentityResponse } from '#services/plex_availability_service'
import { isValidDashboardKey, mergeDashboardCardOrder, visibleDashboardCards } from '#services/dashboard_card_order_service'
import { STATIC_DASHBOARD_CARDS } from '../../inertia/lib/dashboard_card_registry.js'
import { clearPlexAvailabilityCache, getCachedPlexAvailability, plexAvailabilityCacheTtlMs } from '../../inertia/lib/plex_availability.js'

test('unified dashboard ordering keeps hidden service positions and rejects partial or unknown orders', ({ assert }) => {
  const stored = ['service:kiwix', 'custom:12', 'service:emulatorjs', 'system:maps']
  const visible = ['custom:12', 'service:emulatorjs', 'system:maps']
  assert.deepEqual(mergeDashboardCardOrder(stored, visible, ['system:maps', 'custom:12', 'service:emulatorjs']), [
    'service:kiwix', 'system:maps', 'custom:12', 'service:emulatorjs',
  ])
  assert.throws(() => mergeDashboardCardOrder(stored, visible, ['system:maps', 'custom:12']), /reorder every available/)
  assert.throws(() => mergeDashboardCardOrder(stored, visible, ['system:maps', 'custom:12', 'service:other']), /reorder every available/)
  assert.isTrue(isValidDashboardKey('service:file-sharing'))
  assert.isTrue(isValidDashboardKey('custom:12'))
  assert.isFalse(isValidDashboardKey('custom:0'))
  assert.isFalse(isValidDashboardKey('service:../../etc/passwd'))
})

test('dashboard registry shares the static cards and stable legacy default order', ({ assert }) => {
  const cards = visibleDashboardCards([
    { service_name: 'file-sharing', display_order: 11, ui_location: '/file-manager/' },
    { service_name: 'emulatorjs', display_order: 10, ui_location: '/retro-gaming' },
    { service_name: 'hidden-dependency', display_order: 1, ui_location: null },
  ], [{ id: 12, display_order: 0 }])
  assert.equal(cards.length, 12)
  assert.deepEqual(cards.filter((card) => card.displayOrder <= 11).sort((a, b) => a.displayOrder - b.displayOrder).map((card) => card.key), [
    'system:maps', 'system:translator', 'system:documents', 'system:notes', 'system:education', 'service:emulatorjs', 'service:file-sharing',
  ])
  assert.isTrue(cards.some((card) => card.key === STATIC_DASHBOARD_CARDS[4].key))
  assert.include(STATIC_DASHBOARD_CARDS, STATIC_DASHBOARD_CARDS.find((card) => card.key === 'system:notes')!)
  assert.equal(STATIC_DASHBOARD_CARDS.find((card) => card.key === 'system:notes')?.label, 'Notes')
  assert.equal(STATIC_DASHBOARD_CARDS.find((card) => card.key === 'system:notes')?.description, 'Create, organize and access your notes offline.')
  assert.isFalse(cards.some((card) => card.key === 'service:hidden-dependency'))
})

test('Plex availability accepts only private LAN targets and reports identity outcomes', ({ assert }) => {
  for (const address of ['10.1.2.3', '172.20.1.4', '192.168.50.54', 'fd12::1']) assert.isTrue(isAllowedPlexAddress(address))
  for (const address of ['127.0.0.1', '169.254.1.2', '8.8.8.8', '::1', 'fe80::1']) assert.isFalse(isAllowedPlexAddress(address))

  assert.equal(classifyPlexIdentityResponse(200, '<MediaContainer machineIdentifier="abc" version="1.43"/>').status, 'online')
  assert.equal(classifyPlexIdentityResponse(401, '').status, 'authentication_required')
  assert.equal(classifyPlexIdentityResponse(403, '').status, 'authentication_required')
  assert.equal(classifyPlexIdentityResponse(302, '').status, 'offline')
  assert.equal(classifyPlexIdentityResponse(500, '').status, 'offline')
  assert.match(classifyPlexIdentityResponse(302, '').message, /redirected/)
})

test('Plex checks are cached for 60 seconds, deduplicated, force-refreshable, and invalidated on address changes', async ({ assert }) => {
  clearPlexAvailabilityCache()
  let now = 10_000
  let calls = 0
  let release!: (result: { status: 'online'; message: string }) => void
  const firstRequest = () => {
    calls++
    return new Promise<{ status: 'online'; message: string }>((resolve) => { release = resolve })
  }

  const first = getCachedPlexAvailability(41, 'http://192.168.1.40:32400/', firstRequest, false, () => now)
  const duplicate = getCachedPlexAvailability(41, 'http://192.168.1.40:32400/', firstRequest, false, () => now)
  const sameServer = getCachedPlexAvailability(42, 'http://192.168.1.40:32400/web', firstRequest, false, () => now)
  assert.equal(calls, 1, 'simultaneous checks for the same server share one request')
  release({ status: 'online', message: 'reachable' })
  assert.deepEqual(await first, await duplicate)
  assert.deepEqual(await sameServer, await first)

  const cached = await getCachedPlexAvailability(41, 'http://192.168.1.40:32400/', async () => {
    calls++
    return { status: 'online', message: 'unexpected cache miss' }
  }, false, () => now)
  assert.equal(cached.message, 'reachable')
  assert.equal(calls, 1)

  await getCachedPlexAvailability(41, 'http://192.168.1.40:32400/', async () => {
    calls++
    return { status: 'online', message: 'manual refresh' }
  }, true, () => now)
  assert.equal(calls, 2, 'manual refresh bypasses a fresh cache entry')

  now += plexAvailabilityCacheTtlMs + 1
  await getCachedPlexAvailability(41, 'http://192.168.1.40:32400/', async () => {
    calls++
    return { status: 'online', message: 'expired refresh' }
  }, false, () => now)
  assert.equal(calls, 3, 'expired results are checked again')

  await getCachedPlexAvailability(41, 'http://192.168.1.41:32400/', async () => {
    calls++
    return { status: 'online', message: 'new address' }
  }, false, () => now)
  assert.equal(calls, 4, 'a changed configured address invalidates the previous result')
  clearPlexAvailabilityCache()
})

test('Plex unavailable and timed-out outcomes remain muted and bounded', async ({ assert }) => {
  clearPlexAvailabilityCache()
  let now = 50_000
  let calls = 0
  const unavailable = { status: 'offline' as const, message: 'Plex did not respond within the 3-second check limit.' }

  const first = await getCachedPlexAvailability(73, 'http://192.168.1.73:32400/', async () => {
    calls++
    return unavailable
  }, false, () => now)
  const cached = await getCachedPlexAvailability(73, 'http://192.168.1.73:32400/', async () => {
    calls++
    return { status: 'online' as const }
  }, false, () => now)
  assert.equal(first.status, 'offline')
  assert.equal(cached.message, unavailable.message)
  assert.equal(calls, 1, 'unavailable server results are cached too')

  const home = await (await import('node:fs/promises')).readFile(new URL('../../inertia/pages/home.tsx', import.meta.url), 'utf8')
  const backend = await (await import('node:fs/promises')).readFile(new URL('../../app/services/plex_availability_service.ts', import.meta.url), 'utf8')
  assert.match(home, /axios\.post\([^\n]+timeout: 3000/)
  assert.match(home, /unavailable: \{ label: 'Unavailable', dot: 'bg-state-error\/70' \}/)
  assert.match(home, /unknown: \{ label: 'Unknown', dot: 'bg-text-muted' \}/)
  assert.match(home, /min-h-11/)
  assert.match(backend, /const checkTimeoutMs = 3000/)
  assert.match(backend, /requestBudgetMs = checkTimeoutMs - \(Date\.now\(\) - checkStartedAt\)/)
  assert.match(backend, /request\.on\('timeout'/)
  assert.match(backend, /headers: \{ Accept: 'application\/xml,text\/xml;q=0\.9', 'Cache-Control': 'no-cache' \}/)
  assert.notInclude(backend, 'X-Plex-Token')
  assert.notInclude(backend, 'Authorization:')

  now += plexAvailabilityCacheTtlMs + 1
  const expired = await getCachedPlexAvailability(73, 'http://192.168.1.73:32400/', async () => {
    calls++
    return { status: 'online' as const }
  }, false, () => now)
  assert.equal(expired.status, 'online', 'an expired unreachable result is retried')
  assert.equal(calls, 2)
  clearPlexAvailabilityCache()
})
