import { createHash, randomUUID } from 'node:crypto'
import type { Dirent } from 'node:fs'
import { constants, createReadStream, createWriteStream, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync } from 'node:fs'
import { access, lstat, mkdir, mkdtemp, open, readdir, realpath, rename, rm, stat } from 'node:fs/promises'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path'
import { execFile as execFileCallback } from 'node:child_process'
import { promisify } from 'node:util'
import Database from 'better-sqlite3'
import { paths } from '#config/runtime'
import { emulatorDependencyStatus, provisionEmulatorDependency } from './emulatorjs_dependency.js'
import { nativeCopyparty } from '#services/native_copyparty_service'
import { storageLocations } from '#services/storage_locations'
import { assignedLocations, assignedLocationSql } from '#services/library_assignments'
import { doResumableDownload } from '../utils/downloads.js'

const execFile = promisify(execFileCallback)
const MiB = 1024 ** 2
const archiveLimit = 400 * MiB
const installedLimit = 550 * MiB
const maximumFiles = 1000
const segmentPattern = /^[A-Za-z0-9._ -]{1,180}$/
const romSegmentPattern = /^[^/\\\x00-\x1f\x7f]{1,240}$/u
const releaseDirectory = /^release-[A-Za-z0-9]{6}$/
const emulatorJSArchive = {
  version: '4.2.3',
  sha256: '07d451bc06fa3ad04ab30d9b94eb63ac34ad0babee52d60357b002bde8f3850b',
  url: 'https://cdn.emulatorjs.org/releases/4.2.3.7z',
}

export const emulatorJSRelease = emulatorJSArchive
export const emulatorJSCores = {
  nes: ['nes', 'fds', 'unif', 'unf'],
  snes: ['smc', 'sfc', 'swc', 'fig', 'bs', 'st'],
  segaMD: ['md', 'mdx', 'smd', 'gen', 'sms', 'gg', 'sg', '68k', 'sgd', 'bin', 'cue', 'iso', 'chd', 'm3u'],
  gb: ['gb', 'gbc', 'dmg'],
  gba: ['gba'],
} as const

export const libretroThumbnailRepositories: Record<string, string> = {
  nes: 'Nintendo_-_Nintendo_Entertainment_System',
  snes: 'Nintendo_-_Super_Nintendo_Entertainment_System',
  segaMD: 'Sega_-_Mega_Drive_-_Genesis',
  gb: 'Nintendo_-_Game_Boy',
  gbc: 'Nintendo_-_Game_Boy_Color',
  gba: 'Nintendo_-_Game_Boy_Advance',
}

const artworkLimit = 12 * MiB
const artworkConcurrency = 3
const artworkIndexCache = new Map<string, { commit: string; files: string[]; expiresAt: number }>()
const artworkEntryCache = new WeakMap<string[], Array<{ name: string; stem: string; identity: ArtworkIdentity }>>()

type ArtworkJob = {
  id: string; state: 'running' | 'cancelling' | 'complete' | 'cancelled' | 'failed'
  scope: 'all' | 'console' | 'game' | 'retry'; console: string | null; replace: boolean
  total: number; processed: number; matched: number; unmatched: number; skipped: number; failed: number
  currentTitle: string | null; failedGameIds: string[]; unmatchedGames: Array<{ id: string; title: string; console: string; reason: string; candidates: string[] }>
  matchesByStrategy: Record<string, number>; unmatchedReasons: Record<string, number>; error: string | null
}

export type ArtworkDownloadRequest = { scope: 'all' | 'console' | 'game' | 'retry'; console?: string; gameId?: string; replace?: boolean }

type Installation = { version: string; directory: string; archiveSha256: string }
export type Rom = { id: string; path: string; name: string; title: string; size: number; core: string; console: string; extension: string; locationId: string; locationLabel: string; artworkPath: string | null; favorite: boolean; lastPlayedAt: number | null; available: boolean }
type LibraryRow = { id: string; relative_path: string; filename: string; title: string; console: string; size_bytes: number; core: string; extension: string; location_id: string; artwork_path: string | null; artwork_source_url?: string | null; favorite: number; last_played_at: number | null; available: number }
type LibraryQuery = { search?: string; console?: string; locationId?: string; view?: 'all' | 'favorites' | 'recent'; sort?: 'title' | 'recent'; offset?: number; limit?: number; cursor?: string }
type StorageLike = Pick<typeof storageLocations, 'directories' | 'snapshot'>
type ScanDiagnostics = { discovered: number; skipped: number; inaccessibleCount: number; inaccessible: Array<{ path: string; reason: string }> }

export class EmulatorJSError extends Error {}

function inside(parent: string, candidate: string) {
  const rel = relative(parent, candidate)
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))
}

async function hashFile(path: string) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

function coreForExtension(extension: string): string | null {
  const ext = extension.toLowerCase().replace(/^\./, '')
  for (const [core, extensions] of Object.entries(emulatorJSCores)) {
    if ((extensions as readonly string[]).includes(ext)) return core
  }
  // .bin is ambiguous; let users select a supported system in the player.
  return ext === 'bin' ? 'segaMD' : null
}

export type ArtworkMatchStrategy = 'exact' | 'case-insensitive' | 'title-region' | 'normalized-title' | 'article' | 'punctuation' | 'regional-alias' | 'fuzzy'
type ArtworkIdentity = { raw: string; title: string; article: string; punctuation: string; regions: string[]; revision: string | null }
export type ArtworkMatchResult = { file: string | null; strategy: ArtworkMatchStrategy | null; confidence: number; reason: 'no-candidate' | 'ambiguous' | 'region-mismatch' | null; candidates: string[] }
const artworkRegions: Record<string, string> = { u: 'usa', usa: 'usa', us: 'usa', e: 'europe', eur: 'europe', europe: 'europe', j: 'japan', jp: 'japan', japan: 'japan', w: 'world', world: 'world', pal: 'europe', ntsc: 'usa', aus: 'australia', australia: 'australia', f: 'france', france: 'france', g: 'germany', germany: 'germany', i: 'italy', italy: 'italy', s: 'spain', spain: 'spain', k: 'korea', korea: 'korea', asia: 'asia', sweden: 'sweden', finland: 'finland', denmark: 'denmark', netherlands: 'netherlands', china: 'china', indonesia: 'indonesia', canada: 'canada', brazil: 'brazil' }
const releaseTag = /^(?:rev(?:ision)?\.?\s*[a-z0-9.]*|v(?:er(?:sion)?)?\s*\d+(?:\.\d+)*|19\d{2}|20\d{2}|en(?:[-, +]?(?:ja|fr|de|es|it|ko|zh|nl|sv|no|da|fi|pt))*(?:[-, +]?\+?eng)?|t\+eng|\+?eng|world|usa|us|u|europe|eur|e|japan|jp|j|pal|ntsc|australia|aus|france|f|germany|g|italy|i|spain|s|korea|k|asia|sweden|finland|denmark|netherlands|china|indonesia|canada|brazil|dumped|!|b|o|a|t|p|f)\s*$/i
function isReleaseTagGroup(group: string) {
  const tag = group.trim()
  if (releaseTag.test(tag) || /^(?:19|20)\d{2}-\d{2}-\d{2}$/i.test(tag)) return true
  if (/^[A-Z]{2,5}[A-Z0-9]{4,}$/i.test(tag)) return true // No-Intro / cartridge catalog identifiers such as MDSTEE13
  const parts = tag.split(/[,&/+\s]+/).filter(Boolean)
  return parts.length > 1 && parts.every((part) => releaseTag.test(part))
}
const riskyVariant = /(?:hack|prototype|proto|beta|demo|translation|translated|unlicensed|pirate|bootleg|overdump|under|alternate|alt\s*\d|sample)/i
const regionalTitleAliases: string[][] = [
  ["Disney's Aladdin", 'Aladdin'],
  ["Disney's Goof Troop", 'Goof Troop'],
  ["Disney's The Lion King", 'Lion King, The', 'The Lion King'],
  ["Disney's The Jungle Book", 'Jungle Book, The', 'The Jungle Book'],
  ['Battletoads & Double Dragon - The Ultimate Team', 'Battletoads-Double Dragon'],
  ['Great Circus Mystery - Starring Mickey and Minnie, The', 'Great Circus Mystery Starring Mickey _ Minnie, The'],
  ['Joe & Mac - Caveman Ninjas', 'Joe _ Mac', 'Joe _ Mac - Caveman Ninja'],
  ['Legend of Zelda - A Link to the Past, The', 'Legend of Zelda, The - A Link to the Past'],
  ['Lost Vikings II, The', 'Lost Vikings 2', 'Lost Vikings II, The - Norse by Norsewest'],
  ['Mighty Morphin Power Rangers - Fighting Edition', 'Mighty Morphin Power Rangers - The Fighting Edition'],
  ['Operation Logic Bomb', 'Operation Logic Bomb - The Ultimate Search _ Destroy'],
  ['Street Fighter II - The World Warrior', 'Street Fighter II'],
  ['Street Fighter II Turbo - Hyper Fighting', 'Street Fighter II Turbo'],
  ['Syndicate, The', 'Syndicate'],
  ['Uncharted Waters - New Horizons', 'New Horizons'],
  ['Bonanza Brothers', 'Bonanza Bros.'],
  ['Chakan - The Forever Man', 'Chakan'],
  ['Jungle Strike - The Sequel to Desert Strike', 'Jungle Strike'],
  ['Sonic The Hedgehog Spinball', 'Sonic Spinball'],
  ['Spider-Man and Venom - Maximum Carnage', 'Spider-Man . Venom - Maximum Carnage', 'Spider-Man - Venom - Maximum Carnage'],
  ['The Adventures of Batman & Robin', 'Adventures of Batman _ Robin, The'],
  ['Urban Strike - The Sequel to Jungle Strike', 'Urban Strike'],
  ['Yuu Yuu Hakusho - Makyou Touitsusen', 'Yu Yu Hakusho - Makyou Toitsusen'],
  ['Beyond Oasis', 'Story of Thor, The'],
  ['Lightening Force - Quest for the Darkstar', 'Thunder Force IV'],
  ['Illusion of Gaia', 'Illusion of Time'],
  ['Final Fantasy III', 'Final Fantasy VI'],
  ['The 7th Saga', 'Elnard'],
  ['Tetris Attack', 'Panel de Pon'],
  ['Soul Blazer', 'Soul Blader'],
  ['Phantasy Star IV', 'Phantasy Star IV: The End of the Millennium'],
  ['Sagaia', 'Darius II'],
]

