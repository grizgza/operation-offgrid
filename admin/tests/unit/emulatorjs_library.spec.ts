import { test } from '@japa/runner'
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
import { analyzeLibretroArtwork, detectLibretroRomRegions, matchLibretroArtwork, NativeEmulatorJS } from '#services/native_emulatorjs'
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

// Existing behavior tests wait for discovery; production listing remains non-blocking.
async function indexedLibrary(app: NativeEmulatorJS, query: Parameters<NativeEmulatorJS['library']>[0] = {}, force = false) {
  if (force) return app.library(query, true)
  await app.library(query)
  await app.waitForLibraryScan()
  return app.library(query)
}

async function fixture(artworkProvider?: { index: (console: string, signal: AbortSignal) => Promise<{ commit: string; files: string[] }>; download: (console: string, commit: string, name: string, destination: string, signal: AbortSignal) => Promise<void> }) {
  const root = await mkdtemp(join(tmpdir(), 'nomad-rom-library-'))
  const internal = join(root, 'internal', 'ROMs')
  const sd = join(root, 'sd', 'NOMAD-Shared', 'ROMs')
  await mkdir(internal, { recursive: true }); await mkdir(sd, { recursive: true })
  const storage = fakeStorage([{ id: 'internal-shared', label: 'Internal', path: internal }, { id: 'removable-AAAA-BBBB', label: 'SD Card', path: sd }])
  const app = new NativeEmulatorJS(join(root, 'runtime'), undefined, undefined, undefined, storage as never, join(root, 'data', 'nomad.db'), artworkProvider as never)
  return { root, internal, sd, storage, app }
}

test('Libretro artwork matching handles No-Intro region, revision, articles and punctuation without ambiguous guesses', async ({ assert }) => {
  assert.deepEqual(analyzeLibretroArtwork('Sonic The Hedgehog (USA).bin', ['Sonic The Hedgehog (USA).png']), { file: 'Sonic The Hedgehog (USA).png', strategy: 'exact', confidence: 1, reason: null, candidates: [] })
  assert.equal(matchLibretroArtwork('Sonic The Hedgehog (U).bin', ['Sonic The Hedgehog (Europe).png', 'Sonic The Hedgehog (USA).png']), 'Sonic The Hedgehog (USA).png')
  assert.equal(analyzeLibretroArtwork('SONIC THE HEDGEHOG (USA).BIN', ['Sonic The Hedgehog (USA).png']).strategy, 'case-insensitive')
  assert.equal(matchLibretroArtwork('The Legend of Zelda.sfc', ['Legend of Zelda, The (USA).png']), 'Legend of Zelda, The (USA).png')
  assert.equal(matchLibretroArtwork('Turtles-in-Time (USA) (Rev 1).smc', ['Turtles in Time (Europe).png', 'Turtles in Time (USA) (Rev 1).png']), 'Turtles in Time (USA) (Rev 1).png')
  assert.equal(analyzeLibretroArtwork('The Addams Family.smc', ['Addams Family, The (USA).png']).strategy, 'article')
  assert.equal(analyzeLibretroArtwork("Rock'n Roll Racing.smc", ['Rock n Roll Racing (USA).png']).strategy, 'punctuation')
  assert.equal(analyzeLibretroArtwork('Beyond Oasis.bin', ['Story of Thor, The (USA).png']).strategy, 'regional-alias')
  assert.equal(analyzeLibretroArtwork("Disney's The Lion King.smc", ['Lion King, The (USA).png'], ['usa']).file, 'Lion King, The (USA).png')
  assert.equal(analyzeLibretroArtwork('Yuu Yuu Hakusho - Makyou Touitsusen.bin', ['Yu Yu Hakusho - Makyou Toitsusen (Japan).png'], ['japan']).file, 'Yu Yu Hakusho - Makyou Toitsusen (Japan).png')
  assert.equal(analyzeLibretroArtwork('The Adventures of Batman & Robin.bin', ['Adventures of Batman _ Robin, The (USA).png'], ['usa']).file, 'Adventures of Batman _ Robin, The (USA).png')
  assert.equal(analyzeLibretroArtwork('Pete Sampras Tennis.bin', ['Pete Sampras Tennis (USA, Europe) (Rev 2) (MDSTEE13).png']).strategy, 'normalized-title')
  assert.equal(analyzeLibretroArtwork('Lost Vikings II, The.smc', ['Lost Vikings, The (USA).png', 'Lost Vikings 2 (USA).png'], ['usa']).file, 'Lost Vikings 2 (USA).png', 'the sequel alias never selects the first game')
  assert.equal(analyzeLibretroArtwork('Castlevania Bloodline.bin', ['Castlevania - Bloodlines (USA).png']).strategy, 'fuzzy')
  assert.equal(analyzeLibretroArtwork('Alien-3.smc', ['Alien 3 (USA, Europe).png']).strategy, 'punctuation', 'compound regional tags are removed from the title key')
  assert.equal(analyzeLibretroArtwork('Chrono Trigger.sfc', ['Chrono Trigger (Europe).png', 'Chrono Trigger (USA).png'], ['usa']).file, 'Chrono Trigger (USA).png')
  assert.equal(analyzeLibretroArtwork('QuackShot Starring Donald Duck.bin', ['QuackShot Starring Donald Duck (World).png', 'Quack Shot Starring Donald Duck (USA).png'], ['usa']).file, 'Quack Shot Starring Donald Duck (USA).png')
  const ambiguity = analyzeLibretroArtwork('Sonic.bin', ['Sonic (USA).png', 'Sonic (Europe).png'])
  assert.equal(ambiguity.reason, 'ambiguous', 'a missing ROM region must not silently choose between regional box covers')
  assert.equal(ambiguity.candidates.length, 2)
  assert.equal(analyzeLibretroArtwork('Sonic (Europe).bin', ['Sonic (USA).png']).reason, 'region-mismatch')
  assert.isNull(matchLibretroArtwork('Sonic 2.bin', ['Sonic (USA).png']))
})

