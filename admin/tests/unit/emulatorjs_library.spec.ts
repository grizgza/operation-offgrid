import { test } from '@japa/runner'
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
import { NativeEmulatorJS } from '#services/native_emulatorjs'
import { StorageLocationsService } from '#services/storage_locations'

function fakeStorage(roots: Array<{ id: string; label: string; path: string; state?: string }>) {
  const dirs = roots.map((root) => ({ category: 'roms', locationId: root.id, label: root.label, path: root.path, state: root.state ?? 'available', readOnly: false, availableBytes: 1_000_000 }))
  const locations = roots.map((root) => ({ id: root.id, label: root.label, path: root.path, kind: root.id.startsWith('removable') ? 'removable' : 'internal', state: root.state ?? 'available' }))
  return {
    directories: async () => dirs.filter((item) => item.state === 'available'),
    snapshot: async () => ({ directories: dirs, locations, assignments: { roms: roots.map((root) => root.id) } }),
    setState: (id: string, state: string) => { const dir = dirs.find((item) => item.locationId === id)!; dir.state = state; locations.find((item) => item.id === id)!.state = state },
  }
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'nomad-rom-library-'))
  const internal = join(root, 'internal', 'ROMs')
  const sd = join(root, 'sd', 'NOMAD-Shared', 'ROMs')
  await mkdir(internal, { recursive: true }); await mkdir(sd, { recursive: true })
  const storage = fakeStorage([{ id: 'internal-shared', label: 'Internal', path: internal }, { id: 'removable-AAAA-BBBB', label: 'SD Card', path: sd }])
  const app = new NativeEmulatorJS(join(root, 'runtime'), undefined, undefined, undefined, storage as never, join(root, 'data', 'nomad.db'))
  return { root, internal, sd, storage, app }
}