function normalizeArtworkTitle(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[._]+/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
}

function articleKey(value: string) {
  const normalized = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
  const leading = normalized.match(/^(the|a|an) (.+)$/)
  if (leading) return `${leading[2]}, ${leading[1]}`
  const trailing = normalized.match(/^(.+?)[,\s]+(the|a|an)$/)
  return trailing ? `${trailing[1]}, ${trailing[2]}` : normalized
}

function artworkIdentity(filename: string): ArtworkIdentity {
  const stem = basename(filename).replace(/\.[^.]+$/, '')
  const groups = [...stem.matchAll(/[([]([^\])]+)[\])]/g)].map((match) => match[1].trim())
  const regions = [...new Set(groups.flatMap((group) => group.split(/[,&/\s]+/)).map((tag) => artworkRegions[tag.toLowerCase()]).filter((region): region is string => Boolean(region)))]
  const revision = groups.map((group) => group.match(/^(?:rev(?:ision)?\.?\s*|v(?:er(?:sion)?)?\s*)([a-z0-9.]+)$/i)?.[1]?.toLowerCase() ?? null).find(Boolean) ?? null
  const title = stem.replace(/[([]([^\])]+)[\])]/g, (_whole, inner: string) => riskyVariant.test(inner) ? ` ${inner} ` : isReleaseTagGroup(inner) ? ' ' : ` ${inner} `)
    .replace(/\s+/g, ' ').trim()
  const punctuation = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')
  const normalizedTitle = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
  return { raw: title, title: normalizedTitle, article: articleKey(title), punctuation, regions, revision }
}

function regionalAliasKey(title: string) {
  const key = normalizeArtworkTitle(articleKey(title))
  for (const group of regionalTitleAliases) if (group.some((alias) => normalizeArtworkTitle(articleKey(alias)) === key)) return normalizeArtworkTitle(articleKey(group[0]))
  return key
}

function normalizedEditSimilarity(left: string, right: string) {
  if (left === right) return 1
  if (!left || !right) return 0
  let previous = Array.from({ length: right.length + 1 }, (_unused, index) => index)
  for (let i = 1; i <= left.length; i++) {
    const current = [i]
    for (let j = 1; j <= right.length; j++) current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1))
    previous = current
  }
  return 1 - previous[right.length] / Math.max(left.length, right.length)
}

function selectArtworkCandidate(rom: ArtworkIdentity, candidates: Array<{ name: string; identity: ArtworkIdentity }>, strategy: ArtworkMatchStrategy): ArtworkMatchResult | null {
  if (!candidates.length) return null
  let eligible = candidates
  if (rom.regions.length) {
    const same = eligible.filter((candidate) => candidate.identity.regions.some((region) => rom.regions.includes(region)))
    if (same.length) eligible = same
    else if (eligible.some((candidate) => candidate.identity.regions.length)) {
      return { file: null, strategy: null, confidence: 0, reason: 'region-mismatch', candidates: eligible.map((candidate) => candidate.name).slice(0, 12) }
    }
  }
  if (rom.revision) {
    const sameRevision = eligible.filter((candidate) => candidate.identity.revision === rom.revision)
    if (sameRevision.length) eligible = sameRevision
  }
  if (eligible.length === 1) return { file: eligible[0].name, strategy, confidence: 1, reason: null, candidates: [] }
  return { file: null, strategy: null, confidence: 0, reason: 'ambiguous', candidates: eligible.map((candidate) => candidate.name).slice(0, 12) }
}

/** Match strictly in stages, returning ambiguity instead of guessing a region, sequel, or similar title. */
export function analyzeLibretroArtwork(romFilename: string, thumbnailNames: string[], inferredRegions: string[] = []): ArtworkMatchResult {
  const rom = artworkIdentity(romFilename)
  if (!rom.regions.length) rom.regions = inferredRegions
  if (!rom.title) return { file: null, strategy: null, confidence: 0, reason: 'no-candidate', candidates: [] }
  let indexed = artworkEntryCache.get(thumbnailNames)
  if (!indexed) {
    indexed = thumbnailNames.map((name) => ({ name, identity: artworkIdentity(name), stem: basename(name).replace(/\.png$/i, '') }))
    artworkEntryCache.set(thumbnailNames, indexed)
  }
  const romStem = basename(romFilename).replace(/\.[^.]+$/, '')
  const stages: Array<{ strategy: ArtworkMatchStrategy; matches: typeof indexed }> = [
    { strategy: 'exact', matches: indexed.filter((item) => item.stem === romStem) },
    { strategy: 'case-insensitive', matches: indexed.filter((item) => item.stem.toLowerCase() === romStem.toLowerCase()) },
    { strategy: 'title-region', matches: indexed.filter((item) => rom.regions.length && item.identity.regions.includes(rom.regions[0]) && item.identity.title === rom.title) },
    { strategy: 'normalized-title', matches: indexed.filter((item) => item.identity.title === rom.title) },
    { strategy: 'article', matches: indexed.filter((item) => item.identity.article === rom.article) },
    { strategy: 'punctuation', matches: indexed.filter((item) => item.identity.punctuation === rom.punctuation) },
    { strategy: 'regional-alias', matches: indexed.filter((item) => regionalAliasKey(item.identity.title) === regionalAliasKey(rom.title) && item.identity.title !== rom.title) },
  ]
  let regionMismatch: ArtworkMatchResult | null = null
  for (const stage of stages) {
    if (!stage.matches.length) continue
    const result = selectArtworkCandidate(rom, stage.matches, stage.strategy)
    if (result?.reason === 'region-mismatch') { regionMismatch ??= result; continue }
    if (result) return result
  }
  const romNumbers = rom.title.match(/\d+/g)?.join(',') ?? ''
  const fuzzy = indexed.map((item) => ({ ...item, score: (item.identity.title.match(/\d+/g)?.join(',') ?? '') === romNumbers ? normalizedEditSimilarity(normalizeArtworkTitle(rom.article), normalizeArtworkTitle(item.identity.article)) : 0 }))
    .filter((item) => item.score >= 0.93).sort((a, b) => b.score - a.score)
  if (fuzzy.length && (fuzzy.length === 1 || fuzzy[0].score - fuzzy[1].score >= 0.12)) {
    const result = selectArtworkCandidate(rom, fuzzy.filter((item) => item.score === fuzzy[0].score), 'fuzzy')
    if (result?.reason === 'region-mismatch') regionMismatch ??= result
    else if (result) return { ...result, confidence: result.file ? fuzzy[0].score : 0 }
  }
  if (fuzzy.length > 1) return { file: null, strategy: null, confidence: 0, reason: 'ambiguous', candidates: fuzzy.slice(0, 12).map((item) => item.name) }
  return regionMismatch ?? { file: null, strategy: null, confidence: 0, reason: 'no-candidate', candidates: [] }
}

export function matchLibretroArtwork(romFilename: string, thumbnailNames: string[]): string | null {
  return analyzeLibretroArtwork(romFilename, thumbnailNames).file
}

