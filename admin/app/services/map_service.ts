import { paths } from '#config/runtime'
import Database from 'better-sqlite3'
import { lstatSync, renameSync } from 'node:fs'
import { copyFile, cp, mkdtemp, readFile, readdir, rename, rm, stat, statfs } from 'node:fs/promises'
import { layers, namedFlavor } from '@protomaps/basemaps'
import app from '@adonisjs/core/services/app'
import type { StyleSpecification } from 'maplibre-gl'
import type { MapArchive } from '../../types/maps.js'
import type { DownloadRemoteSuccessCallback } from '../../types/files.js'
import { doResumableDownloadWithRetry } from '../utils/downloads.js'
import { extract } from 'tar'
import {
  listDirectoryContents,
  getFileStatsIfExists,
  deleteFileIfExists,
  getFile,
  ensureDirectoryExists,
} from '../utils/fs.js'
import { basename, join, resolve, sep } from 'path'
import { RunDownloadJob } from '#jobs/run_download_job'
import logger from '@adonisjs/core/services/logger'
import { assertNotPrivateUrl } from '#validators/common'
import InstalledResource from '#models/installed_resource'
import { CollectionManifestService } from './collection_manifest_service.js'
import { inspectVectorPmtiles } from '../utils/pmtiles.js'
import type { CollectionWithStatus, MapsSpec } from '../../types/collections.js'

const PROTOMAPS_BUILDS_METADATA_URL = 'https://build-metadata.protomaps.dev/builds.json'
const PROTOMAPS_BUILD_BASE_URL = 'https://build.protomaps.com'

export interface ProtomapsBuildInfo {
  url: string
  date: string
  size: number
  key: string
}

const BASE_ASSETS_MIME_TYPES = [
  'application/gzip',
  'application/x-gzip',
  'application/octet-stream',
]

const PMTILES_ATTRIBUTION =
  '<a href="https://github.com/protomaps/basemaps">Protomaps</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const PROTOMAPS_FONTS = ['Noto Sans Regular', 'Noto Sans Medium', 'Noto Sans Italic', 'Noto Sans Devanagari Regular v1']
const GLYPH_RANGES = Array.from({ length: 256 }, (_, i) => `${i * 256}-${i * 256 + 255}.pbf`)
const PROTOMAPS_NOTICE_FILES = new Set(['README.md', 'fonts/OFL.txt'])
const PMTILES_MIME_TYPES = ['application/vnd.pmtiles', 'application/octet-stream']

function validateMapArchiveName(name: string) {
  if (!name.endsWith('.pmtiles') || Buffer.byteLength(name) > 255 ||
    name.startsWith('.') || name !== name.trim() || /[\\/\x00-\x1f]/.test(name)) {
    throw new Error('Invalid PMTiles filename')
  }
  return name
}

function mapArchiveNameFromUrl(url: string) {
  return validateMapArchiveName(decodeURIComponent(basename(new URL(url).pathname)))
}

interface IMapService {
  downloadRemoteSuccessCallback: DownloadRemoteSuccessCallback
}

export class MapService implements IMapService {
  private readonly mapStoragePath = paths.maps
  private readonly baseStylesFile = 'nomad-base-styles.json'
  private readonly basemapsAssetsDir = 'basemaps-assets'
  private readonly baseAssetsTarFile = 'base-assets.tar.gz'
  private readonly baseDirPath = this.mapStoragePath
  private baseAssetsExistCache: boolean | null = null

  async listRegions() {
    const directory = join(this.baseDirPath, 'pmtiles')
    await ensureDirectoryExists(directory)
    const files: MapArchive[] = []
    for (const entry of await listDirectoryContents(directory)) {
      if (entry.type !== 'file' || !entry.name.endsWith('.pmtiles')) continue
      try {
        const metadata = await inspectVectorPmtiles(entry.key)
        if (metadata) files.push({ ...entry, ...metadata })
      } catch (error) {
        logger.warn({ err: error }, 'Could not read map archive')
      }
    }
    return { files }
  }

