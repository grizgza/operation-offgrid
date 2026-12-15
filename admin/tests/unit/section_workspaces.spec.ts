import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('Maps and Data Tools use the shared section and state-preserving workspace', async ({ assert }) => {
  const maps = await read('../../inertia/pages/maps.tsx')
  const tools = await read('../../inertia/pages/data-tools.tsx')
  const workspace = await read('../../inertia/components/ServiceWorkspace.tsx')
  const map = await read('../../inertia/components/maps/MapComponent.tsx')
  for (const page of [maps, tools]) {
    assert.include(page, '<AppLayout>')
    assert.include(page, '<ServicePageHeader')
    assert.include(page, '<ServiceWorkspace')
    assert.include(page, '<ServiceEmptyState')
  }
  assert.include(workspace, 'requestFullscreen()')
  assert.include(workspace, 'service-workspace-simulated')
  assert.include(workspace, '{children}')
  assert.include(tools, 'src={workspaceUrl}')
  assert.include(await read('../../inertia/layouts/AppLayout.tsx'), "'/maps', '/cyberchef'")
  assert.include(map, 'new ResizeObserver')
  assert.include(map, "height: '100%'")
})
