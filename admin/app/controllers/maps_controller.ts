import { MapService } from '#services/map_service'
import MapMarker from '#models/map_marker'
import {
  assertNotPrivateUrl,
  downloadCollectionValidator,
  filenameParamValidator,
  remoteDownloadValidator,
  remoteDownloadValidatorOptional,
} from '#validators/common'
import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import { decodeMapArchiveParam, MapArchiveError } from '../utils/map_archive_name.js'

@inject()
export default class MapsController {
  constructor(private mapService: MapService) {}

  async index({ inertia }: HttpContext) {
    const [baseAssetsExist, protomapsAssetsExist, regions] = await Promise.all([
      this.mapService.checkBaseAssetsExist(),
      this.mapService.checkProtomapsAssetsExist(),
      this.mapService.listRegions(),
    ])
    return inertia.render('maps', {
      maps: {
        baseAssetsExist,
        protomapsAssetsExist,
        regionFiles: regions.files,
      },
    })
  }

  async importArchive({ request, response }: HttpContext) {
    const upload = request.file('archive', { extnames: ['pmtiles'], size: '100mb' })
    if (!upload?.isValid || !upload.tmpPath) {
      return response.badRequest({ message: 'Choose a PMTiles archive up to 100 MiB' })
    }

    try {
      return response.created(await this.mapService.importArchive(upload.tmpPath, upload.clientName))
    } catch (error) {
      return response.badRequest({ message: error instanceof Error ? error.message : 'Map import failed' })
    }
  }

  async downloadBaseAssets({ request, response }: HttpContext) {
    const upload = request.file('assets', { extnames: ['tar.gz', 'gz'], size: '32mb' })
    try {
      if (upload) {
        if (!upload.isValid || !upload.tmpPath) {
          return response.badRequest({ message: 'Choose a base map archive up to 32 MiB' })
        }
        await this.mapService.installBaseAssets({ archive: upload.tmpPath })
      } else {
        const payload = await request.validateUsing(remoteDownloadValidatorOptional)
        if (payload.url) assertNotPrivateUrl(payload.url)
        await this.mapService.installBaseAssets({ url: payload.url })
      }
      return { success: true }
    } catch (error) {
      logger.warn({ message: error instanceof Error ? error.message : String(error) }, 'Map asset installation failed')
      return response.badRequest({ message: 'Map assets could not be installed. Check the connection or import a valid archive.' })
    }
  }

  async downloadRemote({ request }: HttpContext) {
    const payload = await request.validateUsing(remoteDownloadValidator)
    assertNotPrivateUrl(payload.url)
    const download = await this.mapService.downloadRemote(payload.url)
    return {
      message: 'Download started successfully',
      ...download,
      url: payload.url,
    }
  }

  async downloadCollection({ request }: HttpContext) {
    const payload = await request.validateUsing(downloadCollectionValidator)
    const resources = await this.mapService.downloadCollection(payload.slug)
    return {
      message: 'Collection download started successfully',
      slug: payload.slug,
      resources,
    }
  }

  // For providing a "preflight" check in the UI before actually starting a background download
  async downloadRemotePreflight({ request }: HttpContext) {
    const payload = await request.validateUsing(remoteDownloadValidator)
    assertNotPrivateUrl(payload.url)
    const info = await this.mapService.downloadRemotePreflight(payload.url)
    return info
  }

  async fetchLatestCollections({}: HttpContext) {
    const success = await this.mapService.fetchLatestCollections()
    return { success }
  }

  async listCuratedCollections({}: HttpContext) {
    return await this.mapService.listCuratedCollections()
  }

  async listRegions({}: HttpContext) {
    return await this.mapService.listRegions()
  }

  async globalMapInfo({}: HttpContext) {
    return await this.mapService.getGlobalMapInfo()
  }

  async downloadGlobalMap({}: HttpContext) {
    const result = await this.mapService.downloadGlobalMap()
    return {
      message: 'Download started successfully',
      ...result,
    }
  }

  async styles({ request, response }: HttpContext) {
    const name: unknown = request.qs().archive
    if (name !== undefined && typeof name !== 'string') {
      return response.badRequest({ message: 'Choose one PMTiles archive.' })
    }

    const { files } = await this.mapService.listRegions()
    const archive = name === undefined
      ? files.find((file) => !file.warning)
      : files.find((file) => file.name === name)
    if (name !== undefined && !archive) {
      return response.notFound({ message: 'Map archive was not found.' })
    }
    if (archive?.warning) {
      return response.status(422).send({ message: archive.warning })
    }
    const assetsExist = archive?.schema === 'protomaps-v4'
      ? await this.mapService.checkProtomapsAssetsExist()
      : await this.mapService.checkBaseAssetsExist()
    if (!assetsExist) {
      return response.notFound({ message: 'Install the local base map assets in Map Settings.' })
    }

    const styles = await this.mapService.generateStylesJSON(`${request.protocol()}://${request.host()}`, archive)
    return response.json(styles)
  }

  async delete({ request, response }: HttpContext) {
    const payload = await request.validateUsing(filenameParamValidator)

    try {
      await this.mapService.delete(decodeMapArchiveParam(payload.params.filename))
    } catch (error) {
      if (error instanceof MapArchiveError) return response.status(error.status).send({ message: error.message })
      logger.error({ err: error }, 'Map archive deletion failed')
      return response.internalServerError({ message: 'Could not delete the archive. Check map storage access and try again.' })
    }

    return {
      message: 'Map file deleted successfully',
    }
  }

  // --- Map Markers ---

  async listMarkers({}: HttpContext) {
    return await MapMarker.query().orderBy('created_at', 'asc')
  }

  async createMarker({ request }: HttpContext) {
    const payload = await request.validateUsing(
      vine.compile(
        vine.object({
          name: vine.string().trim().minLength(1).maxLength(255),
          longitude: vine.number(),
          latitude: vine.number(),
          color: vine.string().trim().maxLength(20).optional(),
        })
      )
    )
    const marker = await MapMarker.create({
      name: payload.name,
      longitude: payload.longitude,
      latitude: payload.latitude,
      color: payload.color ?? 'orange',
    })
    return marker
  }

  async updateMarker({ request, response }: HttpContext) {
    const { id } = request.params()
    const marker = await MapMarker.find(id)
    if (!marker) {
      return response.status(404).send({ message: 'Marker not found' })
    }
    const payload = await request.validateUsing(
      vine.compile(
        vine.object({
          name: vine.string().trim().minLength(1).maxLength(255).optional(),
          color: vine.string().trim().maxLength(20).optional(),
        })
      )
    )
    if (payload.name !== undefined) marker.name = payload.name
    if (payload.color !== undefined) marker.color = payload.color
    await marker.save()
    return marker
  }

  async deleteMarker({ request, response }: HttpContext) {
    const { id } = request.params()
    const marker = await MapMarker.find(id)
    if (!marker) {
      return response.status(404).send({ message: 'Marker not found' })
    }
    await marker.delete()
    return { message: 'Marker deleted' }
  }
}