  async importArchive(source: string, name: string) {
    validateMapArchiveName(name)

    const directory = join(this.baseDirPath, 'pmtiles')
    await ensureDirectoryExists(directory)
    const space = await statfs(directory)
    if ((await stat(source)).size > space.bavail * space.bsize) {
      throw new Error('Insufficient storage for this map archive')
    }

    const stage = await mkdtemp(join(directory, '.import-'))
    try {
      const candidate = join(stage, name)
      const destination = join(directory, name)
      await copyFile(source, candidate)
      const metadata = await inspectVectorPmtiles(candidate)
      if (!metadata) throw new Error('Choose a PMTiles v3 vector archive')
      const lock = new Database(join(directory, '.import.sqlite'), { timeout: 5000 })
      try {
        lock.transaction(() => {
          if (lstatSync(destination, { throwIfNoEntry: false })) {
            throw new Error('A map archive with this filename already exists')
          }
          renameSync(candidate, destination)
        }).immediate()
      } finally {
        lock.close()
      }
      return { filename: name, ...metadata }
    } finally {
      await rm(stage, { recursive: true, force: true })
    }
  }

  async installBaseAssets(options: { url?: string; archive?: string } = {}) {
    await ensureDirectoryExists(this.mapStoragePath)
    const stage = await mkdtemp(join(this.mapStoragePath, '.assets-'))
    try {
      const archive = options.archive ?? join(stage, this.baseAssetsTarFile)
      const archiveLimit = 32 * 1024 ** 2
      if (options.archive) {
        if ((await stat(archive)).size > archiveLimit) throw new Error('Map asset archive is too large')
      } else {
        const defaultURL = new URL(
          this.baseAssetsTarFile,
          'https://raw.githubusercontent.com/Crosstalk-Solutions/project-nomad-maps/master/'
        )
        await doResumableDownloadWithRetry({
          url: options.url ?? defaultURL.toString(),
          filepath: archive,
          timeout: 30000,
          max_retries: 2,
          allowedMimeTypes: BASE_ASSETS_MIME_TYPES,
          maxBytes: archiveLimit,
        })
      }

      let entries = 0
      let unpackedBytes = 0
      let rejected = false
      await extract({
        cwd: stage,
        file: archive,
        strip: 1,
        strict: true,
        filter: (name, entry) => {
          entries++
          if ('size' in entry) unpackedBytes += entry.size ?? 0
          const parts = name.replace(/\/$/, '').split('/')
          if (entries > 4096 || unpackedBytes > 128 * 1024 ** 2 ||
            parts.some((part) => !part || part === '.' || part === '..' || part.includes('\\')) ||
            !('type' in entry) || !['File', 'Directory'].includes(entry.type)) {
            rejected = true
            return false
          }
          if (entry.type === 'Directory') return parts[1] === this.basemapsAssetsDir
          return (parts.length === 2 && parts[1] === this.baseStylesFile) ||
            (parts[1] === this.basemapsAssetsDir &&
              (/\.(pbf|png|json|webp)$/.test(name) || PROTOMAPS_NOTICE_FILES.has(parts.slice(2).join('/'))))
        },
      })
      if (rejected) throw new Error('Map asset archive contains unsafe entries or exceeds extraction limits')

      const localAssets = join(stage, this.basemapsAssetsDir)
      const style = JSON.parse(await readFile(join(stage, this.baseStylesFile), 'utf8')) as StyleSpecification
      if (style.version !== 8 || !Array.isArray(style.layers)) throw new Error('Invalid map style')
      for (const asset of ['fonts', 'sprites/v4/light.png', 'sprites/v4/light.json']) {
        await stat(join(localAssets, asset))
      }
      await cp(localAssets, join(this.mapStoragePath, this.basemapsAssetsDir), { recursive: true })
      await rename(join(stage, this.baseStylesFile), join(this.mapStoragePath, this.baseStylesFile))
      this.baseAssetsExistCache = true
      return true
    } finally {
      await rm(stage, { recursive: true, force: true })
    }
  }