test('library unifies assigned storage, distinguishes duplicate paths and matches local artwork', async ({ assert }) => {
  const f = await fixture()
  try {
    await mkdir(join(f.internal, 'NES', 'Nested'), { recursive: true })
    await mkdir(join(f.sd, 'NES', 'Nested'), { recursive: true })
    await writeFile(join(f.internal, 'NES', 'Nested', 'Star Fox (USA).nes'), 'rom-a')
    await writeFile(join(f.sd, 'NES', 'Nested', 'Star Fox (USA).nes'), 'rom-b')
    await writeFile(join(f.internal, 'NES', 'Nested', 'Star Fox (USA).webp'), 'webp')
    const result = await f.app.library({ limit: 20 })
    assert.equal(result.total, 2)
    assert.notEqual(result.games[0].id, result.games[1].id)
    assert.deepEqual(new Set(result.games.map((game) => game.title)), new Set(['Star Fox']))
    const covered = result.games.find((game) => game.locationId === 'internal-shared')!
    assert.equal(covered.console, 'nes')
    assert.equal(covered.artworkPath, 'NES/Nested/Star Fox (USA).webp')
    assert.isNotNull(await f.app.artworkFile(covered.id))
    assert.equal((await f.app.romFile(covered.path, covered.locationId))?.size, 5)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('console hints, search, categories, location filter and title sorting work', async ({ assert }) => {
  const f = await fixture()
  try {
    await mkdir(join(f.internal, 'Super Nintendo', 'Nested'), { recursive: true })
    await mkdir(join(f.sd, 'Mega Drive'), { recursive: true })
    await mkdir(join(f.sd, 'Game Boy Advance'), { recursive: true })
    await writeFile(join(f.internal, 'Super Nintendo', 'Nested', 'Zelda.sfc'), 's')
    await writeFile(join(f.sd, 'Mega Drive', 'Alex.bin'), 'g')
    await writeFile(join(f.sd, 'Game Boy Advance', 'Metroid.gba'), 'b')
    const all = await f.app.library({ limit: 20 })
    assert.deepEqual(new Set(all.games.map((game) => game.console)), new Set(['snes', 'segaMD', 'gba']))
    assert.deepEqual(new Map(all.categories.map((item) => [item.console, item.count])), new Map([['gba', 1], ['segaMD', 1], ['snes', 1]]))
    assert.deepEqual(all.games.map((game) => game.title), ['Alex', 'Metroid', 'Zelda'])
    assert.equal((await f.app.library({ search: 'etroid' })).games[0].title, 'Metroid')
    assert.equal((await f.app.library({ console: 'snes' })).total, 1)
    assert.equal((await f.app.library({ locationId: 'removable-AAAA-BBBB' })).total, 2)
    await writeFile(join(f.internal, 'Super Nintendo', 'Nested', 'New Title.sfc'), 'new')
    assert.equal((await f.app.library({}, true)).total, 4)
    await rm(join(f.internal, 'Super Nintendo', 'Nested', 'New Title.sfc'))
    assert.equal((await f.app.library({}, true)).total, 3)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('local artwork can be matched from a console-specific artwork folder', async ({ assert }) => {
  const f = await fixture()
  try {
    await mkdir(join(f.sd, 'SNES'), { recursive: true })
    await mkdir(join(f.sd, 'artwork', 'SNES'), { recursive: true })
    await writeFile(join(f.sd, 'SNES', 'Chrono Game.sfc'), 'rom')
    await writeFile(join(f.sd, 'artwork', 'SNES', 'Chrono Game.png'), 'cover')
    const result = await f.app.library()
    assert.equal(result.games[0].artworkPath, 'artwork/SNES/Chrono Game.png')
    assert.equal((await f.app.artworkFile(result.games[0].id))?.type, '.png')
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('large inventories paginate beyond the former 500 ROM limit', async ({ assert }) => {
  const f = await fixture()
  try {
    const dir = join(f.internal, 'NES')
    await mkdir(dir)
    for (let index = 0; index < 1100; index++) await writeFile(join(dir, `Game ${String(index).padStart(4, '0')}.nes`), 'x')
    const first = await f.app.library({ limit: 100 })
    const last = await f.app.library({ offset: 1000, limit: 100, sort: 'title' })
    assert.equal(first.total, 1100)
    assert.equal(first.games.length, 100)
    assert.equal(last.games.length, 100)
    assert.equal(last.games[0].title, 'Game 1000')
    assert.equal((await f.app.library({ view: 'favorites' })).total, 0)
  } finally { await rm(f.root, { recursive: true, force: true }) }
}).timeout(30_000)

test('favorites and recent history persist and disconnected storage records recover on remount', async ({ assert }) => {
  const f = await fixture()
  try {
    await mkdir(join(f.sd, 'GBA'), { recursive: true })
    await writeFile(join(f.sd, 'GBA', 'Advance.gba'), 'rom')
    await mkdir(join(f.internal, 'NES'), { recursive: true })
    await writeFile(join(f.internal, 'NES', 'Second.nes'), 'rom2')
    const found = await f.app.library()
    const id = found.games.find((game) => game.title === 'Advance')!.id
    const secondId = found.games.find((game) => game.title === 'Second')!.id
    assert.isTrue(await f.app.setFavorite(id, true))
    assert.equal((await f.app.markPlayed(id))?.path, 'GBA/Advance.gba')
    await delay(2)
    assert.equal((await f.app.markPlayed(secondId))?.path, 'NES/Second.nes')
    f.app.setPreferences({ view: 'list', sort: 'recent', locationId: 'removable-AAAA-BBBB' })
    const restarted = new NativeEmulatorJS(join(f.root, 'runtime2'), undefined, undefined, undefined, f.storage as never, join(f.root, 'data', 'nomad.db'))
    assert.equal((await restarted.library({ view: 'favorites' })).games[0].id, id)
    assert.equal((await restarted.library({ view: 'recent', sort: 'recent' })).games[0].id, secondId)
    assert.equal((await restarted.library()).preferences.sort, 'recent')
    f.storage.setState('removable-AAAA-BBBB', 'disconnected')
    assert.equal((await restarted.library({}, true)).total, 1)
    assert.equal((await restarted.library({ locationId: 'removable-AAAA-BBBB' })).total, 0)
    assert.equal((await restarted.library({ view: 'favorites' })).total, 0)
    f.storage.setState('removable-AAAA-BBBB', 'available')
    const returned = await restarted.library({}, true)
    const restored = returned.games.find((game) => game.id === id)!
    assert.isTrue(restored.favorite)
    assert.isNotNull(restored.lastPlayedAt)
    assert.equal((await restarted.library({ view: 'recent', sort: 'recent' })).games[0].id, secondId)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('reports configured ROM roots that are unavailable instead of showing an unexplained empty library', async ({ assert }) => {
  const f = await fixture()
  try {
    f.storage.setState('removable-AAAA-BBBB', 'unavailable')
    const result = await f.app.library()
    assert.equal(result.total, 0)
    assert.equal(result.scan.inaccessibleCount, 1)
    assert.include(result.scan.inaccessible[0].path, 'NOMAD-Shared/ROMs')
    assert.include(result.scan.inaccessible[0].reason, 'Android storage access')
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('library skips symlink escapes and serves games directly from their selected volume', async ({ assert }) => {
  const f = await fixture()
  const outside = join(f.root, 'outside')
  try {
    await mkdir(join(f.internal, 'NES'), { recursive: true }); await mkdir(outside)
    await writeFile(join(f.internal, 'NES', 'Safe.nes'), 'safe')
    await writeFile(join(outside, 'Secret.nes'), 'secret')
    await symlink(outside, join(f.internal, 'NES', 'escape'))
    const library = await f.app.library()
    assert.equal(library.total, 1)
    assert.equal(library.games[0].path, 'NES/Safe.nes')
    const launch = await f.app.markPlayed(library.games[0].id)
    assert.deepEqual(launch, { path: 'NES/Safe.nes', core: 'nes', locationId: 'internal-shared' })
    assert.isNull(await f.app.romFile('NES/escape/Secret.nes', 'internal-shared'))
    assert.equal((await f.app.romFile(launch!.path, launch!.locationId))?.file, await import('node:fs/promises').then(({ realpath }) => realpath(join(f.internal, 'NES', 'Safe.nes'))))
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('discovers uppercase ROMS with nested SNES and Sega Genesis files from the SD root without copying ROMs', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-existing-sd-roms-'))
  const home = join(root, 'home')
  const storageRoot = join(home, 'storage')
  const alias = join(storageRoot, 'external-1')
  const volumeRoot = join(root, 'mounts', 'A1B2-C3D4')
  const cardFiles = join(volumeRoot, 'Android', 'data', 'com.termux', 'files')
  const existingRoms = join(volumeRoot, 'ROMS')
  const snes = join(existingRoms, 'SNES', 'Nested')
  const genesis = join(existingRoms, 'Sega Genesis', 'Nested')
  const internal = join(root, 'nomad-shared')
  const config = join(root, 'config', 'storage-locations.json')
  const database = join(root, 'data', 'nomad.db')
  await Promise.all([mkdir(cardFiles, { recursive: true }), mkdir(storageRoot, { recursive: true }), mkdir(snes, { recursive: true }), mkdir(genesis, { recursive: true }), mkdir(join(internal, 'ROMs'), { recursive: true })])
  await symlink(cardFiles, alias)
  for (let index = 0; index < 200; index++) {
    const id = String(index).padStart(3, '0')
    await writeFile(join(snes, `SNES Game ${id}.SMC`), 'snes')
    await writeFile(join(genesis, `Genesis Game ${id}.BIN`), 'genesis')
  }
  await writeFile(join(snes, 'unsupported.frz'), 'not a supported core format')
  await writeFile(join(genesis, 'archive.zip'), 'not expanded')
  const locations = new StorageLocationsService(internal, config, home, storageRoot)
  const app = new NativeEmulatorJS(join(root, 'runtime'), undefined, undefined, undefined, locations as never, database)
  try {
    const page = await app.library({ limit: 48 })
    assert.equal(page.total, 400)
    assert.equal(page.games.length, 48)
    assert.deepEqual(new Map(page.categories.map((item) => [item.console, item.count])), new Map([['segaMD', 200], ['snes', 200]]))
    assert.equal(page.scan.discovered, 400)
    assert.equal(page.scan.skipped, 2)
    assert.equal(page.scan.inaccessibleCount, 0)
    const snesGame = (await app.library({ console: 'snes', limit: 1 })).games[0]
    const genesisGame = (await app.library({ console: 'segaMD', search: 'Genesis Game 042', limit: 5 })).games[0]
    assert.equal(snesGame.extension, 'SMC')
    assert.equal(snesGame.locationLabel.includes('/ROMS'), true)
    assert.equal(genesisGame?.extension, 'BIN')
    assert.equal(genesisGame?.path, 'Sega Genesis/Nested/Genesis Game 042.BIN')
    assert.equal((await app.library({ offset: 384, limit: 48 })).games.length, 16)
    const streamed = await app.romFile(genesisGame!.path, genesisGame!.locationId)
    assert.equal(streamed?.size, 7)
    assert.equal(streamed?.file, await realpath(join(genesis, 'Genesis Game 042.BIN')))
    assert.deepEqual((await locations.snapshot()).assignments.roms, ['internal-shared'])
    assert.equal((await readdir(join(internal, 'ROMs'))).length, 0)
  } finally { await rm(root, { recursive: true, force: true }) }
}).timeout(30_000)

test('library player assets stay local and layouts adapt to phone viewports', async ({ assert }) => {
  const library = await readFile(new URL('../../resources/native/emulatorjs/library.js', import.meta.url), 'utf8')
  const player = await readFile(new URL('../../resources/native/emulatorjs/player.js', import.meta.url), 'utf8')
  const styles = await readFile(new URL('../../resources/native/emulatorjs/library.css', import.meta.url), 'utf8')
  assert.match(player, /EJS_startButtonName = 'Start Game'/)
  assert.match(player, /\/api\/emulatorjs\/rom/)
  assert.match(styles, /@media\(max-width:620px\)/)
  assert.match(styles, /\.game-cover img/)
  assert.match(styles, /#load-more\[hidden\]\{display:none\}/)
  assert.equal(library.includes('https://'), false)
  assert.equal(styles.includes('@media'), true)
})
