import { paths } from '#config/runtime'
import Database from 'better-sqlite3'
import { lstatSync, renameSync } from 'node:fs'
import { copyFile, cp, mkdtemp, readFile, rename, rm, stat, statfs } from 'node:fs/promises'
import { BaseStylesFile, MapArchive, MapLayer } from '../../types/maps.js'
import {
  DownloadRemoteSuccessCallback,
  FileEntry,
} from '../../types/files.js'
import { doResumableDownloadWithRetry } from '../utils/downloads.js'
import { extract } from 'tar'
import env from '#start/env'
import {
  listDirectoryContents,
  getFileStatsIfExists,
  deleteFileIfExists,
  getFile,
  ensureDirectoryExists,
} from '../utils/fs.js'
import { basename, join, resolve, sep } from 'path'
import urlJoin from 'url-join'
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
  '<a href="https://github.com/protomaps/basemaps">Protomaps</a> © <a href="https://openstreetmap.org">OpenStreetMap</a>'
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
            (parts[1] === this.basemapsAssetsDir && /\.(pbf|png|json|webp)$/.test(name))
        },
      })
      if (rejected) throw new Error('Map asset archive contains unsafe entries or exceeds extraction limits')

      const localAssets = join(stage, this.basemapsAssetsDir)
      const style = JSON.parse(await readFile(join(stage, this.baseStylesFile), 'utf8')) as BaseStylesFile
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

  async generateStylesJSON(host: string | null = null, protocol: string = 'http'): Promise<BaseStylesFile> {
    if (!(await this.checkBaseAssetsExist())) {
      throw new Error('Base map assets are missing from storage/maps')
    }

    const baseStylePath = join(this.baseDirPath, this.baseStylesFile)
    const baseStyle = await getFile(baseStylePath, 'string')
    if (!baseStyle) {
      throw new Error('Base styles file not found in storage/maps')
    }

    const rawStyles = JSON.parse(baseStyle.toString()) as BaseStylesFile

    const regions = (await this.listRegions()).files

    /** If we have the host, use it to build public URLs, otherwise we'll fallback to defaults
    * This is mainly useful because we need to know what host the user is accessing from in order to
    * properly generate URLs in the styles file
    * e.g. user is accessing from "example.com", but we would by default generate "localhost:8080/..." so maps would
    * fail to load.
    */
    const sources = this.generateSourcesArray(host, regions, protocol)
    const baseUrl = this.getPublicFileBaseUrl(host, this.basemapsAssetsDir, protocol)

    const styles = await this.generateStylesFile(
      rawStyles,
      sources,
      urlJoin(baseUrl, 'sprites/v4/light'),
      urlJoin(baseUrl, 'fonts/{fontstack}/{range}.pbf')
    )

    return styles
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

  private generateSourcesArray(host: string | null, regions: FileEntry[], protocol: string = 'http'): BaseStylesFile['sources'][] {
    const sources: BaseStylesFile['sources'][] = []
    const baseUrl = this.getPublicFileBaseUrl(host, 'pmtiles', protocol)

    for (const region of regions) {
      if (region.type === 'file' && region.name.endsWith('.pmtiles')) {
        const regionName = `archive-${region.name.slice(0, -'.pmtiles'.length)}`
        const source: BaseStylesFile['sources'] = {}
        const sourceUrl = urlJoin(baseUrl, encodeURIComponent(region.name))

        source[regionName] = {
          type: 'vector',
          attribution: PMTILES_ATTRIBUTION,
          url: `pmtiles://${sourceUrl}`,
        }
        sources.push(source)
      }
    }

    return sources
  }

  private async generateStylesFile(
    template: BaseStylesFile,
    sources: BaseStylesFile['sources'][],
    sprites: string,
    glyphs: string
  ): Promise<BaseStylesFile> {
    const layersTemplates = template.layers.filter((layer) => layer.source)
    const withoutSources = template.layers.filter((layer) => !layer.source)

    template.sources = {} // Clear existing sources
    template.layers = [...withoutSources] // Start with layers that don't depend on sources

    for (const source of sources) {
      for (const layerTemplate of layersTemplates) {
        const layer: MapLayer = {
          ...layerTemplate,
          id: `${layerTemplate.id}-${Object.keys(source)[0]}`,
          type: layerTemplate.type,
          source: Object.keys(source)[0],
        }
        template.layers.push(layer)
      }

      template.sources = Object.assign(template.sources, source)
    }

    const { version, sources: localSources, layers } = template
    return { version, sources: localSources, layers, sprite: sprites, glyphs }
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

  /**
   * Gets the appropriate public URL for a map asset depending on environment. The host and protocol that the user
   * is accessing the maps from must match the host and protocol used in the generated URLs, otherwise maps will fail to load.
   * If you make changes to this function, you need to ensure it handles all the following cases correctly:
   * - No host provided (should default to localhost or env URL)
   * - Host provided as full URL (e.g. "http://example.com:8080")
   * - Host provided as host:port (e.g. "example.com:8080")
   * - Host provided as bare hostname (e.g. "example.com")
   * @param specifiedHost - the host as provided by the user/request, can be null or in various formats (full URL, host:port, bare hostname)
   * @param childPath - the path to append to the base URL (e.g. "basemaps-assets", "pmtiles")
   * @param protocol - the protocol to use in the generated URL (e.g. "http", "https"), defaults to "http"
   * @returns the public URL for the map asset
   */
  private getPublicFileBaseUrl(specifiedHost: string | null, childPath: string, protocol: string = 'http'): string {
    function getHost() {
      try {
        const localUrlRaw = env.get('URL')
        if (!localUrlRaw) return 'localhost'

        const localUrl = new URL(localUrlRaw)
        return localUrl.host
      } catch (error) {
        return 'localhost'
      }
    }

    function specifiedHostOrDefault() {
      if (specifiedHost === null) {
        return getHost()
      }
      // Try as a full URL first (e.g. "http://example.com:8080")
      try {
        const specifiedUrl = new URL(specifiedHost)
        if (specifiedUrl.host) return specifiedUrl.host
      } catch {}
      // Try as a bare host or host:port (e.g. "nomad-box:8080", "192.168.1.1:8080", "example.com")
      try {
        const specifiedUrl = new URL(`http://${specifiedHost}`)
        if (specifiedUrl.host) return specifiedUrl.host
      } catch {}
      return getHost()
    }

    const host = specifiedHostOrDefault();
    const withProtocol = `${protocol}://${host}`
    const baseUrlPath = childPath

    const baseUrl = new URL(baseUrlPath, withProtocol).toString()
    return baseUrl
  }
}