/** Read only region/header bytes; never hash or buffer the complete ROM. */
export async function detectLibretroRomRegions(path: string, console: string): Promise<string[]> {
  if (console !== 'snes' && console !== 'segaMD') return []
  let file
  try { file = await open(path, 'r') } catch { return [] }
  try {
    const size = (await file.stat()).size
    if (console === 'segaMD') {
      if (size < 0x200) return []
      const header = Buffer.alloc(16)
      await file.read(header, 0, header.length, 0x1f0)
      const code = header.toString('ascii').replace(/[\0\s]+/g, '').toUpperCase()
      if (!/^[JUE]{1,3}$/.test(code) || new Set(code).size !== code.length) return []
      return [...new Set([...code].map((letter) => letter === 'J' ? 'japan' : letter === 'U' ? 'usa' : 'europe'))]
    }

    const offsets = [0x7fc0, 0xffc0, 0x40ffc0].flatMap((offset) => [offset, offset + 0x200]).filter((offset) => offset + 0x20 <= size)
    const valid: Array<{ region: number; checksum: boolean }> = []
    for (const offset of offsets) {
      const header = Buffer.alloc(0x20)
      await file.read(header, 0, header.length, offset)
      const mapMode = header[0x15]
      const region = header[0x19]
      if (mapMode < 0x20 || mapMode > 0x3f || region > 0x10) continue
      const complement = header.readUInt16LE(0x1c)
      const checksum = header.readUInt16LE(0x1e)
      valid.push({ region, checksum: (complement + checksum) === 0xffff && complement !== 0 && checksum !== 0 })
    }
    if (!valid.length) return []
    const checked = valid.filter((item) => item.checksum)
    const candidates = checked.length ? checked : valid
    const regions = [...new Set(candidates.map((item) => item.region))]
    if (regions.length !== 1) return []
    const countries: Record<number, string[]> = {
      0x00: ['japan'], 0x01: ['usa'], 0x02: ['europe', 'australia'], 0x03: ['sweden', 'europe'],
      0x04: ['finland', 'europe'], 0x05: ['denmark', 'europe'], 0x06: ['france', 'europe'],
      0x07: ['netherlands', 'europe'], 0x08: ['spain', 'europe'], 0x09: ['germany', 'europe'],
      0x0a: ['italy', 'europe'], 0x0b: ['china', 'asia'], 0x0c: ['indonesia', 'asia'],
      0x0d: ['korea', 'asia'], 0x0e: ['canada', 'usa'], 0x0f: ['brazil'], 0x10: ['australia', 'europe'],
    }
    return countries[regions[0]] ?? []
  } catch { return [] } finally { await file.close() }
}

function manualArtworkCandidates(romFilename: string, thumbnailNames: string[], inferredRegions: string[] = []) {
  const rom = artworkIdentity(romFilename)
  if (!rom.regions.length) rom.regions = inferredRegions
  let indexed = artworkEntryCache.get(thumbnailNames)
  if (!indexed) {
    indexed = thumbnailNames.map((name) => ({ name, identity: artworkIdentity(name), stem: basename(name).replace(/\.png$/i, '') }))
    artworkEntryCache.set(thumbnailNames, indexed)
  }
  const romNumbers = rom.title.match(/\d+/g)?.join(',') ?? ''
  return indexed.map((item) => {
    const strategy = item.stem === basename(romFilename).replace(/\.[^.]+$/, '') ? 'exact'
      : item.stem.toLowerCase() === basename(romFilename).replace(/\.[^.]+$/, '').toLowerCase() ? 'case-insensitive'
        : rom.regions.length && item.identity.regions.includes(rom.regions[0]) && item.identity.title === rom.title ? 'title-region'
          : item.identity.title === rom.title ? 'normalized-title'
            : item.identity.article === rom.article ? 'article'
              : item.identity.punctuation === rom.punctuation ? 'punctuation'
                : regionalAliasKey(item.identity.title) === regionalAliasKey(rom.title) && item.identity.title !== rom.title ? 'regional-alias'
                  : (item.identity.title.match(/\d+/g)?.join(',') ?? '') === romNumbers && normalizedEditSimilarity(normalizeArtworkTitle(rom.article), normalizeArtworkTitle(item.identity.article)) >= 0.8 ? 'fuzzy' : null
    const regionMismatch = rom.regions.length && item.identity.regions.length && !rom.regions.some((value) => item.identity.regions.includes(value))
    const region = item.identity.regions.length ? item.identity.regions.map((value) => value.toUpperCase()).join('/') : 'region unspecified'
    const revision = item.identity.revision ? ` · Rev ${item.identity.revision}` : ''
    return strategy ? { file: item.name, strategy, region, revision, regionMismatch: Boolean(regionMismatch) } : null
  }).filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((left, right) => Number(left.regionMismatch) - Number(right.regionMismatch) || left.strategy.localeCompare(right.strategy) || left.file.localeCompare(right.file))
    .slice(0, 20)
}

type ArtworkIndex = { commit: string; files: string[] }
type ArtworkProvider = {
  index(console: string, signal: AbortSignal): Promise<ArtworkIndex>
  download(console: string, commit: string, name: string, destination: string, signal: AbortSignal): Promise<void>
}

async function thumbnailIndex(console: string, signal: AbortSignal) {
  const repo = libretroThumbnailRepositories[console]
  if (!repo) throw new EmulatorJSError(`No Libretro box-art catalog is configured for ${console}.`)
  const cached = artworkIndexCache.get(repo)
  if (cached && cached.expiresAt > Date.now()) return cached
  const request = (url: string) => fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]), headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NOMAD-Retro-Artwork/1.0' }, redirect: 'error' })
  const commitResponse = await request(`https://api.github.com/repos/libretro-thumbnails/${repo}/commits?per_page=1`)
  if (!commitResponse.ok) throw new EmulatorJSError(`Libretro ${console} artwork index could not be loaded (HTTP ${commitResponse.status}).`)
  const commits = await commitResponse.json() as Array<{ sha?: string }>
  const commit = commits[0]?.sha
  if (!commit || !/^[a-f0-9]{40}$/i.test(commit)) throw new EmulatorJSError(`Libretro ${console} returned an invalid artwork revision.`)
  const listingResponse = await request(`https://api.github.com/repos/libretro-thumbnails/${repo}/git/trees/${commit}?recursive=1`)
  if (!listingResponse.ok) throw new EmulatorJSError(`Libretro ${console} box-art index could not be loaded (HTTP ${listingResponse.status}).`)
  const listing = await listingResponse.json() as { truncated?: boolean; tree?: Array<{ path?: string; type?: string }> }
  if (!Array.isArray(listing.tree) || listing.truncated) throw new EmulatorJSError(`Libretro ${console} returned an incomplete box-art index; no uncertain matches were downloaded.`)
  const files = listing.tree.filter((item) => item.type === 'blob' && typeof item.path === 'string' && /^Named_Boxarts\/[^/]+\.png$/i.test(item.path)).map((item) => item.path!.slice('Named_Boxarts/'.length))
  const index = { commit, files, expiresAt: Date.now() + 6 * 60 * 60_000 }
  artworkIndexCache.set(repo, index)
  return index
}

const libretroArtworkProvider: ArtworkProvider = {
  index: async (console, signal) => {
    const index = await thumbnailIndex(console, signal)
    return { commit: index.commit, files: index.files }
  },
  async download(console, commit, name, destination, signal) {
    const repo = libretroThumbnailRepositories[console]
    if (!repo || !/^[a-f0-9]{40}$/i.test(commit) || basename(name) !== name || !/^[^/\\\x00-\x1f]{1,240}\.png$/i.test(name)) throw new EmulatorJSError('The artwork source returned an unsafe image path.')
    const url = `https://raw.githubusercontent.com/libretro-thumbnails/${repo}/${commit}/Named_Boxarts/${encodeURIComponent(name)}`
    const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(45_000)]), headers: { Accept: 'image/png', 'User-Agent': 'NOMAD-Retro-Artwork/1.0' }, redirect: 'error' })
    if (!response.ok) throw new EmulatorJSError(`Artwork download failed (HTTP ${response.status}).`)
    if (!/^image\/png(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) throw new EmulatorJSError('The artwork source did not return a PNG image.')
    const length = Number(response.headers.get('content-length') ?? 0)
    if (length > artworkLimit) throw new EmulatorJSError('The artwork image exceeds the 12 MiB safety limit.')
    if (!response.body) throw new EmulatorJSError('The artwork source returned an empty image.')
    let bytes = 0
    let prefix = Buffer.alloc(0)
    const guard = new Transform({ transform(chunk: Buffer, _encoding, callback) {
      bytes += chunk.length
      if (bytes > artworkLimit) return callback(new EmulatorJSError('The artwork image exceeds the 12 MiB safety limit.'))
      if (prefix.length < 8) prefix = Buffer.concat([prefix, chunk.subarray(0, 8 - prefix.length)])
      callback(null, chunk)
    } })
    try {
      await pipeline(Readable.fromWeb(response.body as import('node:stream/web').ReadableStream), guard, createWriteStream(destination, { flags: 'wx', mode: 0o600 }), { signal })
      if (bytes < 16 || !prefix.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) throw new EmulatorJSError('The artwork file is not a valid PNG image.')
    } catch (error) { await rm(destination, { force: true }); throw error }
  },
}

export class NativeEmulatorJS {
  private readonly current: string
  private changing: Promise<unknown> | null = null
  private operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
  private libraryScannedAt = 0
  private libraryArtworkCheckedAt = 0
  private libraryScanError: string | null = null
  private libraryDirectoryCache = new Map<string, { mtime: number; checked: number; entries: Dirent[] }>()
  private libraryScanRevision = 0
  private libraryScanSources = ''
  private libraryScanning: Promise<void> | null = null
  private libraryScanDiagnostics: ScanDiagnostics = { discovered: 0, skipped: 0, inaccessibleCount: 0, inaccessible: [] }
  private artworkJob: ArtworkJob | null = null
  private artworkAbort: AbortController | null = null
  private readonly libraryDb: Database.Database

