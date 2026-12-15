import { sendContentError } from '#services/content_service_errors'
import { ZimService } from '#services/zim_service'
import {
  assertNotPrivateUrl,
  downloadCategoryTierValidator,
  filenameParamValidator,
  remoteDownloadWithMetadataValidator,
  selectWikipediaValidator,
} from '#validators/common'
import { listRemoteZimValidator } from '#validators/zim'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'

@inject()
export default class ZimController {
  constructor(private zimService: ZimService) {}

  async storage({ response }: HttpContext) {
    try { return await this.zimService.storageCapacity() }
    catch (error) { return sendContentError(error, response) }
  }

  async list({}: HttpContext) {
    return await this.zimService.list()
  }

  async listRemote({ request, response }: HttpContext) {
    const payload = await request.validateUsing(listRemoteZimValidator)
    const { start = 0, count = 12, query } = payload
    try { return await this.zimService.listRemote({ start, count, query }) }
    catch (error) { return sendContentError(error, response) }
  }

  async downloadRemote({ request, response }: HttpContext) {
    const payload = await request.validateUsing(remoteDownloadWithMetadataValidator)
    assertNotPrivateUrl(payload.url)
    let result
    try { result = await this.zimService.downloadRemote(payload.url, payload.metadata) }
    catch (error) { return sendContentError(error, response) }
    const { filename, jobId } = result

    return {
      message: 'Download started successfully',
      filename,
      jobId,
      url: payload.url,
    }
  }

  async listCuratedCategories({}: HttpContext) {
    return await this.zimService.listCuratedCategories()
  }

  async downloadCategoryTier({ request, response }: HttpContext) {
    const payload = await request.validateUsing(downloadCategoryTierValidator)
    let resources
    try { resources = await this.zimService.downloadCategoryTier(payload.categorySlug, payload.tierSlug) }
    catch (error) { return sendContentError(error, response) }

    return {
      message: 'Download started successfully',
      categorySlug: payload.categorySlug,
      tierSlug: payload.tierSlug,
      resources,
    }
  }

  async delete({ request, response }: HttpContext) {
    const payload = await request.validateUsing(filenameParamValidator)

    try {
      await this.zimService.delete(payload.params.filename)
    } catch (error) {
      if (error.message === 'not_found') {
        return response.status(404).send({
          message: `ZIM file with key ${payload.params.filename} not found`,
        })
      }
      throw error // Re-throw any other errors and let the global error handler catch
    }

    return {
      message: 'ZIM file deleted successfully',
    }
  }

  // Wikipedia selector endpoints

  async getWikipediaState({}: HttpContext) {
    return this.zimService.getWikipediaState()
  }

  async selectWikipedia({ request, response }: HttpContext) {
    const payload = await request.validateUsing(selectWikipediaValidator)
    try { return await this.zimService.selectWikipedia(payload.optionId) }
    catch (error) { return sendContentError(error, response) }
  }
}