  async downloadCollection(slug: string): Promise<string[] | null> {
    const manifestService = new CollectionManifestService()
    const spec = await manifestService.getSpecWithFallback<MapsSpec>('maps')
    if (!spec) return null

    const collection = spec.collections.find((c) => c.slug === slug)
    if (!collection) return null

    // Filter out already installed
    const installed = await InstalledResource.query().where('resource_type', 'map')
    const installedIds = new Set(installed.map((r) => r.resource_id))
    const toDownload = collection.resources.filter((r) => !installedIds.has(r.id))

    if (toDownload.length === 0) return null

    const downloadFilenames: string[] = []

    for (const resource of toDownload) {
      let filename: string
      try {
        assertNotPrivateUrl(resource.url)
        filename = mapArchiveNameFromUrl(resource.url)
      } catch {
        logger.warn(`[MapService] Skipping invalid or private map URL: ${resource.url}`)
        continue
      }

      const existing = await RunDownloadJob.getActiveByUrl(resource.url)
      if (existing) {
        logger.warn(`[MapService] Download already in progress for URL ${resource.url}, skipping.`)
        continue
      }

      downloadFilenames.push(filename)
      const filepath = join(this.mapStoragePath, 'pmtiles', filename)

      await RunDownloadJob.dispatch({
        url: resource.url,
        filepath,
        timeout: 30000,
        allowedMimeTypes: PMTILES_MIME_TYPES,
        forceNew: true,
        filetype: 'map',
        title: (resource as any).title || undefined,
        resourceMetadata: {
          resource_id: resource.id,
          version: resource.version,
          collection_ref: slug,
        },
      })
    }

    return downloadFilenames.length > 0 ? downloadFilenames : null
  }

  async downloadRemoteSuccessCallback(urls: string[], _: boolean) {
    // Create InstalledResource entries for downloaded map files
    for (const url of urls) {
      const filename = url.split('/').pop()
      if (!filename) continue

      const parsed = CollectionManifestService.parseMapFilename(filename)
      if (!parsed) continue

      const filepath = join(this.mapStoragePath, 'pmtiles', filename)
      const stats = await getFileStatsIfExists(filepath)

      try {
        const { DateTime } = await import('luxon')
        await InstalledResource.updateOrCreate(
          { resource_id: parsed.resource_id, resource_type: 'map' },
          {
            version: parsed.version,
            url: url,
            file_path: filepath,
            file_size_bytes: stats ? Number(stats.size) : null,
            installed_at: DateTime.now(),
          }
        )
        logger.info(`[MapService] Created InstalledResource entry for: ${parsed.resource_id}`)
      } catch (error) {
        logger.error(`[MapService] Failed to create InstalledResource for ${filename}:`, error)
      }
    }
  }

  async downloadRemote(url: string): Promise<{ filename: string; jobId?: string }> {
    const filename = mapArchiveNameFromUrl(url)
    const existing = await RunDownloadJob.getActiveByUrl(url)
    if (existing) {
      throw new Error(`Download already in progress for URL ${url}`)
    }

    const filepath = join(this.mapStoragePath, 'pmtiles', filename)


    // First, ensure base assets are present - regions depend on them
    const baseAssetsExist = await this.ensureBaseAssets()
    if (!baseAssetsExist) {
      throw new Error(
        'Base map assets are missing and could not be downloaded. Please check your connection and try again.'
      )
    }

    // Parse resource metadata
    const parsedFilename = CollectionManifestService.parseMapFilename(filename)
    const resourceMetadata = parsedFilename
      ? { resource_id: parsedFilename.resource_id, version: parsedFilename.version, collection_ref: null }
      : undefined

    // Dispatch background job
    const result = await RunDownloadJob.dispatch({
      url,
      filepath,
      timeout: 30000,
      allowedMimeTypes: PMTILES_MIME_TYPES,
      forceNew: true,
      filetype: 'map',
      resourceMetadata,
    })

    if (!result.job) {
      throw new Error('Failed to dispatch download job')
    }

    logger.info(`[MapService] Dispatched download job ${result.job.id} for URL ${url}`)

    return {
      filename,
      jobId: result.job?.id,
    }
  }