  constructor(
    private readonly root = join(paths.data, 'emulatorjs'),
    private readonly release = emulatorJSArchive,
    private readonly download = doResumableDownload,
    private readonly extractor = process.platform === 'android' && process.env.PREFIX
      ? join(process.env.PREFIX, 'bin', 'bsdtar') : 'bsdtar',
    private readonly locations: StorageLike = storageLocations,
    libraryDatabasePath = paths.database,
    private readonly artworkProvider: ArtworkProvider = libretroArtworkProvider
  ) {
    this.current = join(root, 'current.json')
    mkdirSync(dirname(libraryDatabasePath), { recursive: true })
    this.libraryDb = new Database(libraryDatabasePath, { timeout: 5000 })
    this.libraryDb.pragma('journal_mode = WAL')
    this.libraryDb.exec(`CREATE TABLE IF NOT EXISTS emulatorjs_library_games (
      id TEXT PRIMARY KEY, location_id TEXT NOT NULL, relative_path TEXT NOT NULL, filename TEXT NOT NULL,
      title TEXT NOT NULL, console TEXT NOT NULL, core TEXT NOT NULL, extension TEXT NOT NULL,
      size_bytes INTEGER NOT NULL, mtime_ms INTEGER NOT NULL, artwork_path TEXT, artwork_source_url TEXT, favorite INTEGER NOT NULL DEFAULT 0,
      last_played_at INTEGER, available INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL,
      UNIQUE(location_id, relative_path)
    );
    CREATE INDEX IF NOT EXISTS emulatorjs_library_title_idx ON emulatorjs_library_games(title COLLATE NOCASE);
    CREATE INDEX IF NOT EXISTS emulatorjs_library_console_idx ON emulatorjs_library_games(console, available);
    CREATE INDEX IF NOT EXISTS emulatorjs_library_recent_idx ON emulatorjs_library_games(last_played_at DESC);
    CREATE INDEX IF NOT EXISTS emulatorjs_library_browse_idx ON emulatorjs_library_games(available, title COLLATE NOCASE, location_id, relative_path);
    CREATE INDEX IF NOT EXISTS emulatorjs_library_console_browse_idx ON emulatorjs_library_games(available, console, title COLLATE NOCASE, location_id, relative_path);
    CREATE INDEX IF NOT EXISTS emulatorjs_library_favorite_browse_idx ON emulatorjs_library_games(favorite, available, title COLLATE NOCASE, location_id, relative_path);
    CREATE INDEX IF NOT EXISTS emulatorjs_library_recent_browse_idx ON emulatorjs_library_games(available, COALESCE(last_played_at,-1) DESC, id DESC);
    CREATE TABLE IF NOT EXISTS emulatorjs_library_preferences (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL);`)
    const columns = this.libraryDb.pragma('table_info(emulatorjs_library_games)') as Array<{ name: string }>
    if (!columns.some((column) => column.name === 'artwork_source_url')) this.libraryDb.exec('ALTER TABLE emulatorjs_library_games ADD COLUMN artwork_source_url TEXT')
  }

