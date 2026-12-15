import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { safeNotesLink } from '../../inertia/lib/notes-links.ts'

test('Notes accepts supported addresses and blocks executable or malformed links', () => {
  for (const url of ['https://example.org/a', 'http://example.org', 'mailto:reader@example.org', 'nomad-note://123', 'https://nomad-note.invalid/123']) {
    assert.equal(safeNotesLink(url), true, url)
  }
  for (const url of ['javascript:alert(1)', 'data:text/html,hello', 'file:///tmp/a', 'https://', 'https://example.org/\nalert', 'not a URL', 'mailto:']) {
    assert.equal(safeNotesLink(url), false, url)
  }
})

test('heading styles and link dialog remain scoped to Notes', async () => {
  const css = await readFile(new URL('../../inertia/pages/notes.css', import.meta.url), 'utf8')
  const page = await readFile(new URL('../../inertia/pages/notes.tsx', import.meta.url), 'utf8')
  for (let level = 1; level <= 6; level++) {
    assert.match(css, new RegExp('\\.notes-editor \\.notes-editor-content h' + level + ' \\{ font-size:'))
  }
  assert.match(page, /linkDialogPlugin\(\{ LinkDialog: NotesLinkDialog \}\)/)
  const dialog = await readFile(new URL('../../inertia/components/NotesLinkDialog.tsx', import.meta.url), 'utf8')
  assert.match(dialog, /safeNotesLink\(value\)/)
  assert.match(dialog, /showModal\(\)/)
  assert.match(dialog, /update\(\{/ )
})