  async downloadRemotePreflight(
    url: string
  ): Promise<{ filename: string; size: number } | { message: string }> {
    try {
      assertNotPrivateUrl(url)
      const filename = mapArchiveNameFromUrl(url)

      // Perform a HEAD request to get the content length
      const { default: axios } = await import('axios')
      const response = await axios.head(url, { timeout: 15000 })

      if (response.status !== 200) {
        throw new Error(`Failed to fetch file info: ${response.status} ${response.statusText}`)
      }

      const contentLength = response.headers['content-length']
      const size = contentLength ? parseInt(String(contentLength), 10) : 0

      return { filename, size }
    } catch (error: any) {
      logger.error({ err: error }, '[MapService] Preflight check failed for URL')
      return { message: 'Preflight check failed. Please verify the URL is valid and accessible.' }
    }
  }

  async generateStylesJSON(origin: string, archive?: MapArchive): Promise<StyleSpecification> {
    const baseUrl = new URL(`/${this.basemapsAssetsDir}`, origin).href
    const source = 'archive'
    const style: StyleSpecification = {
      version: 8,
      sources: {},
      layers: [],
      sprite: `${baseUrl}/sprites/v4/light`,
      glyphs: `${baseUrl}/fonts/{fontstack}/{range}.pbf`,
    }

    if (archive?.schema === 'protomaps-v4') {
      style.layers = layers(source, namedFlavor('light'), { lang: 'en' })
      const poi = style.layers.find((layer) => layer.id === 'pois')
      if (poi?.type === 'symbol' && poi.layout) {
        // The offline upstream sprite has a building icon for town halls.
        poi.layout['icon-image'] = ['match', ['get', 'kind'], 'station', 'train_station',
          'townhall', 'building', ['get', 'kind']]
      }
    } else {
      const localStyle = await getFile(join(this.baseDirPath, this.baseStylesFile), 'string')
      if (!localStyle) throw new Error('Local Operation OFFGRID map style is missing')
      let legacyLayers = (JSON.parse(localStyle) as StyleSpecification).layers
      // Some versions of the N.O.M.A.D. assets bundle ship a v4 template.
      // Retain local legacy templates and use the pinned v3 layers for these bundles.
      if (localStyle.includes('"kind"') && !localStyle.includes('"pmap:kind"')) {
        const fallback = app.makePath('resources/native/maps/protomaps-legacy-light.json')
        legacyLayers = JSON.parse(await readFile(fallback, 'utf8')) as StyleSpecification['layers']
      }
      for (const layer of legacyLayers) {
        if ('source' in layer) {
          if (archive) style.layers.push({ ...layer, source })
        } else {
          style.layers.push(layer)
        }
      }
    }

    if (archive) {
      style.metadata = { 'nomad:schema': archive.schema }
      const url = new URL(`/pmtiles/${encodeURIComponent(archive.name)}`, origin)
      style.sources[source] = {
        type: 'vector',
        attribution: PMTILES_ATTRIBUTION,
        url: `pmtiles://${url.href}`,
        minzoom: archive.minZoom,
        maxzoom: archive.maxZoom,
      }
    }

    return style
  }