  private readInstallation(): Installation | null {
    let record: Installation
    try { record = JSON.parse(readFileSync(this.current, 'utf8')) as Installation }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error }
    if (!record || record.version !== this.release.version || !releaseDirectory.test(record.directory) || record.archiveSha256 !== this.release.sha256) {
      throw new EmulatorJSError('The EmulatorJS installation record is invalid. Reinstall the verified release.')
    }
    const entry = lstatSync(join(this.root, record.directory, 'data', 'loader.js'), { throwIfNoEntry: false })
    return entry?.isFile() && !entry.isSymbolicLink() ? record : null
  }

  installation() { return this.readInstallation() }

  async info() {
    const install = this.installation()
    const fileSharing = await nativeCopyparty.status()
    const romDirectories = await this.locations.directories('roms')
    return {
      version: install?.version ?? null,
      availableVersion: this.release.version,
      sha256: this.release.sha256,
      releaseUrl: this.release.url,
      openUrl: install ? '/retro-gaming' : null,
      storagePath: romDirectories.map((directory) => directory.path).join(', '),
      fileSharingInstalled: fileSharing.installed,
      fileSharingStatus: fileSharing.status,
      operation: this.operation,
      dependency: await emulatorDependencyStatus(),
    }
  }

  provisionDependency() {
    return this.mutate(async () => {
      try {
        await provisionEmulatorDependency((phase) => {
          this.operation = { phase: `dependency ${phase}`, downloadedBytes: 0, totalBytes: 0 }
        })
        if (await emulatorDependencyStatus() !== 'ready') throw new Error('The bsdtar executable did not verify.')
      } catch (error) {
        throw new EmulatorJSError(error instanceof Error ? error.message : 'Dependency setup failed.')
      }
      this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
      return this.info()
    })
  }

  install(upload?: string) {
    return this.mutate(async () => {
      if (process.platform === 'android' && await emulatorDependencyStatus() !== 'ready') {
        throw new EmulatorJSError('Install the verified bsdtar dependency in Retro Gaming settings before continuing.')
      }
      await this.stage(upload)
      this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
      return this.info()
    })
  }

  private async stage(upload?: string) {
    await mkdir(this.root, { recursive: true, mode: 0o700 })
    const stage = await mkdtemp(join(this.root, 'stage-'))
    try {
      this.operation = { phase: upload ? 'checking imported archive' : 'downloading official runtime', downloadedBytes: 0, totalBytes: 0 }
      const archive = upload ?? await this.download({
        url: this.release.url,
        filepath: join(stage, 'emulatorjs.7z'),
        maxBytes: archiveLimit,
        sha256: this.release.sha256,
        timeout: 30_000,
        allowedMimeTypes: ['application/octet-stream', 'application/x-7z-compressed'],
        signal: AbortSignal.timeout(15 * 60_000),
        onProgress: ({ downloadedBytes, totalBytes }) => {
          this.operation = { phase: 'downloading official runtime', downloadedBytes, totalBytes }
        },
      })
      const info = await stat(archive)
      if (!info.isFile() || info.size <= 0 || info.size > archiveLimit) throw new EmulatorJSError('Choose the official EmulatorJS 7z archive up to 400 MiB.')
      if (await hashFile(archive) !== this.release.sha256) throw new EmulatorJSError(`Archive SHA-256 does not match official EmulatorJS ${this.release.version}.`)

      // Accept only the pinned upstream archive. Validate the complete inventory before extraction.
      let inventory: string[]
      try {
        const result = await execFile(this.extractor, ['-tf', archive], { maxBuffer: 4 * MiB, timeout: 120_000 })
        inventory = result.stdout.split(/\r?\n/).filter(Boolean)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          throw new EmulatorJSError('A 7z extractor is required. Install the Termux bsdtar package in Retro Gaming settings, then retry.')
        }
        throw new EmulatorJSError('The official EmulatorJS archive could not be read as a 7z file.')
      }
      if (inventory.length === 0 || inventory.length > maximumFiles || inventory.some((name) => {
        const normalized = name.replace(/\/$/, '')
        const segments = normalized.split('/')
        return name.startsWith('/') || name.includes('\\') || segments.some((part) => part === '.' || part === '..' || !segmentPattern.test(part))
      })) throw new EmulatorJSError('The EmulatorJS archive contains an unsafe or unexpected path.')

      this.operation = { phase: 'verifying release checksum and inventory', downloadedBytes: info.size, totalBytes: info.size }
      const tree = join(stage, 'release-tree')
      await mkdir(tree, { mode: 0o700 })
      this.operation = { phase: 'extracting local runtime', downloadedBytes: info.size, totalBytes: info.size }
      await execFile(this.extractor, ['-x', '-f', archive, '-C', tree, '--no-same-owner', '--no-same-permissions'], {
        maxBuffer: MiB, timeout: 10 * 60_000,
      }).catch((error) => {
        throw new EmulatorJSError(`The verified EmulatorJS archive could not be extracted${error instanceof Error ? `: ${error.message}` : ''}`)
      })

      let files = 0
      let expandedBytes = 0
      const visit = async (directory: string): Promise<void> => {
        for (const entry of await readdir(directory, { withFileTypes: true })) {
          files++
          if (files > maximumFiles) throw new EmulatorJSError('EmulatorJS contains too many files.')
          const path = join(directory, entry.name)
          const metadata = await lstat(path)
          if (metadata.isSymbolicLink() || (!metadata.isDirectory() && !metadata.isFile())) throw new EmulatorJSError('EmulatorJS contains an unsafe filesystem entry.')
          if (metadata.isDirectory()) await visit(path)
          else {
            expandedBytes += metadata.size
            if (expandedBytes > installedLimit) throw new EmulatorJSError('The EmulatorJS distribution exceeds the 550 MiB extraction limit.')
          }
        }
      }
      await visit(tree)

      const required = ['data/loader.js', 'data/emulator.min.js', 'data/emulator.min.css', 'data/cores/cores.json', 'LICENSE']
      for (const relativePath of required) {
        const metadata = await stat(join(tree, relativePath)).catch(() => null)
        if (!metadata?.isFile() || metadata.size === 0) throw new EmulatorJSError(`The EmulatorJS distribution is incomplete (${relativePath} missing).`)
      }
      await this.disableOnlineUpdateCheck(join(tree, 'data', 'emulator.min.js'))

      const directory = `release-${createHash('sha256').update(`${this.release.version}:${this.release.sha256}`).digest('hex').slice(0, 6)}`
      const pending = join(stage, 'current.json')
      const licenseDir = join(tree, 'data')
      await writeSmallFile(join(licenseDir, 'NOMAD-LICENSE-AND-VERSION.txt'), `EmulatorJS ${this.release.version}\nOfficial archive SHA-256: ${this.release.sha256}\nUpstream license and notices are in ../LICENSE and the bundled core metadata.\nThe Operation OFFGRID integration suppresses the upstream CDN version-check call in data/emulator.min.js.\n`)
      const record: Installation = { version: this.release.version, directory, archiveSha256: this.release.sha256 }
      await writeSmallFile(pending, `${JSON.stringify(record)}\n`)
      this.operation = { phase: 'activating verified runtime', downloadedBytes: info.size, totalBytes: info.size }
      const lock = new Database(join(this.root, 'install-lock.sqlite'), { timeout: 5000 })
      let previous: Installation | null
      try {
        previous = lock.transaction(() => {
          const active = this.readInstallation()
          const destination = join(this.root, directory)
          if (destination !== tree) {
            if (active?.directory === directory) requireRename(tree, join(stage, 'release-replaced'))
            else requireRename(tree, destination)
          }
          try { requireRename(pending, this.current) }
          catch (error) {
            if (active?.directory === directory) requireRename(join(stage, 'release-replaced'), tree)
            else if (destination !== tree) requireRename(destination, tree)
            throw error
          }
          return active
        }).immediate()
      } finally { lock.close() }
      if (previous && previous.directory !== directory) {
        await rm(join(this.root, previous.directory), { recursive: true, force: true }).catch((error) => {
          console.warn('Could not remove the inactive EmulatorJS runtime:', error instanceof Error ? error.message : error)
        })
      }
    } finally {
      await rm(stage, { recursive: true, force: true }).catch(() => undefined)
    }
    this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
  }

  private async disableOnlineUpdateCheck(path: string) {
    const file = await open(path, 'r+')
    try {
      const data = await file.readFile('utf8')
      const call = '&&this.checkForUpdates()'
      const count = data.split(call).length - 1
      if (count !== 1) throw new EmulatorJSError('The pinned EmulatorJS update-check hook changed; refusing an unreviewed patch.')
      await file.truncate(0)
      await file.write(data.replace(call, '&&void 0'), 0, 'utf8')
      await file.sync()
    } finally { await file.close() }
  }

  async remove() {
    return this.mutate(async () => {
      const active = this.readInstallation()
      this.operation = { phase: 'removing runtime', downloadedBytes: 0, totalBytes: 0 }
      if (active) {
        const lock = new Database(join(this.root, 'install-lock.sqlite'), { timeout: 5000 })
        try { lock.transaction(() => { const now = this.readInstallation(); if (now?.directory === active.directory) requireUnlink(this.current) }).immediate() }
        finally { lock.close() }
        await rm(join(this.root, active.directory), { recursive: true, force: true })
      }
      this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
      return this.info()
    })
  }

  async asset(directory: string, parts: string[]) {
    const active = this.installation()
    if (!active || active.directory !== directory || !parts.length || parts.some((part) => !segmentPattern.test(part) || part === '.' || part === '..')) return null
    const root = join(await realpath(this.root), directory)
    const file = join(root, ...parts)
    try {
      const canonical = await realpath(file)
      const metadata = await lstat(file)
      if (!inside(root, canonical) || !metadata.isFile() || metadata.isSymbolicLink()) return null
      return { file: canonical, size: metadata.size }
    } catch (error) { if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null; throw error }
  }

  // Listing never waits for filesystem discovery. Forced callers may explicitly
  // wait via waitForLibraryScan(), useful for maintenance and tests.
  async requestLibraryScan(force = false, snapshot?: Awaited<ReturnType<StorageLike['snapshot']>>) {
    const locations = snapshot ?? await this.locations.snapshot()
    const sources = JSON.stringify(locations.directories.filter((dir) => dir.category === 'roms')
      .map((dir) => JSON.stringify([dir.locationId, dir.path, dir.state])).sort())
    if (this.libraryScanning) return
    if (!force && sources === this.libraryScanSources && Date.now() - this.libraryScannedAt < 60_000) return
    this.libraryScanError = null
    // Schedule after the current request has returned its indexed page.
    const task = new Promise<void>((resolve) => setImmediate(resolve))
      .then(() => this.performLibraryScan(force))
      .then((changed) => { this.libraryScanSources = sources; if (changed) this.libraryScanRevision++; this.libraryScannedAt = Date.now() })
      .catch(() => { this.libraryScanError = 'ROM scan failed. Check storage access and retry.'; this.libraryScannedAt = Date.now() })
      .finally(() => { if (this.libraryScanning === task) this.libraryScanning = null })
    this.libraryScanning = task
  }

  async waitForLibraryScan() { await this.libraryScanning }

  private async performLibraryScan(force = false) {
    if (force) this.libraryDirectoryCache.clear()
    let changed = false
    const directoryCache = this.libraryDirectoryCache
    const cacheLifetime = 300_000
    const refreshArtwork = force || Date.now() - this.libraryArtworkCheckedAt >= cacheLifetime
    const snapshot = await this.locations.snapshot()
    const roots = snapshot.directories.filter((directory) => directory.category === 'roms')
    const diagnostics: ScanDiagnostics = { discovered: 0, skipped: 0, inaccessibleCount: 0, inaccessible: [] }
    const reportInaccessible = (path: string, reason: string) => {
      diagnostics.inaccessibleCount++
      if (diagnostics.inaccessible.length < 20) diagnostics.inaccessible.push({ path, reason })
    }
    const upsert = this.libraryDb.prepare(`INSERT INTO emulatorjs_library_games
      (id, location_id, relative_path, filename, title, console, core, extension, size_bytes, mtime_ms, artwork_path, artwork_source_url, available, updated_at)
      VALUES (@id,@locationId,@path,@name,@title,@console,@core,@extension,@size,@mtime,@artworkPath,NULL,1,@now)
      ON CONFLICT(id) DO UPDATE SET filename=excluded.filename, title=excluded.title, console=excluded.console,
      core=excluded.core, extension=excluded.extension, size_bytes=excluded.size_bytes, mtime_ms=excluded.mtime_ms,
      artwork_path=COALESCE(artwork_path,excluded.artwork_path), available=1, updated_at=excluded.updated_at
      WHERE size_bytes != excluded.size_bytes OR mtime_ms != excluded.mtime_ms OR title != excluded.title OR core != excluded.core OR (artwork_path IS NULL AND excluded.artwork_path IS NOT NULL) OR available = 0`)
    this.libraryDb.exec('CREATE TEMP TABLE IF NOT EXISTS emulatorjs_library_scan_seen (id TEXT PRIMARY KEY) WITHOUT ROWID')
    const seen = this.libraryDb.prepare('INSERT OR IGNORE INTO emulatorjs_library_scan_seen(id) VALUES(?)')
    const transaction = this.libraryDb.transaction((items: Array<Record<string, unknown>>) => { for (const item of items) { if (!item.unchanged && upsert.run(item).changes) changed = true; seen.run(item.id) } })
    const titleFor = (filename: string) => basename(filename, extname(filename)).replace(/[._]+/g, ' ').replace(/\s*[[(](?:USA|Europe|Japan|World|Rev(?:ision)?\s*[A-Z0-9]*|En|Fr|De|Es|It|Pt|Beta|Proto)[^\])]*[\])]/gi, '').replace(/\s+/g, ' ').trim() || filename
    const consoleFor = (path: string, extension: string) => {
      const segments = path.split('/').slice(0, -1).map((part) => part.toLowerCase())
      const joined = segments.join(' ')
      if (/\b(snes|super nintendo|super famicom)\b/.test(joined)) return 'snes'
      if (/\b(sega genesis|genesis|sega mega drive|mega drive|megadrive|sega master system|master system)\b/.test(joined)) return 'segaMD'
      if (/\b(gba|game boy advance)\b/.test(joined)) return 'gba'
      if (/\b(gbc|game boy color|game boy colour)\b/.test(joined)) return 'gbc'
      if (/\b(game boy|gb)\b/.test(joined)) return 'gb'
      if (/\b(nes|nintendo entertainment system|famicom)\b/.test(joined)) return 'nes'
      const ext = extension.toLowerCase().replace(/^\./, '')
      if (['sfc','smc','swc','fig','bs','st'].includes(ext)) return 'snes'
      if (ext === 'gba') return 'gba'
      if (['gb','gbc','dmg'].includes(ext)) return ext === 'gbc' ? 'gbc' : 'gb'
      return coreForExtension(extension) === 'segaMD' ? 'segaMD' : 'nes'
    }
    const directoryEntries = new Map<string, Promise<Set<string>>>()
    const filesIn = (folder: string) => {
      let entries = directoryEntries.get(folder)
      if (!entries) {
        entries = readdir(folder, { withFileTypes: true })
          .then((items) => new Set(items.filter((item) => item.isFile() && !item.isSymbolicLink()).map((item) => item.name)))
          .catch(() => new Set<string>())
        directoryEntries.set(folder, entries)
      }
      return entries
    }
    const artworkFor = async (sourceRoot: string, folder: string, filename: string, console: string) => {
      const stem = basename(filename, extname(filename))
      const extensions = ['png', 'jpg', 'jpeg', 'webp']
      const folderNames: Record<string, string[]> = { nes: ['nes', 'NES', 'Famicom'], snes: ['snes', 'SNES', 'Super Nintendo'], segaMD: ['genesis', 'Genesis', 'Mega Drive'], gb: ['gb', 'GB', 'Game Boy'], gbc: ['gbc', 'GBC', 'Game Boy Color'], gba: ['gba', 'GBA', 'Game Boy Advance'] }
      const artworkFolders = folderNames[console] ?? [console]
      const candidates = [...extensions.flatMap((extension) => [`${stem}.${extension}`, `${stem}.${extension.toUpperCase()}`]), 'cover.png', 'cover.jpg', 'cover.webp', ...extensions.flatMap((extension) => [`artwork/${stem}.${extension}`, `covers/${stem}.${extension}`, ...artworkFolders.flatMap((folderName) => [`artwork/${folderName}/${stem}.${extension}`, `covers/${folderName}/${stem}.${extension}`])])]
      const paths = candidates.map((candidate) => candidate.startsWith('artwork/') || candidate.startsWith('covers/') ? join(sourceRoot, candidate) : join(folder, candidate))
      const folders = [...new Set(paths.map(dirname))]
      const contents = await Promise.all(folders.map(filesIn))
      const names = new Map(folders.map((name, index) => [name, contents[index]]))
      for (const path of paths) {
        if (!names.get(dirname(path))?.has(basename(path))) continue
        try {
          const canonical = await realpath(path)
          if (inside(sourceRoot, canonical)) return relative(sourceRoot, canonical).split(sep).join('/')
        } catch { /* no sidecar */ }
      }
      return null
    }
    for (const source of roots) {
      if (source.state !== 'available') {
        changed = Boolean(this.libraryDb.prepare('UPDATE emulatorjs_library_games SET available=0 WHERE location_id=? AND available=1').run(source.locationId).changes) || changed
        reportInaccessible(source.path, 'Storage is unavailable or cannot be read. Check Android storage access and reconnect the volume if needed.')
        continue
      }
      const root = await realpath(source.path).catch(() => null)
      if (!root) { changed = Boolean(this.libraryDb.prepare('UPDATE emulatorjs_library_games SET available=0 WHERE location_id=? AND available=1').run(source.locationId).changes) || changed; reportInaccessible(source.path, 'Configured ROM directory is missing or inaccessible. Check Settings → Storage and the Termux storage grant.'); continue }
      this.libraryDb.exec('DELETE FROM emulatorjs_library_scan_seen')
      const existing = new Map((this.libraryDb.prepare('SELECT relative_path,size_bytes,mtime_ms,available,artwork_path FROM emulatorjs_library_games WHERE location_id=?').all(source.locationId) as Array<{ relative_path: string; size_bytes: number; mtime_ms: number; available: number; artwork_path: string | null }>).map((row) => [row.relative_path, row]))
      let batch: Array<Record<string, unknown>> = []
      let complete = true
      const walk = async (folder: string, rel: string): Promise<void> => {
        let entries
        let directoryChanged = true
        try {
          const info = await lstat(folder)
          if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Directory is no longer a regular directory')
          const cached = directoryCache.get(folder)
          if (cached && cached.mtime === info.mtimeMs && Date.now() - cached.checked < cacheLifetime) { entries = cached.entries; directoryChanged = false }
          else {
            entries = await readdir(folder, { withFileTypes: true })
            if (directoryCache.size >= 2048) directoryCache.delete(directoryCache.keys().next().value!)
            directoryCache.set(folder, { mtime: info.mtimeMs, checked: Date.now(), entries })
          }
        }
        catch (error) {
          complete = false
          reportInaccessible(folder, `Could not read directory (${(error as NodeJS.ErrnoException).code ?? 'I/O error'}). Check Android storage access and directory permissions.`)
          return
        }
        for (const entry of entries) {
          if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
          if (!entry.isDirectory() && (!entry.isFile() || !coreForExtension(extname(entry.name)))) {
            if (entry.isFile()) diagnostics.skipped++
            continue
          }
          const path = join(folder, entry.name)
          const metadata = await lstat(path).catch((error) => {
            complete = false
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') reportInaccessible(path, `Could not inspect entry (${(error as NodeJS.ErrnoException).code ?? 'I/O error'}).`)
            return null
          })
          if (!metadata || metadata.isSymbolicLink()) continue
          const relativePath = rel ? `${rel}/${entry.name}` : entry.name
          if (metadata.isDirectory()) await walk(path, relativePath)
          else if (metadata.isFile() && metadata.size > 0 && coreForExtension(extname(entry.name))) {
            diagnostics.discovered++
            const console = consoleFor(relativePath, extname(entry.name))
            const core = console === 'snes' ? 'snes' : console === 'gba' ? 'gba' : console.startsWith('gb') ? 'gb' : console === 'segaMD' ? 'segaMD' : coreForExtension(extname(entry.name))!
            const previous = existing.get(relativePath)
            const unchanged = Boolean(previous && previous.available && previous.size_bytes === metadata.size && previous.mtime_ms === Math.trunc(metadata.mtimeMs))
            const art = unchanged && (previous?.artwork_path || (!refreshArtwork && !directoryChanged)) ? null : await artworkFor(root, folder, entry.name, console)
            batch.push({ unchanged: unchanged && !force && !art, id: createHash('sha256').update(`${source.locationId}\0${relativePath}`).digest('hex'), locationId: source.locationId, path: relativePath, name: entry.name, title: titleFor(entry.name), console, core, extension: extname(entry.name).slice(1).toUpperCase(), size: metadata.size, mtime: Math.trunc(metadata.mtimeMs), artworkPath: art, now: Date.now() })
            if (batch.length >= 250) { transaction(batch); batch = [] }
          } else if (metadata.isFile()) diagnostics.skipped++
        }
      }
      await walk(root, '')
      if (batch.length) transaction(batch)
      if (complete) changed = Boolean(this.libraryDb.prepare('UPDATE emulatorjs_library_games SET available=0 WHERE location_id=? AND available=1 AND id NOT IN (SELECT id FROM emulatorjs_library_scan_seen)').run(source.locationId).changes) || changed
    }
    this.libraryScanDiagnostics = diagnostics
    if (refreshArtwork) this.libraryArtworkCheckedAt = Date.now()
    return changed
  }

  async library(query: LibraryQuery = {}, forceRescan = false) {
    const locations = await this.locations.snapshot()
    const romRoots = locations.directories.filter((dir) => dir.category === 'roms')
    await this.requestLibraryScan(forceRescan, locations)
    if (forceRescan) await this.waitForLibraryScan()
    const where: string[] = [assignedLocationSql, 'available = 1']
    const args: Record<string, unknown> = { assignedLocations: assignedLocations(romRoots.map((dir) => dir.locationId)) }
    if (query.view === 'favorites') where.push('favorite = 1')
    if (query.view === 'recent') where.push('last_played_at IS NOT NULL')
    if (query.console && query.console !== 'all') { where.push('console = @console'); args.console = query.console }
    if (query.locationId) { where.push('location_id = @locationId'); args.locationId = query.locationId }
    if (query.search?.trim()) { where.push("title LIKE @search ESCAPE '\\'"); args.search = `%${query.search.trim().replace(/[\\%_]/g, '\\$&')}%` }
    const clause = `WHERE ${where.join(' AND ')}`
    const recent = query.sort === 'recent' || query.view === 'recent'
    const sort = recent ? 'COALESCE(last_played_at,-1) DESC, id DESC' : 'title COLLATE NOCASE, location_id, relative_path'
    const pageWhere: string[] = []
    const pageArgs = { ...args }
    if (query.cursor && query.cursor.length <= 4096) {
      try {
        const cursor = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8')) as unknown[]
        if (recent && cursor.length === 2 && typeof cursor[0] === 'number' && typeof cursor[1] === 'string') {
          pageWhere.push('(COALESCE(last_played_at,-1),id) < (@cursorTime,@cursorId)')
          Object.assign(pageArgs, { cursorTime: cursor[0], cursorId: cursor[1] })
        } else if (!recent && cursor.length === 3 && cursor.every((v) => typeof v === 'string')) {
          pageWhere.push('(title COLLATE NOCASE,location_id,relative_path) > (@cursorTitle,@cursorLocation,@cursorPath)')
          Object.assign(pageArgs, { cursorTitle: cursor[0], cursorLocation: cursor[1], cursorPath: cursor[2] })
        }
      } catch { /* invalid cursors fall back to the first page */ }
    }
    const offset = query.cursor ? 0 : Math.max(0, Math.trunc(query.offset ?? 0))
    const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 48)))
    const pageClause = pageWhere.length ? `${clause} AND ${pageWhere.join(' AND ')}` : clause
    const rows = this.libraryDb.prepare(`SELECT * FROM emulatorjs_library_games ${pageClause} ORDER BY ${sort} LIMIT @limit OFFSET @offset`).all({ ...pageArgs, limit: limit + 1, offset }) as LibraryRow[]
    const hasMore = rows.length > limit
    const items = rows.slice(0, limit)
    const last = items.at(-1)
    const nextCursor = hasMore && last ? Buffer.from(JSON.stringify(recent
      ? [last.last_played_at ?? -1, last.id] : [last.title, last.location_id, last.relative_path])).toString('base64url') : null
    const total = (this.libraryDb.prepare(`SELECT COUNT(*) AS total FROM emulatorjs_library_games ${clause}`).get(args) as { total: number }).total
    const categories = this.libraryDb.prepare(`SELECT console, COUNT(*) AS count FROM emulatorjs_library_games WHERE available = 1 AND ${assignedLocationSql} GROUP BY console ORDER BY console`).all({ assignedLocations: args.assignedLocations }) as Array<{ console: string; count: number }>
    const rootLabels = new Map(romRoots.map((dir) => [dir.locationId, dir.externalVolumeChild ? 'ROMs · microSD Card' : dir.label]))
    const libraryLocations = [
      ...locations.locations.filter((loc) => romRoots.some((dir) => dir.source !== 'explicit-directory' && dir.volumeId === loc.id)),
      ...romRoots.filter((dir) => dir.source === 'explicit-directory').map((dir) => {
        const volume = locations.locations.find((loc) => loc.id === dir.volumeId)
        return { id: dir.locationId, label: rootLabels.get(dir.locationId) ?? dir.label, path: dir.path, kind: 'removable-rom-folder', state: dir.state, readOnly: dir.readOnly, totalBytes: null, usedBytes: null, availableBytes: dir.availableBytes, filesystem: volume?.filesystem ?? 'Removable storage' }
      }),
    ]
    return { games: items.map((row) => ({ id: row.id, path: row.relative_path, name: row.filename, title: row.title, size: row.size_bytes, core: row.core, console: row.console, extension: row.extension, locationId: row.location_id, locationLabel: locations.locations.find((loc) => loc.id === row.location_id)?.label ?? rootLabels.get(row.location_id) ?? row.location_id, artworkPath: row.artwork_path, artworkSourceUrl: row.artwork_source_url, favorite: Boolean(row.favorite), lastPlayedAt: row.last_played_at, available: Boolean(row.available) })),
      total, offset, limit, nextCursor, categories, locations: libraryLocations, preferences: this.preferences(),
      scan: { ...this.libraryScanDiagnostics, running: Boolean(this.libraryScanning), revision: this.libraryScanRevision, error: this.libraryScanError } }
  }

  private preferences() {
    const value = this.libraryDb.prepare('SELECT value FROM emulatorjs_library_preferences WHERE id = 1').get() as { value?: string } | undefined
    try { return value?.value ? JSON.parse(value.value) as Record<string, unknown> : {} } catch { return {} }
  }

  setPreferences(input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new EmulatorJSError('Invalid library preferences.')
    const value = input as Record<string, unknown>
    const safe = { view: value.view === 'list' ? 'list' : 'grid', sort: value.sort === 'recent' ? 'recent' : 'title', locationId: typeof value.locationId === 'string' && value.locationId.length < 100 ? value.locationId : '' }
    this.libraryDb.prepare('INSERT INTO emulatorjs_library_preferences(id,value) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value').run(JSON.stringify(safe))
    return safe
  }

  async setFavorite(id: string, favorite: boolean) {
    if (!/^[a-f0-9]{64}$/.test(id)) return false
    return this.libraryDb.prepare('UPDATE emulatorjs_library_games SET favorite=? WHERE id=?').run(favorite ? 1 : 0, id).changes > 0
  }

  async markPlayed(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) return null
    const row = this.libraryDb.prepare('SELECT * FROM emulatorjs_library_games WHERE id=? AND available=1').get(id) as Record<string, unknown> | undefined
    if (!row) return null
    this.libraryDb.prepare('UPDATE emulatorjs_library_games SET last_played_at=? WHERE id=?').run(Date.now(), id)
    return { path: row.relative_path as string, core: row.core as string, locationId: row.location_id as string }
  }

  markPlayedPath(path: string, locationId: string) {
    if (path.length > 2048 || locationId.length > 100) return false
    return this.libraryDb.prepare('UPDATE emulatorjs_library_games SET last_played_at=? WHERE relative_path=? AND location_id=? AND available=1').run(Date.now(), path, locationId).changes > 0
  }

  async artworkFile(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) return null
    const row = this.libraryDb.prepare('SELECT artwork_path, location_id FROM emulatorjs_library_games WHERE id=? AND available=1').get(id) as { artwork_path: string | null; location_id: string } | undefined
    if (!row?.artwork_path) return null
    const source = await this.libraryRomDirectories().then((directories) => directories.find((directory) => directory.locationId === row.location_id))
    if (!source || row.artwork_path.split('/').some((part) => !part || part === '.' || part === '..' || !romSegmentPattern.test(part))) return null
    const root = await realpath(source.path).catch(() => null)
    if (!root) return null
    const candidate = join(root, ...row.artwork_path.split('/'))
    try { const canonical = await realpath(candidate); const info = await lstat(candidate); if (!inside(root, canonical) || !info.isFile() || info.isSymbolicLink() || !/\.(png|jpe?g|webp)$/i.test(candidate)) return null; return { file: canonical, type: extname(candidate).toLowerCase(), etag: `W/"${createHash('sha256').update(`${id}:${canonical}:${info.size}:${info.mtimeMs}`).digest('hex')}"` } } catch { return null }
  }

  artworkDownloadStatus() { return this.artworkJob ? structuredClone(this.artworkJob) : null }

  async startArtworkDownload(input: ArtworkDownloadRequest) {
    if (this.artworkJob && ['running', 'cancelling'].includes(this.artworkJob.state)) throw new EmulatorJSError('An artwork download is already running.')
    if (!['all', 'console', 'game', 'retry'].includes(input.scope)) throw new EmulatorJSError('Choose all games, a console, an individual game, or retry failed downloads.')
    if (input.scope === 'console' && !Object.hasOwn(libretroThumbnailRepositories, input.console ?? '')) throw new EmulatorJSError('Choose a supported console for artwork downloads.')
    if (input.scope === 'game' && !/^[a-f0-9]{64}$/.test(input.gameId ?? '')) throw new EmulatorJSError('Choose a valid game for artwork download.')
    const previousFailures = input.scope === 'retry' ? this.artworkJob?.failedGameIds ?? [] : []
    if (input.scope === 'retry' && !previousFailures.length) throw new EmulatorJSError('There are no failed artwork downloads to retry.')
    await this.requestLibraryScan()
    await this.waitForLibraryScan()
    const roots = await this.libraryRomDirectories()
    let rows = this.libraryDb.prepare(`SELECT id,relative_path,filename,title,console,location_id,artwork_path FROM emulatorjs_library_games WHERE available=1 AND ${assignedLocationSql} ORDER BY console,title COLLATE NOCASE`)
      .all({ assignedLocations: assignedLocations(roots.map((dir) => dir.locationId)) }) as LibraryRow[]
    if (input.scope === 'console') rows = rows.filter((row) => row.console === input.console)
    if (input.scope === 'game') rows = rows.filter((row) => row.id === input.gameId)
    if (input.scope === 'retry') rows = rows.filter((row) => previousFailures.includes(row.id))
    if (input.scope === 'game' && !rows.length) throw new EmulatorJSError('This game is no longer available in its configured storage location.')
    const job: ArtworkJob = {
      id: randomUUID(), state: 'running', scope: input.scope, console: input.console ?? null, replace: input.replace === true,
      total: rows.length, processed: 0, matched: 0, unmatched: 0, skipped: 0, failed: 0,
      currentTitle: null, failedGameIds: [], unmatchedGames: [], matchesByStrategy: {}, unmatchedReasons: {}, error: null,
    }
    this.artworkJob = job
    const abort = new AbortController()
    this.artworkAbort = abort
    void this.runArtworkDownload(job, rows, abort.signal).catch((error) => {
      job.state = abort.signal.aborted ? 'cancelled' : 'failed'
      job.error = abort.signal.aborted ? null : error instanceof Error ? error.message : 'Artwork download failed.'
    }).finally(() => { if (this.artworkAbort === abort) this.artworkAbort = null; job.currentTitle = null })
    return structuredClone(job)
  }

  cancelArtworkDownload() {
    if (!this.artworkJob || !['running', 'cancelling'].includes(this.artworkJob.state) || !this.artworkAbort) return false
    this.artworkJob.state = 'cancelling'
    this.artworkAbort.abort(new Error('Artwork download cancelled by user.'))
    return true
  }

  private async runArtworkDownload(job: ArtworkJob, rows: LibraryRow[], signal: AbortSignal) {
    const locations = await this.libraryRomDirectories()
    const indexes = new Map<string, Promise<ArtworkIndex>>()
    const outcomes = async (row: LibraryRow): Promise<'matched' | 'unmatched' | 'skipped'> => {
      if (signal.aborted) throw signal.reason
      if (!job.replace && row.artwork_path && await this.artworkFile(row.id)) return 'skipped'
      const source = locations.find((directory) => directory.locationId === row.location_id)
      if (!source || source.state !== 'available') throw new EmulatorJSError(`${row.title}: its ROM storage is unavailable. No internal-storage fallback was used.`)
      const root = await realpath(source.path).catch(() => null)
      if (!root) throw new EmulatorJSError(`${row.title}: its ROM storage is unavailable.`)
      const relativeParts = row.relative_path.split('/')
      if (relativeParts.some((part) => !romSegmentPattern.test(part) || part === '.' || part === '..')) throw new EmulatorJSError(`${row.title}: the ROM path is invalid.`)
      const romPath = join(root, ...relativeParts)
      const folder = await realpath(dirname(romPath)).catch(() => null)
      if (!folder || !inside(root, folder)) throw new EmulatorJSError(`${row.title}: the ROM directory is unavailable or escapes its configured storage.`)
      const romInfo = await lstat(romPath).catch(() => null)
      if (!romInfo?.isFile() || romInfo.isSymbolicLink()) throw new EmulatorJSError(`${row.title}: the ROM file is no longer available.`)
      await access(folder, constants.W_OK).catch(() => { throw new EmulatorJSError(`${source.label} is read-only or Termux cannot write beside this ROM. Change its storage permissions; artwork was not saved internally.`) })
      let indexTask = indexes.get(row.console)
      if (!indexTask) { indexTask = this.artworkProvider.index(row.console, signal); indexes.set(row.console, indexTask) }
      const index = await indexTask
        const romRegions = await detectLibretroRomRegions(romPath, row.console)
        const resolution = analyzeLibretroArtwork(row.filename, index.files, romRegions)
      const match = resolution.file
      if (!match) {
        const reason = resolution.reason ?? 'no-candidate'
        job.unmatchedReasons[reason] = (job.unmatchedReasons[reason] ?? 0) + 1
        job.unmatchedGames.push({ id: row.id, title: row.title, console: row.console, reason, candidates: resolution.candidates })
        return 'unmatched'
      }
      const stem = basename(row.relative_path, extname(row.relative_path))
      const target = join(folder, `${stem}.png`)
      const existing = await lstat(target).catch(() => null)
      if (existing && (!existing.isFile() || existing.isSymbolicLink())) throw new EmulatorJSError(`${row.title}: the artwork destination is not a regular file.`)
      if (existing && !job.replace) return 'skipped'
      const temporary = join(folder, `.nomad-artwork-${randomUUID()}.tmp`)
      try {
        await this.artworkProvider.download(row.console, index.commit, match, temporary, signal)
        if (signal.aborted) throw signal.reason
        await rename(temporary, target)
        const artworkPath = relative(root, target).split(sep).join('/')
        const repo = libretroThumbnailRepositories[row.console]
        const sourceUrl = `https://github.com/libretro-thumbnails/${repo}/blob/${index.commit}/Named_Boxarts/${encodeURIComponent(match)}`
        this.libraryDb.prepare('UPDATE emulatorjs_library_games SET artwork_path=?,artwork_source_url=?,updated_at=? WHERE id=? AND available=1').run(artworkPath, sourceUrl, Date.now(), row.id)
        if (resolution.strategy) job.matchesByStrategy[resolution.strategy] = (job.matchesByStrategy[resolution.strategy] ?? 0) + 1
        return 'matched'
      } catch (error) { await rm(temporary, { force: true }); throw error }
    }
    let cursor = 0
    const worker = async () => {
      while (!signal.aborted) {
        const row = rows[cursor++]
        if (!row) return
        job.currentTitle = row.title
        try {
          const result = await outcomes(row)
          job[result]++
        } catch (error) {
          if (signal.aborted) return
          job.failed++
          job.failedGameIds.push(row.id)
          if (!job.error) job.error = error instanceof Error ? error.message : 'Artwork download failed.'
        } finally { job.processed++ }
      }
    }
    await Promise.all(Array.from({ length: Math.min(artworkConcurrency, rows.length) }, worker))
    job.currentTitle = null
    job.state = signal.aborted ? 'cancelled' : job.failed && job.matched === 0 ? 'failed' : 'complete'
  }

  async artworkCandidates(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw new EmulatorJSError('Choose a valid game from the library.')
    const row = this.libraryDb.prepare('SELECT id,filename,title,console,location_id,relative_path,available FROM emulatorjs_library_games WHERE id=?').get(id) as Pick<LibraryRow, 'id' | 'filename' | 'title' | 'console' | 'location_id' | 'relative_path' | 'available'> | undefined
    if (!row || !row.available) throw new EmulatorJSError('This game is not available in its configured storage location.')
    const index = await this.artworkProvider.index(row.console, new AbortController().signal)
    const rom = await this.romFile(row.relative_path, row.location_id)
    const regions = rom ? await detectLibretroRomRegions(rom.file, row.console) : []
    return { id: row.id, title: row.title, console: row.console, automatic: analyzeLibretroArtwork(row.filename, index.files, regions), candidates: manualArtworkCandidates(row.filename, index.files, regions) }
  }

  async selectArtwork(id: string, filename: string, replace = false) {
    const options = await this.artworkCandidates(id)
    const candidate = options.candidates.find((item) => item.file === filename)
    if (!candidate || basename(filename) !== filename) throw new EmulatorJSError('Choose a candidate from this game’s own-console artwork index.')
    const row = this.libraryDb.prepare('SELECT relative_path,location_id,console FROM emulatorjs_library_games WHERE id=? AND available=1').get(id) as { relative_path: string; location_id: string; console: string } | undefined
    if (!row) throw new EmulatorJSError('This game is no longer available in its configured storage location.')
    const locations = await this.libraryRomDirectories()
    const source = locations.find((directory) => directory.locationId === row.location_id)
    if (!source || source.state !== 'available') throw new EmulatorJSError('This game’s storage is unavailable. The artwork was not saved elsewhere.')
    const root = await realpath(source.path).catch(() => null)
    if (!root) throw new EmulatorJSError('This game’s storage is unavailable. The artwork was not saved elsewhere.')
    const parts = row.relative_path.split('/')
    if (parts.some((part) => !romSegmentPattern.test(part) || part === '.' || part === '..')) throw new EmulatorJSError('The game path is invalid.')
    const romPath = join(root, ...parts)
    const folder = await realpath(dirname(romPath)).catch(() => null)
    if (!folder || !inside(root, folder)) throw new EmulatorJSError('The ROM directory escapes its configured storage.')
    await access(folder, constants.W_OK).catch(() => { throw new EmulatorJSError(`${source.label} is read-only or Termux cannot write beside this ROM. Artwork was not saved internally.`) })
    const target = join(folder, `${basename(row.relative_path, extname(row.relative_path))}.png`)
    const existing = await lstat(target).catch(() => null)
    if (existing && (!existing.isFile() || existing.isSymbolicLink())) throw new EmulatorJSError('The artwork destination is not a regular file.')
    if (existing && !replace) throw new EmulatorJSError('Artwork already exists for this game. Confirm replacement before choosing another cover.')
    const index = await this.artworkProvider.index(row.console, new AbortController().signal)
    const temporary = join(folder, `.nomad-artwork-${randomUUID()}.tmp`)
    try {
      await this.artworkProvider.download(row.console, index.commit, filename, temporary, new AbortController().signal)
      await rename(temporary, target)
      const artworkPath = relative(root, target).split(sep).join('/')
      const repo = libretroThumbnailRepositories[row.console]
      const sourceUrl = `https://github.com/libretro-thumbnails/${repo}/blob/${index.commit}/Named_Boxarts/${encodeURIComponent(filename)}`
      this.libraryDb.prepare('UPDATE emulatorjs_library_games SET artwork_path=?,artwork_source_url=?,updated_at=? WHERE id=? AND available=1').run(artworkPath, sourceUrl, Date.now(), id)
      return { artworkPath, sourceUrl, filename }
    } catch (error) { await rm(temporary, { force: true }); throw error }
  }

  async romFile(relativePath: string, locationId = 'internal-shared') {
    if (!relativePath || relativePath.includes('\0') || relativePath.includes('\\') || isAbsolute(relativePath)) return null
    const parts = relativePath.split('/')
    if (parts.some((part) => !romSegmentPattern.test(part) || part === '.' || part === '..')) return null
    const source = await this.libraryRomDirectories().then((directories) => directories.find((directory) => directory.locationId === locationId))
    if (!source) return null
    const root = await realpath(source.path).catch(() => null)
    if (!root) return null
    const file = join(root, ...parts)
    try {
      const canonical = await realpath(file)
      const metadata = await lstat(file)
      if (!inside(root, canonical) || !metadata.isFile() || metadata.isSymbolicLink() || metadata.size === 0 || !coreForExtension(extname(file))) return null
      return { file: canonical, size: metadata.size, name: basename(file) }
    } catch (error) { if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null; throw error }
  }

  private async libraryRomDirectories() {
    const snapshot = await this.locations.snapshot()
    return snapshot.directories.filter((directory) => directory.category === 'roms')
  }

  async roms(): Promise<Rom[]> {
    return (await this.library({ limit: 100 })).games
  }

  private async mutate<T>(operation: () => Promise<T>): Promise<T> {
    if (this.changing) throw new EmulatorJSError('An EmulatorJS operation is already in progress.')
    const task = operation()
    this.changing = task
    try { return await task } finally {
      if (this.changing === task) this.changing = null
      if (this.operation.phase !== 'idle') this.operation = { phase: 'idle', downloadedBytes: 0, totalBytes: 0 }
    }
  }
}

async function writeSmallFile(path: string, contents: string) {
  const file = await open(path, 'w', 0o600)
  try { await file.writeFile(contents); await file.sync() } finally { await file.close() }
}

function requireRename(from: string, to: string) {
  renameSync(from, to)
}

function requireUnlink(path: string) {
  unlinkSync(path)
}

export const nativeEmulatorJS = new NativeEmulatorJS()
