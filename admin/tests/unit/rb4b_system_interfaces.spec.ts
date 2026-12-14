import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('AI conversation updates preserve inference seams and add accessible narrow-screen navigation and cancellation', async ({ assert }) => {
  const chat = await read('../../inertia/components/chat/index.tsx')
  const sidebar = await read('../../inertia/components/chat/ChatSidebar.tsx')
  const composer = await read('../../inertia/components/chat/ChatInterface.tsx')
  const message = await read('../../inertia/components/chat/ChatMessageBubble.tsx')

  assert.include(chat, 'api.streamChatMessage(')
  assert.include(chat, 'streamAbortRef.current?.abort()')
  assert.include(chat, 'aria-label="Open conversation navigation"')
  assert.include(sidebar, 'isMobileOpen ?')
  assert.include(sidebar, "router.visit('/settings/models')")
  assert.include(composer, "aria-label={isLoading && isCancelable ? 'Stop response' : 'Send message'}")
  assert.include(message, 'bg-code-surface')
  assert.include(message, 'bg-state-warning-light')
})

test('map application controls use OFFGRID surfaces while map rendering and local archive routes remain unchanged', async ({ assert }) => {
  const mapsPage = await read('../../inertia/pages/maps.tsx')
  const map = await read('../../inertia/components/maps/MapComponent.tsx')
  const styles = await read('../../inertia/components/maps/maps.css')

  assert.include(mapsPage, 'offgrid-map-page')
  assert.include(map, 'className="offgrid-map"')
  assert.include(map, 'mapStyle={`/api/maps/styles?')
  assert.include(map, "new Protocol()")
  assert.include(map, 'aria-pressed={scaleUnit === \'metric\'}')
  assert.include(styles, 'var(--map-control-surface)')
  assert.include(styles, '.offgrid-map .maplibregl-ctrl-group')
})

test('Settings and documentation shells share responsive sizing and semantic technical-content styling', async ({ assert }) => {
  const settings = await read('../../inertia/layouts/SettingsLayout.tsx')
  const docs = await read('../../inertia/layouts/DocsLayout.tsx')
  const renderer = await read('../../inertia/components/MarkdocRenderer.tsx')
  const headings = await read('../../inertia/components/markdoc/Heading.tsx')
  const css = await read('../../inertia/css/app.css')

  assert.include(settings, 'settings-content min-w-0 flex-1')
  assert.include(docs, 'docs-content min-w-0 flex-1')
  assert.include(renderer, 'bg-code-surface')
  assert.include(renderer, 'bg-state-warning-light')
  assert.include(headings, 'text-brand-primary')
  assert.include(css, '.settings-content > main')
  assert.include(css, 'padding-inline: clamp(1rem, 3.5vw, 3rem)')
  assert.include(css, 'prefers-reduced-motion: reduce')
})
