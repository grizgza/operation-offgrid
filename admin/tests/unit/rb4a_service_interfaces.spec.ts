import { test } from '@japa/runner'
import { readFile } from 'node:fs/promises'

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8')

test('shared OFFGRID service primitives use semantic tokens and responsive accessible patterns', async ({ assert }) => {
  const header = await read('../../inertia/components/ServicePageHeader.tsx')
  const toolbar = await read('../../inertia/components/ServiceToolbar.tsx')
  const empty = await read('../../inertia/components/ServiceEmptyState.tsx')
  const badge = await read('../../inertia/components/ServiceStatusBadge.tsx')

  assert.include(header, 'font-display')
  assert.include(header, 'bg-interactive-selected')
  assert.include(toolbar, "layout?: 'filters' | 'flow'")
  assert.include(toolbar, "element?: 'section' | 'nav'")
  assert.include(empty, 'border-dashed')
  assert.include(badge, 'bg-state-success-light')
  assert.include(badge, 'bg-state-error-light')
})

test('Books, Notes, and Translation retain their functional integration seams while using shared service chrome', async ({ assert }) => {
  const documents = await read('../../inertia/pages/documents.tsx')
  const notes = await read('../../inertia/pages/notes.tsx')
  const translation = await read('../../inertia/pages/offline-translator.tsx')

  for (const page of [documents, notes, translation]) assert.include(page, 'ServicePageHeader')
  assert.include(documents, '/api/documents/${item.id}/file')
  assert.include(documents, 'pdfjs.GlobalWorkerOptions.workerSrc')
  assert.include(documents, "new URL('/documents/foliate/view.js'")
  assert.include(documents, '/api/documents/${reading.id}/reading-state')
  assert.include(notes, "from '@mdxeditor/editor'")
  assert.include(notes, '/api/notes')
  assert.include(notes, 'Editing conflict')
  assert.include(translation, 'LatencyOptimisedTranslator')
  assert.include(translation, '/api/translation/packs/')
  assert.include(translation, 'processed locally via English')
})

test('Retro Gaming theme refresh is scoped and keeps standalone library/player and controller rules', async ({ assert }) => {
  const library = await read('../../resources/native/emulatorjs/library.css')
  const player = await read('../../resources/native/emulatorjs/player.css')
  const controller = await read('../../app/controllers/native_emulatorjs_controller.ts')

  assert.include(library, '--page: #f0ede4')
  assert.include(library, '--page: #1c2019')
  assert.include(library, '.game-cover img')
  assert.include(library, '@media (prefers-reduced-motion: reduce)')
  assert.include(player, '#emulator-shell:fullscreen')
  assert.include(player, 'body.player-fullscreen-simulated')
  assert.include(player, '.ejs_virtualGamepad_right')
  assert.include(player, 'nomad-ios-webkit .ejs_start_button')
  assert.include(controller, 'href="/retro-gaming"')
  assert.include(controller, 'Tap to Play')
  assert.include(controller, 'player.js')
})