  async checkProtomapsAssetsExist(): Promise<boolean> {
    const assets = join(this.mapStoragePath, this.basemapsAssetsDir)
    const sprites = ['light.png', 'light.json', 'light@2x.png', 'light@2x.json']
    if (!sprites.every((name) => lstatSync(join(assets, 'sprites/v4', name), { throwIfNoEntry: false })?.isFile())) {
      return false
    }

    try {
      const coverage = await Promise.all(PROTOMAPS_FONTS.map(async (family) => {
        const entries = await readdir(join(assets, 'fonts', family), { withFileTypes: true })
        const glyphs = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name))
        return GLYPH_RANGES.every((range) => glyphs.has(range))
      }))
      return coverage.every(Boolean)
    } catch (error) {
      if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return false
      throw error
    }
  }

  async listCuratedCollections(): Promise<CollectionWithStatus[]> {
    const manifestService = new CollectionManifestService()
    return manifestService.getMapCollectionsWithStatus()
  }

  async fetchLatestCollections(): Promise<boolean> {
    const manifestService = new CollectionManifestService()
    return manifestService.fetchAndCacheSpec('maps')
  }

  async ensureBaseAssets(): Promise<boolean> {
    const exists = await this.checkBaseAssetsExist()
    if (exists) {
      return true
    }

    return this.installBaseAssets()
  }

  async checkBaseAssetsExist(useCache: boolean = true): Promise<boolean> {
    // Return cached result if available and caching is enabled
    if (useCache && this.baseAssetsExistCache !== null) {
      return this.baseAssetsExistCache
    }

    await ensureDirectoryExists(this.baseDirPath)

    const baseStylePath = join(this.baseDirPath, this.baseStylesFile)
    const basemapsAssetsPath = join(this.baseDirPath, this.basemapsAssetsDir)

    const baseStyleExists = lstatSync(baseStylePath, { throwIfNoEntry: false })
    const basemapsAssetsExists = lstatSync(basemapsAssetsPath, { throwIfNoEntry: false })

    const exists = !!baseStyleExists?.isFile() && !!basemapsAssetsExists?.isDirectory()

    // update cache
    this.baseAssetsExistCache = exists

    return exists
  }

  async getGlobalMapInfo(): Promise<ProtomapsBuildInfo> {
    const { default: axios } = await import('axios')
    const response = await axios.get(PROTOMAPS_BUILDS_METADATA_URL, { timeout: 15000 })
    const builds = response.data as Array<{ key: string; size: number }>

    if (!builds || builds.length === 0) {
      throw new Error('No protomaps builds found')
    }

    // Latest build first
    const sorted = builds.sort((a, b) => b.key.localeCompare(a.key))
    const latest = sorted[0]

    const dateStr = latest.key.replace('.pmtiles', '')
    const date = `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`

    return {
      url: `${PROTOMAPS_BUILD_BASE_URL}/${latest.key}`,
      date,
      size: latest.size,
      key: latest.key,
    }
  }

  async downloadGlobalMap(): Promise<{ filename: string; jobId?: string }> {
    const info = await this.getGlobalMapInfo()

    const existing = await RunDownloadJob.getByUrl(info.url)
    if (existing) {
      throw new Error(`Download already in progress for URL ${info.url}`)
    }

    const basePath = resolve(join(this.baseDirPath, 'pmtiles'))
    const filepath = resolve(join(basePath, info.key))

    // Prevent path traversal — resolved path must stay within the storage directory
    if (!filepath.startsWith(basePath + sep)) {
      throw new Error('Invalid filename')
    }

    // First, ensure base assets are present - the global map depends on them
    const baseAssetsExist = await this.ensureBaseAssets()
    if (!baseAssetsExist) {
      throw new Error(
        'Base map assets are missing and could not be downloaded. Please check your connection and try again.'
      )
    }

    // forceNew: false so retries resume partial downloads
    const result = await RunDownloadJob.dispatch({
      url: info.url,
      filepath,
      timeout: 30000,
      allowedMimeTypes: PMTILES_MIME_TYPES,
      forceNew: false,
      filetype: 'map',
    })

    if (!result.job) {
      throw new Error('Failed to dispatch download job')
    }

    logger.info(`[MapService] Dispatched global map download job ${result.job.id}`)

    return {
      filename: info.key,
      jobId: result.job?.id,
    }
  }

  async delete(file: string): Promise<void> {
    let fileName = file
    if (!fileName.endsWith('.pmtiles')) {
      fileName += '.pmtiles'
    }
    validateMapArchiveName(fileName)

    const basePath = resolve(join(this.baseDirPath, 'pmtiles'))
    const fullPath = resolve(join(basePath, fileName))

    // Prevent path traversal — resolved path must stay within the storage directory
    if (!fullPath.startsWith(basePath + sep)) {
      throw new Error('Invalid filename')
    }

    const exists = await getFileStatsIfExists(fullPath)
    if (!exists) {
      throw new Error('not_found')
    }

    await deleteFileIfExists(fullPath)

    // Clean up InstalledResource entry
    const parsed = CollectionManifestService.parseMapFilename(fileName)
    if (parsed) {
      await InstalledResource.query()
        .where('resource_id', parsed.resource_id)
        .where('resource_type', 'map')
        .delete()
      logger.info(`[MapService] Deleted InstalledResource entry for: ${parsed.resource_id}`)
    }
  }
}
