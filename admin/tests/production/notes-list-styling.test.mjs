import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const css = await readFile(new URL('../../inertia/pages/notes.css', import.meta.url), 'utf8')
const component = await readFile(new URL('../../inertia/pages/notes.tsx', import.meta.url), 'utf8')

test('Notes restores scoped native list markers and preserves Lexical task controls', () => {
  assert.match(css, /\.notes-editor \.notes-editor-content ul \{ list-style-type: disc;/)
  assert.match(css, /\.notes-editor \.notes-editor-content ol \{[^}]*list-style-type: decimal;/)
  assert.match(css, /ul:has\(> li\[role='checkbox'\]\) \{[^}]*list-style-type: none;/)
  assert.match(css, /li\[role='checkbox'\] \{[^}]*padding-inline: 1\.625rem 0;/)
  assert.match(css, /li\[role='checkbox'\]::before \{[^}]*border-color: var\(--text-secondary\)/)
  assert.match(component, /listsPlugin\(\)/)
  assert.match(component, /ListsToggle options=\{\['bullet','number','check'\]\}/)
})
