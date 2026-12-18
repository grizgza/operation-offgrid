import { test } from '@japa/runner'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

async function collectTsx(directory: string): Promise<string[]> {
  const files: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await collectTsx(path))
    else if (entry.isFile() && entry.name.endsWith('.tsx')) files.push(path)
  }
  return files
}

test('shared navigation and settings/documentation layouts stay accessible and reserve the sidebar', async ({ assert }) => {
  const root = new URL('../../inertia/', import.meta.url)
  const appLayout = await readFile(new URL('layouts/AppLayout.tsx', root), 'utf8')
  const settingsLayout = await readFile(new URL('layouts/SettingsLayout.tsx', root), 'utf8')
  const docsLayout = await readFile(new URL('layouts/DocsLayout.tsx', root), 'utf8')
  const sidebar = await readFile(new URL('components/StyledSidebar.tsx', root), 'utf8')
  const docsPage = await readFile(new URL('pages/docs/show.tsx', root), 'utf8')
  const modelsPage = await readFile(new URL('pages/settings/models.tsx', root), 'utf8')
  const mapsPage = await readFile(new URL('pages/settings/maps.tsx', root), 'utf8')
  const retroSettingsPage = await readFile(new URL('pages/settings/emulatorjs.tsx', root), 'utf8')

  assert.match(appLayout, /aria-label="Back to Command Center"/)
  assert.match(appLayout, /<span className="hidden sm:inline">Back to Command Center<\/span>/)
  assert.match(settingsLayout, /min-w-0 flex-1 pt-14 xl:ml-72 xl:pt-0/)
  assert.match(docsLayout, /min-w-0 flex-1 pt-14 xl:ml-72 xl:pt-0/)
  assert.match(sidebar, /hidden xl:fixed xl:inset-y-0 xl:z-50 xl:flex xl:w-72 xl:flex-col/)
  assert.match(sidebar, /Dialog open=\{sidebarOpen\} onClose=\{setSidebarOpen\}/)
  assert.match(sidebar, /onClick=\{\(\) => setSidebarOpen\(false\)\}/)
  assert.notMatch(docsPage, /xl:pl-80/)
  assert.match(modelsPage, /<div className="min-w-0 overflow-x-auto">[\s\S]*?<table className="min-w-full divide-y divide-border-subtle">/)
  assert.match(modelsPage, /<code className="break-all">\{model\.revision\}<\/code>/)
  assert.equal([...mapsPage.matchAll(/className="block max-w-full"/g)].length, 2)
  assert.match(retroSettingsPage, /<p className="break-all">\{info\.fileSharingInstalled/)

  const settingsPages = await collectTsx(new URL('pages/settings/', root).pathname)
  const settingsLayouts = await Promise.all(settingsPages.map(async (path) => ({
    path,
    source: await readFile(path, 'utf8'),
  })))
  const pagesUsingSharedLayout = settingsLayouts.filter(({ source }) => source.includes('<SettingsLayout'))
  assert.isAtLeast(pagesUsingSharedLayout.length, 12)
  for (const { path, source } of pagesUsingSharedLayout) {
    assert.notMatch(source, /xl:pl-72/, `${path} should rely on the shared sidebar offset`)
  }
})
