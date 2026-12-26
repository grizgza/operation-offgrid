// Synthetic, isolated benchmark. Run with Node 24 and ts-node-maintained/register/esm.
// No production paths, network, or real ROMs are used.
import { mkdtemp, mkdir, writeFile, rm, statfs, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'

const root = await mkdtemp(join(tmpdir(), 'offgrid-retro-bench-'))
process.env.NODE_ENV = 'test'
process.env.NOMAD_HOME = join(root, 'runtime')
process.env.NOMAD_STORAGE_PATH = join(root, 'data')
process.env.DB_FILENAME = join(root, 'data', 'nomad.db')
process.env.NOMAD_CONFIG_PATH = join(root, 'config')
process.env.NOMAD_LOG_PATH = join(root, 'logs')
const results = []
const measure = async (fn) => {
  const start = performance.now()
  const value = await fn()
  return [Math.round((performance.now() - start) * 10) / 10, value]
}
try {
  const { NativeEmulatorJS } = await import('../app/services/native_emulatorjs.ts')
  for (const count of (process.argv.slice(2).map(Number).filter((n) => Number.isSafeInteger(n) && n > 0 && n <= 10000).length
    ? process.argv.slice(2).map(Number).filter((n) => Number.isSafeInteger(n) && n > 0 && n <= 10000) : [500, 2000, 10000])) {
    const dir = join(root, String(count))
    const roms = join(dir, 'ROMs')
    const folders = ['NES', 'SNES']
    await Promise.all(folders.map((f) => mkdir(join(roms, f), { recursive: true })))
    for (let i = 0; i < count; i += 32) {
      await Promise.all(Array.from({ length: Math.min(32, count - i) }, (_, j) => {
        const n = i + j
        return writeFile(join(roms, folders[n % 2], `Game ${String(n).padStart(5, '0')}.${n % 2 ? 'sfc' : 'nes'}`), 'synthetic')
      }))
    }
    const location = { id: 'internal-shared', label: 'Synthetic', path: roms, kind: 'internal', state: 'available' }
    const directory = { category: 'roms', locationId: location.id, label: location.label, path: roms, state: 'available', volumeId: location.id }
    const storage = { snapshot: async () => ({ directories: [directory], locations: [location], assignments: { roms: [location.id] } }), directories: async () => [directory] }
    const app = new NativeEmulatorJS(join(dir, 'runtime'), undefined, undefined, undefined, storage, join(dir, 'db.sqlite'))
    const scanStart = performance.now()
    const cpuStart = process.cpuUsage()
    const [cold, first] = await measure(() => app.library())
    await app.waitForLibraryScan()
    const scanCompleteMs = Math.round((performance.now() - scanStart) * 10) / 10
    const cpu = process.cpuUsage(cpuStart)
    const [indexedPageMs, indexedPage] = await measure(() => app.library())
    const [indexedOpenMs, reopened] = await measure(async () => {
      const second = new NativeEmulatorJS(join(dir, 'runtime'), undefined, undefined, undefined, storage, join(dir, 'db.sqlite'))
      const page = await second.library()
      return { second, page }
    })
    await reopened.second.waitForLibraryScan()
    reopened.second.libraryDb.close()
    const plans = {}
    for (const [key, sql] of Object.entries({
      title: 'SELECT id FROM emulatorjs_library_games WHERE available=1 ORDER BY title COLLATE NOCASE,location_id,relative_path LIMIT 48',
      console: "SELECT id FROM emulatorjs_library_games WHERE available=1 AND console='snes' ORDER BY title COLLATE NOCASE,location_id,relative_path LIMIT 48",
      favorites: 'SELECT id FROM emulatorjs_library_games WHERE favorite=1 AND available=1 ORDER BY title COLLATE NOCASE,location_id,relative_path LIMIT 48',
      recent: 'SELECT id FROM emulatorjs_library_games WHERE available=1 ORDER BY COALESCE(last_played_at,-1) DESC,id DESC LIMIT 48',
    })) plans[key] = app.libraryDb.prepare('EXPLAIN QUERY PLAN ' + sql).all().map((r) => r.detail)
    const [warm] = await measure(() => app.library())
    const [consoleSwitch] = await measure(() => app.library({ console: 'snes' }))
    const [search] = await measure(() => app.library({ search: 'Game 000' }))
    const firstPage = await app.library()
    const [next] = await measure(() => app.library({ cursor: firstPage.nextCursor }))
    app.libraryScannedAt = 0
    const [incrementalScanMs] = await measure(async () => { await app.requestLibraryScan(); await app.waitForLibraryScan() })
    const [rescan] = await measure(() => app.library({}, true))
    if (typeof app.waitForLibraryScan === 'function') await app.waitForLibraryScan()
    const [returnPage] = await measure(() => app.library({ offset: 96 }))
    const disk = await statfs(dir)
    results.push({ count, coldRequestMs: cold, initialCount: first.total, scanCompleteMs, scanCpuMs: Math.round((cpu.user + cpu.system) / 1000), indexedPageMs, indexedOpenMs, indexedCount: indexedPage.total, plans, warmMs: warm, consoleMs: consoleSwitch,
      searchMs: search, nextPageMs: next, incrementalScanMs, forcedScanMs: rescan, returnPageMs: returnPage,
      rssMiB: Math.round(process.memoryUsage().rss / 2**20), blockSize: disk.bsize })
    app.libraryDb.close()
  }
  console.log(JSON.stringify({ node: process.version, platform: process.platform, results }, null, 2))
} finally { await rm(root, { recursive: true, force: true }) }