test('console header region detection reads a few bytes and resolves otherwise ambiguous regional covers', async ({ assert }) => {
  const root = await mkdtemp(join(tmpdir(), 'nomad-rom-header-'))
  try {
    const genesis = Buffer.alloc(0x400)
    genesis.write('U', 0x1f0, 'ascii')
    const genesisPath = join(root, 'Sonic.bin')
    await writeFile(genesisPath, genesis)
    assert.deepEqual(await detectLibretroRomRegions(genesisPath, 'segaMD'), ['usa'])

    const snes = Buffer.alloc(0x10000)
    const header = 0x7fc0
    snes[header + 0x15] = 0x20
    snes[header + 0x19] = 0x01
    snes.writeUInt16LE(0xcdab, header + 0x1c)
    snes.writeUInt16LE(0x3254, header + 0x1e)
    const snesPath = join(root, 'Chrono Trigger.sfc')
    await writeFile(snesPath, snes)
    assert.deepEqual(await detectLibretroRomRegions(snesPath, 'snes'), ['usa'])

    const provider = {
      index: async () => ({ commit: 'e'.repeat(40), files: ['Sonic (Europe).png', 'Sonic (USA).png'] }),
      download: async (_console: string, _commit: string, _name: string, destination: string) => { await writeFile(destination, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/d5sAAAAASUVORK5CYII=', 'base64'), { flag: 'wx' }) },
    }
    const f = await fixture(provider)
    try {
      await mkdir(join(f.sd, 'Genesis'), { recursive: true })
      await writeFile(join(f.sd, 'Genesis', 'Sonic.bin'), genesis)
      const game = (await indexedLibrary(f.app, )).games[0]
      await f.app.startArtworkDownload({ scope: 'game', gameId: game.id })
      for (let retry = 0; retry < 40 && f.app.artworkDownloadStatus()?.state === 'running'; retry++) await delay(5)
      assert.equal(f.app.artworkDownloadStatus()?.matched, 1)
      assert.equal(f.app.artworkDownloadStatus()?.matchesByStrategy?.['title-region'], 1)
      assert.equal((await f.app.artworkCandidates(game.id)).automatic.file, 'Sonic (USA).png')
    } finally { await rm(f.root, { recursive: true, force: true }) }
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('missing artwork downloads to the ROM volume, records attribution and skips existing art by default', async ({ assert }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/d5sAAAAASUVORK5CYII=', 'base64')
  let downloads = 0
  const provider = {
    index: async () => ({ commit: 'a'.repeat(40), files: ['Chrono Trigger (USA).png'] }),
    download: async (_console: string, _commit: string, _name: string, destination: string) => { downloads++; await writeFile(destination, png, { flag: 'wx' }) },
  }
  const f = await fixture(provider)
  try {
    await mkdir(join(f.sd, 'SNES'), { recursive: true })
    await writeFile(join(f.sd, 'SNES', 'Chrono.Trigger (U).SMC'), 'rom')
    const game = (await indexedLibrary(f.app, )).games[0]
    const started = await f.app.startArtworkDownload({ scope: 'game', gameId: game.id })
    assert.equal(started.total, 1)
    for (let retry = 0; retry < 40 && f.app.artworkDownloadStatus()?.state === 'running'; retry++) await delay(5)
    const completed = f.app.artworkDownloadStatus()!
    assert.equal(completed.state, 'complete')
    assert.equal(completed.matched, 1)
    assert.equal(downloads, 1)
    const artwork = await f.app.artworkFile(game.id)
    assert.equal(artwork?.file, await realpath(join(f.sd, 'SNES', 'Chrono.Trigger (U).png')))
    assert.equal((await readFile(artwork!.file)).equals(png), true)
    assert.equal((await f.app.romFile(game.path, game.locationId))?.file, await realpath(join(f.sd, 'SNES', 'Chrono.Trigger (U).SMC')))
    const listed = (await indexedLibrary(f.app, { console: 'snes' })).games[0]
    assert.match(listed.artworkSourceUrl ?? '', /^https:\/\/github\.com\/libretro-thumbnails\/Nintendo_-_Super_Nintendo_Entertainment_System\/blob\//)
    const skipped = await f.app.startArtworkDownload({ scope: 'console', console: 'snes' })
    assert.equal(skipped.total, 1)
    for (let retry = 0; retry < 40 && f.app.artworkDownloadStatus()?.state === 'running'; retry++) await delay(5)
    assert.equal(f.app.artworkDownloadStatus()?.skipped, 1)
    assert.equal(downloads, 1)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('failed artwork downloads can be retried and image writes never fall back to internal storage', async ({ assert }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/d5sAAAAASUVORK5CYII=', 'base64')
  let fail = true
  const provider = {
    index: async () => ({ commit: 'b'.repeat(40), files: ['Chrono Trigger (USA).png'] }),
    download: async (_console: string, _commit: string, _name: string, destination: string) => { if (fail) throw new Error('temporary network failure'); await writeFile(destination, png, { flag: 'wx' }) },
  }
  const f = await fixture(provider)
  try {
    await mkdir(join(f.sd, 'SNES'), { recursive: true })
    await writeFile(join(f.sd, 'SNES', 'Chrono Trigger (USA).smc'), 'rom')
    const game = (await indexedLibrary(f.app, )).games[0]
    await f.app.startArtworkDownload({ scope: 'game', gameId: game.id })
    for (let retry = 0; retry < 40 && f.app.artworkDownloadStatus()?.state === 'running'; retry++) await delay(5)
    assert.equal(f.app.artworkDownloadStatus()?.failed, 1)
    fail = false
    await f.app.startArtworkDownload({ scope: 'retry' })
    for (let retry = 0; retry < 40 && f.app.artworkDownloadStatus()?.state === 'running'; retry++) await delay(5)
    assert.equal(f.app.artworkDownloadStatus()?.matched, 1)
    assert.equal((await readdir(f.internal)).length, 0)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('artwork download cancellation stops the current stream and removes its temporary file', async ({ assert }) => {
  let entered!: () => void
  const downloadStarted = new Promise<void>((resolve) => { entered = resolve })
  const provider = {
    index: async () => ({ commit: 'c'.repeat(40), files: ['Chrono Trigger (USA).png'] }),
    download: async (_console: string, _commit: string, _name: string, _destination: string, signal: AbortSignal) => {
      entered()
      await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
    },
  }
  const f = await fixture(provider)
  try {
    await mkdir(join(f.sd, 'SNES'), { recursive: true })
    await writeFile(join(f.sd, 'SNES', 'Chrono Trigger (USA).smc'), 'rom')
    const game = (await indexedLibrary(f.app, )).games[0]
    await f.app.startArtworkDownload({ scope: 'game', gameId: game.id })
    await downloadStarted
    assert.isTrue(f.app.cancelArtworkDownload())
    for (let retry = 0; retry < 40 && ['running', 'cancelling'].includes(f.app.artworkDownloadStatus()!.state); retry++) await delay(5)
    assert.equal(f.app.artworkDownloadStatus()?.state, 'cancelled')
    assert.equal((await readdir(join(f.sd, 'SNES'))).some((name) => name.includes('.nomad-artwork-')), false)
    assert.isNull(await f.app.artworkFile(game.id))
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('ambiguous covers are left unmatched and can be manually selected from the same-console catalog', async ({ assert }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/d5sAAAAASUVORK5CYII=', 'base64')
  const provider = {
    index: async () => ({ commit: 'd'.repeat(40), files: ['Sonic (USA).png', 'Sonic (Europe).png', 'Sonic 2 (USA).png'] }),
    download: async (_console: string, _commit: string, _name: string, destination: string) => { await writeFile(destination, png, { flag: 'wx' }) },
  }
  const f = await fixture(provider)
  try {
    await mkdir(join(f.sd, 'Genesis'), { recursive: true })
    await writeFile(join(f.sd, 'Genesis', 'Sonic.bin'), 'rom')
    await writeFile(join(f.sd, 'Genesis', 'Sonic 2.bin'), 'rom')
    const games = (await indexedLibrary(f.app, )).games
    const sonic = games.find((game) => game.name === 'Sonic.bin')!
    await f.app.startArtworkDownload({ scope: 'game', gameId: sonic.id })
    for (let retry = 0; retry < 40 && f.app.artworkDownloadStatus()?.state === 'running'; retry++) await delay(5)
    assert.equal(f.app.artworkDownloadStatus()?.unmatchedReasons.ambiguous, 1)
    assert.deepEqual(f.app.artworkDownloadStatus()?.unmatchedGames[0].candidates, ['Sonic (USA).png', 'Sonic (Europe).png'])
    const options = await f.app.artworkCandidates(sonic.id)
    assert.equal(options.candidates.length, 2, 'the similarly numbered sequel is excluded from manual choices')
    assert.equal(options.automatic.reason, 'ambiguous')
    await f.app.selectArtwork(sonic.id, 'Sonic (Europe).png')
    assert.equal((await indexedLibrary(f.app, { search: 'Sonic' })).games.find((game) => game.id === sonic.id)?.artworkPath, 'Genesis/Sonic.png')
    await assert.rejects(() => f.app.selectArtwork(sonic.id, '../Sonic 2 (USA).png'))
    assert.equal((await readdir(join(f.sd, 'Genesis'))).includes('Sonic.png'), true)
    assert.equal((await readdir(f.internal)).length, 0)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('library unifies assigned storage, distinguishes duplicate paths and matches local artwork', async ({ assert }) => {
  const f = await fixture()
  try {
    await mkdir(join(f.internal, 'NES', 'Nested'), { recursive: true })
    await mkdir(join(f.sd, 'NES', 'Nested'), { recursive: true })
    await writeFile(join(f.internal, 'NES', 'Nested', 'Star Fox (USA).nes'), 'rom-a')
    await writeFile(join(f.sd, 'NES', 'Nested', 'Star Fox (USA).nes'), 'rom-b')
    await writeFile(join(f.internal, 'NES', 'Nested', 'Star Fox (USA).webp'), 'webp')
    const result = await indexedLibrary(f.app, { limit: 20 })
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
    const all = await indexedLibrary(f.app, { limit: 20 })
    assert.deepEqual(new Set(all.games.map((game) => game.console)), new Set(['snes', 'segaMD', 'gba']))
    assert.deepEqual(new Map(all.categories.map((item) => [item.console, item.count])), new Map([['gba', 1], ['segaMD', 1], ['snes', 1]]))
    assert.deepEqual(all.games.map((game) => game.title), ['Alex', 'Metroid', 'Zelda'])
    assert.equal((await indexedLibrary(f.app, { search: 'etroid' })).games[0].title, 'Metroid')
    assert.equal((await indexedLibrary(f.app, { console: 'snes' })).total, 1)
    assert.equal((await indexedLibrary(f.app, { locationId: 'removable-AAAA-BBBB' })).total, 2)
    await writeFile(join(f.internal, 'Super Nintendo', 'Nested', 'New Title.sfc'), 'new')
    assert.equal((await indexedLibrary(f.app, {}, true)).total, 4)
    await rm(join(f.internal, 'Super Nintendo', 'Nested', 'New Title.sfc'))
    assert.equal((await indexedLibrary(f.app, {}, true)).total, 3)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('local artwork can be matched from a console-specific artwork folder', async ({ assert }) => {
  const f = await fixture()
  try {
    await mkdir(join(f.sd, 'SNES'), { recursive: true })
    await mkdir(join(f.sd, 'artwork', 'SNES'), { recursive: true })
    await writeFile(join(f.sd, 'SNES', 'Chrono Game.sfc'), 'rom')
    await writeFile(join(f.sd, 'artwork', 'SNES', 'Chrono Game.png'), 'cover')
    const result = await indexedLibrary(f.app, )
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
    const first = await indexedLibrary(f.app, { limit: 100 })
    const last = await indexedLibrary(f.app, { offset: 1000, limit: 100, sort: 'title' })
    assert.equal(first.total, 1100)
    assert.equal(first.games.length, 100)
    assert.equal(last.games.length, 100)
    assert.equal(last.games[0].title, 'Game 1000')
    assert.equal((await indexedLibrary(f.app, { view: 'favorites' })).total, 0)
  } finally { await rm(f.root, { recursive: true, force: true }) }
}).timeout(30_000)

test('favorites and recent history persist and disconnected storage records recover on remount', async ({ assert }) => {
  const f = await fixture()
  try {
    await mkdir(join(f.sd, 'GBA'), { recursive: true })
    await writeFile(join(f.sd, 'GBA', 'Advance.gba'), 'rom')
    await mkdir(join(f.internal, 'NES'), { recursive: true })
    await writeFile(join(f.internal, 'NES', 'Second.nes'), 'rom2')
    const found = await indexedLibrary(f.app, )
    const id = found.games.find((game) => game.title === 'Advance')!.id
    const secondId = found.games.find((game) => game.title === 'Second')!.id
    assert.isTrue(await f.app.setFavorite(id, true))
    assert.equal((await f.app.markPlayed(id))?.path, 'GBA/Advance.gba')
    await delay(2)
    assert.equal((await f.app.markPlayed(secondId))?.path, 'NES/Second.nes')
    f.app.setPreferences({ view: 'list', sort: 'recent', locationId: 'removable-AAAA-BBBB' })
    const restarted = new NativeEmulatorJS(join(f.root, 'runtime2'), undefined, undefined, undefined, f.storage as never, join(f.root, 'data', 'nomad.db'))
    assert.equal((await indexedLibrary(restarted, { view: 'favorites' })).games[0].id, id)
    assert.equal((await indexedLibrary(restarted, { view: 'recent', sort: 'recent' })).games[0].id, secondId)
    assert.equal((await indexedLibrary(restarted, )).preferences.sort, 'recent')
    f.storage.setState('removable-AAAA-BBBB', 'disconnected')
    assert.equal((await indexedLibrary(restarted, {}, true)).total, 1)
    assert.equal((await indexedLibrary(restarted, { locationId: 'removable-AAAA-BBBB' })).total, 0)
    assert.equal((await indexedLibrary(restarted, { view: 'favorites' })).total, 0)
    f.storage.setState('removable-AAAA-BBBB', 'available')
    const returned = await indexedLibrary(restarted, {}, true)
    const restored = returned.games.find((game) => game.id === id)!
    assert.isTrue(restored.favorite)
    assert.isNotNull(restored.lastPlayedAt)
    assert.equal((await indexedLibrary(restarted, { view: 'recent', sort: 'recent' })).games[0].id, secondId)
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('reports configured ROM roots that are unavailable instead of showing an unexplained empty library', async ({ assert }) => {
  const f = await fixture()
  try {
    f.storage.setState('removable-AAAA-BBBB', 'unavailable')
    const result = await indexedLibrary(f.app, )
    assert.equal(result.total, 0)
    assert.equal(result.scan.inaccessibleCount, 1)
    assert.include(result.scan.inaccessible[0].path, 'NOMAD-Shared/ROMs')
    assert.include(result.scan.inaccessible[0].reason, 'Android storage access')
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('removing and restoring a ROM assignment reconciles every view without losing game state', async ({ assert }) => {
  const f = await fixture()
  try {
    await mkdir(join(f.sd, 'SNES'), { recursive: true })
    await mkdir(join(f.internal, 'NES'), { recursive: true })
    await writeFile(join(f.sd, 'SNES', 'Adventure.smc'), 'rom')
    await writeFile(join(f.internal, 'NES', 'Other.nes'), 'rom')
    const initial = await indexedLibrary(f.app, )
    const game = initial.games.find((item) => item.title === 'Adventure')!
    await f.app.setFavorite(game.id, true)
    await f.app.markPlayed(game.id)
    const original = f.storage.snapshot
    f.storage.snapshot = async () => {
      const snapshot = await original()
      return { ...snapshot, directories: snapshot.directories.filter((dir) => dir.locationId !== game.locationId) }
    }
    const removed = await indexedLibrary(f.app, )
    assert.equal(removed.total, 1)
    assert.isFalse(removed.categories.some((item) => item.console === 'snes'))
    assert.equal((await indexedLibrary(f.app, { view: 'favorites', search: 'Adventure' })).total, 0)
    assert.equal((await indexedLibrary(f.app, { view: 'recent' }, true)).total, 0)
    f.storage.snapshot = original
    const restored = (await indexedLibrary(f.app, { view: 'favorites' })).games[0]
    assert.equal(restored.id, game.id)
    assert.isTrue(restored.favorite)
    assert.isNotNull(restored.lastPlayedAt)
    assert.equal((await f.app.romFile(restored.path, restored.locationId))?.size, 3)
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
    const library = await indexedLibrary(f.app, )
    assert.equal(library.total, 1)
    assert.equal(library.games[0].path, 'NES/Safe.nes')
    const launch = await f.app.markPlayed(library.games[0].id)
    assert.deepEqual(launch, { path: 'NES/Safe.nes', core: 'nes', locationId: 'internal-shared' })
    assert.isNull(await f.app.romFile('NES/escape/Secret.nes', 'internal-shared'))
    assert.equal((await f.app.romFile(launch!.path, launch!.locationId))?.file, await import('node:fs/promises').then(({ realpath }) => realpath(join(f.internal, 'NES', 'Safe.nes'))))
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('migrates uppercase ROMS into an explicit SD assignment and stops scanning when that assignment is removed', async ({ assert }) => {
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
    const page = await indexedLibrary(app, { limit: 48 })
    assert.equal(page.total, 400)
    assert.equal(page.games.length, 48)
    assert.deepEqual(new Map(page.categories.map((item) => [item.console, item.count])), new Map([['segaMD', 200], ['snes', 200]]))
    assert.equal(page.scan.discovered, 400)
    assert.equal(page.scan.skipped, 2)
    assert.equal(page.scan.inaccessibleCount, 0)
    const snesGame = (await indexedLibrary(app, { console: 'snes', limit: 1 })).games[0]
    const genesisGame = (await indexedLibrary(app, { console: 'segaMD', search: 'Genesis Game 042', limit: 5 })).games[0]
    assert.equal(snesGame.extension, 'SMC')
    assert.isTrue(snesGame.locationLabel.includes('microSD'))
    assert.equal(genesisGame?.extension, 'BIN')
    assert.equal(genesisGame?.path, 'Sega Genesis/Nested/Genesis Game 042.BIN')
    assert.equal((await indexedLibrary(app, { offset: 384, limit: 48 })).games.length, 16)
    const streamed = await app.romFile(genesisGame!.path, genesisGame!.locationId)
    assert.equal(streamed?.size, 7)
    assert.equal(streamed?.file, await realpath(join(genesis, 'Genesis Game 042.BIN')))
    const before = await locations.snapshot()
    assert.deepEqual(before.assignments.roms, ['internal-shared', 'removable-A1B2-C3D4-existing-roms-1a92d2b8'])
    const canonicalRoms = await realpath(existingRoms)
    assert.equal(before.directories.find((directory) => directory.path === canonicalRoms)?.source, 'explicit-directory')
    assert.equal((await readdir(join(internal, 'ROMs'))).length, 0)

    await locations.setAssignments({ ...before.assignments, roms: ['internal-shared'] })
    const afterRemoval = await indexedLibrary(app, {}, true)
    assert.equal(afterRemoval.total, 0, 'unassigned card ROMs are no longer discovered')
    assert.equal((await locations.snapshot()).romDirectories[0].assigned, false, 'the saved directory can be re-enabled explicitly')
    assert.equal(await readdir(snes).then((files) => files.length), 201, 'the original ROM files remain on the card')
  } finally { await rm(root, { recursive: true, force: true }) }
}).timeout(30_000)

test('library player assets stay local and layouts adapt to phone viewports', async ({ assert }) => {
  const library = await readFile(new URL('../../resources/native/emulatorjs/library.js', import.meta.url), 'utf8')
  const player = await readFile(new URL('../../resources/native/emulatorjs/player.js', import.meta.url), 'utf8')
  const styles = await readFile(new URL('../../resources/native/emulatorjs/library.css', import.meta.url), 'utf8')
  const playerStyles = await readFile(new URL('../../resources/native/emulatorjs/player.css', import.meta.url), 'utf8')
  assert.match(player, /window\.EJS_startOnLoaded = !isIOSWebKit/)
  assert.match(player, /upstream-auto-menu-mousemove-blocked/)
  assert.match(player, /window\.EJS_onGameStart = \(\) =>/)
  assert.match(player, /\/api\/emulatorjs\/rom/)
  assert.match(library, /launchLink\(game, 'game-cover game-launch'/)
  assert.match(library, /launchLink\(game, 'game-title-link game-launch'/)
  assert.match(library, /requestFullscreenFromSelection\(\)[\s\S]*root\.requestFullscreen\(/)
  assert.match(library, /function launchPlayerInPlace\(url\)[\s\S]*requestFullscreenFromSelection\(\)[\s\S]*history\.pushState/)
  assert.match(library, /diagnosticsKey = 'nomad-retro-diagnostics'/)
  assert.match(library, /getItem\(diagnosticsKey\) === '1'\) query\.set\('diagnostics', '1'\)/)
  assert.match(library, /function showDetails\(game, card, detailsButton\)[\s\S]*games\.insertBefore\(panel, card\.nextSibling\)/)
  assert.notInclude(library, 'panel.scrollIntoView')
  assert.notInclude(library, 'cover-glyph')
  assert.notInclude(library, "textContent = ({ snes:")
  assert.match(library, /setAttribute\('aria-expanded', 'true'\)/)
  assert.match(player, /preventBackgroundTapFromOpeningMenu/)
  assert.match(player, /Object\.defineProperty\(event, 'pointerType', \{ configurable: true, value: 'touch' \}\)/)
  assert.match(styles, /\.game-cover:active \{[^}]*filter: brightness\(\.86\)/s)
  assert.match(styles, /\.cover-fallback\s*\{[^}]*var\(--surface-secondary\)[^}]*var\(--text\)/s)
  assert.match(styles, /\.game-details\.is-open\s*\{[^}]*opacity: 1/s)
  assert.match(library, /function categoryIsActive\(item\)[\s\S]*state\.view === 'all' && state\.console === 'all'[\s\S]*state\.view === item\.id/)
  assert.match(library, /sessionStorage\.setItem\(returnStateKey/)
  assert.match(library, /state\.restoreOffset > state\.offset/)
  assert.notMatch(library, /addEventListener\('dblclick'/)
  assert.notMatch(library, /button\('Play'/)
  assert.match(library, /offgrid:appearance/)
  assert.match(library, /__offgridUnmountRetroFooter/)
  assert.match(player, /nomad:theme/)
  assert.match(styles, /--page: var\(--page-background\)/)
  assert.match(styles, /@media \(max-width: 620px\)/)
  assert.notInclude(library, 'unsupported or empty file')
  assert.match(library, /diagnostics\.hidden = !scan\.inaccessibleCount/)
  assert.notInclude(library, "className = 'cover-copy'")
  assert.notInclude(library, "className = 'cover-console'")
  assert.match(library, /image\.className = 'cover-console-art'[\s\S]*image\.loading = 'lazy'/)
  assert.match(library, /image\.addEventListener\('error', unavailable, \{ once: true \}\)/)
  assert.match(styles, /\.cover-fallback \{[^}]*place-items: center/s)
  assert.match(styles, /\.game-cover \.cover-console-art \{[^}]*width: 100%;[^}]*height: 100%;[^}]*object-fit: contain/s)
  assert.match(styles, /\.game-cover img/)
  assert.match(styles, /#load-more\[hidden\]/)
  assert.match(styles, /minmax\(0, 1fr\)/)
  assert.match(playerStyles, /#emulator-shell:fullscreen/)
  assert.match(playerStyles, /#game \.ejs_settings_parent/)
  assert.equal(library.includes('https://'), false)
  assert.equal(styles.includes('@media'), true)
})

test('indexed listing returns while discovery runs and shares the pending scan', async ({ assert }) => {
  const f = await fixture()
  const internal = f.app as unknown as { performLibraryScan: (force?: boolean) => Promise<boolean> }
  const original = internal.performLibraryScan.bind(f.app)
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  let calls = 0
  internal.performLibraryScan = async (force) => { calls++; await gate; return original(force) }
  try {
    await writeFile(join(f.internal, 'Example.nes'), 'fixture')
    const first = await f.app.library()
    await f.app.requestLibraryScan(true)
    assert.isTrue(first.scan.running)
    assert.equal(first.total, 0)
    release()
    await f.app.waitForLibraryScan()
    assert.equal(calls, 1)
    assert.equal((await f.app.library()).total, 1)
  } finally { release(); await f.app.waitForLibraryScan(); await rm(f.root, { recursive: true, force: true }) }
})

test('cursor pages preserve case-insensitive title ties and incremental reconciliation retains metadata', async ({ assert }) => {
  const f = await fixture()
  try {
    await mkdir(join(f.internal, 'Other'))
    for (const name of ['Alpha.nes', 'Other/alpha.NES', 'Beta.nes', 'Gamma.nes']) await writeFile(join(f.internal, name), 'fixture')
    const first = await indexedLibrary(f.app, { limit: 2 })
    assert.isNotNull(first.nextCursor)
    const second = await f.app.library({ limit: 2, cursor: first.nextCursor! })
    assert.equal(new Set([...first.games, ...second.games].map((game) => game.id)).size, 4)
    await f.app.setFavorite(first.games[0].id, true)
    await writeFile(join(f.internal, 'Delta.nes'), 'new fixture')
    await rm(join(f.internal, 'Beta.nes'))
    const refreshed = await indexedLibrary(f.app, {}, true)
    assert.equal(refreshed.total, 4)
    assert.isTrue(refreshed.games.find((game) => game.id === first.games[0].id)!.favorite)
    assert.isTrue(refreshed.games.some((game) => game.title === 'Delta'))
  } finally { await rm(f.root, { recursive: true, force: true }) }
})

test('incremental scans detect newly added sidecars without replacing a manual cover', async ({ assert }) => {
  const f = await fixture()
  try {
    await writeFile(join(f.internal, 'New.nes'), 'fixture')
    const initial = await indexedLibrary(f.app)
    assert.isNull(initial.games[0].artworkPath)
    await writeFile(join(f.internal, 'New.webp'), 'cover fixture')
    const internal = f.app as unknown as { libraryScannedAt: number }
    internal.libraryScannedAt = 0
    await f.app.requestLibraryScan()
    await f.app.waitForLibraryScan()
    const updated = await f.app.library()
    assert.equal(updated.games[0].artworkPath, 'New.webp')
    internal.libraryScannedAt = 0
    await f.app.requestLibraryScan()
    await f.app.waitForLibraryScan()
    assert.equal((await f.app.library()).games[0].artworkPath, 'New.webp')
  } finally { await rm(f.root, { recursive: true, force: true }) }
})
