import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'
import { dashboardStatus } from '../../inertia/lib/dashboard_status.js'

test('dashboard service status labels reflect reported states without treating remote setup as health', ({ assert }) => {
  assert.deepEqual(dashboardStatus('running'), { label: 'Operational', tone: 'success' })
  assert.deepEqual(dashboardStatus('starting'), { label: 'Starting', tone: 'warning' })
  assert.deepEqual(dashboardStatus('stopped'), { label: 'Stopped', tone: 'neutral' })
  assert.deepEqual(dashboardStatus('exited'), { label: 'Stopped', tone: 'neutral' })
  assert.deepEqual(dashboardStatus('restarting'), { label: 'Starting', tone: 'warning' })
  assert.deepEqual(dashboardStatus('not-installed'), { label: 'Not installed', tone: 'neutral' })
  assert.deepEqual(dashboardStatus('failed'), { label: 'Error', tone: 'danger' })
  assert.deepEqual(dashboardStatus('unhealthy'), { label: 'Error', tone: 'danger' })
  assert.deepEqual(dashboardStatus('remote'), { label: 'Configured remotely', tone: 'neutral' })
  assert.deepEqual(dashboardStatus(undefined), { label: 'Unknown', tone: 'neutral' })
  assert.deepEqual(dashboardStatus('authentication_required'), { label: 'Authentication required', tone: 'warning' })
})

test('Command Center keeps the persisted mixed-card order and existing service actions', async ({ assert }) => {
  const home = await readFile(new URL('../../inertia/pages/home.tsx', import.meta.url), 'utf8')
  const registry = await readFile(new URL('../../inertia/lib/dashboard_card_registry.ts', import.meta.url), 'utf8')

  assert.match(home, /props\.system\.dashboardOrder\.map\(\(key, index\) => \[key, index\]\)/)
  assert.match(home, /items\.sort\(\(a, b\) => \(order\.get\(a\.key\)/)
  assert.match(home, /STATIC_DASHBOARD_CARDS\.map/)
  assert.match(home, /props\.system\.customCards\.forEach/)
  assert.match(home, /check-availability/)
  assert.match(registry, /system:maps/)
  assert.match(registry, /system:translator/)
  assert.match(registry, /system:documents/)
  assert.match(registry, /system:notes/)
})

test('Plex status checks begin after render and keep manual refresh plus the Open action available', async ({ assert }) => {
  const home = await readFile(new URL('../../inertia/pages/home.tsx', import.meta.url), 'utf8')
  const cache = await readFile(new URL('../../inertia/lib/plex_availability.ts', import.meta.url), 'utf8')
  const card = await readFile(new URL('../../inertia/components/DashboardServiceCard.tsx', import.meta.url), 'utf8')

  assert.match(home, /useEffect\(\(\) => \{[\s\S]*?checkAvailability\(card\)[\s\S]*?\}, \[props\.system\.customCards, checkAvailability\]\)/)
  assert.match(home, /axios\.post\([^\n]+timeout: 3000/)
  assert.match(home, /Check now/)
  assert.match(home, /plexStateStyles/)
  assert.match(card, /Open \{label\}/)
  assert.match(cache, /const CACHE_TTL_MS = 60_000/)
  assert.match(cache, /inFlight\.get\(requestKey\)/)
  assert.match(cache, /prior\.address !== address/)
})

test('shared brand navigation uses approved theme logos and retains accessible navigation controls', async ({ assert }) => {
  const logo = await readFile(new URL('../../inertia/components/BrandLogo.tsx', import.meta.url), 'utf8')
  const sidebar = await readFile(new URL('../../inertia/components/StyledSidebar.tsx', import.meta.url), 'utf8')
  const appLayout = await readFile(new URL('../../inertia/layouts/AppLayout.tsx', import.meta.url), 'utf8')

  assert.match(logo, /operation-offgrid-dark-transparent\.png/)
  assert.match(logo, /operation-offgrid-light-transparent\.png/)
  assert.match(logo, /href="\/home"/)
  assert.match(sidebar, /aria-label="Open navigation"/)
  assert.match(sidebar, /aria-current=\{item\.current \? 'page' : undefined\}/)
  assert.match(appLayout, /Back to Command Center/)
})
