import type { HttpContext } from '@adonisjs/core/http'
import { rm } from 'node:fs/promises'
import { CustomCardValidationError, customServiceCards, parseCustomCardInput } from '#services/custom_service_cards'

function formBoolean(value: unknown, fallback: boolean) {
  if (value === true || value === 'true' || value === 1 || value === '1') return true
  if (value === false || value === 'false' || value === 0 || value === '0') return false
  if (value === undefined || value === null || value === '') return fallback
  throw new CustomCardValidationError('Opening behavior and availability settings must be true or false.')
}

function inputFromRequest(request: HttpContext['request']) {
  return {
    name: request.input('name'),
    description: request.input('description', ''),
    url: request.input('url'),
    port: request.input('port'),
    icon: request.input('icon', 'IconWorld'),
    accentColor: request.input('accentColor', '#4D5530'),
    openInNewTab: formBoolean(request.input('openInNewTab'), true),
    availabilityIndicator: formBoolean(request.input('availabilityIndicator'), false),
  }
}

export default class CustomServiceCardsController {
  async index() {
    return { cards: (await customServiceCards.list()).map((card) => customServiceCards.publicCard(card)) }
  }

  async create({ request, response }: HttpContext) {
    return this.save(request, response, null)
  }

  async update({ request, response, params }: HttpContext) {
    return this.save(request, response, Number(params.id))
  }

  private async save(request: HttpContext['request'], response: HttpContext['response'], id: number | null) {
    let upload: Awaited<ReturnType<typeof request.file>> | undefined
    try {
      const input = parseCustomCardInput(inputFromRequest(request))
      upload = request.file('iconFile', { extnames: ['png'], size: '1mb' })
      if (upload && (!upload.isValid || !upload.tmpPath)) {
        return response.badRequest({ error: 'Choose a PNG icon no larger than 1 MiB.' })
      }
      const iconBytes = upload?.tmpPath ? await (await import('node:fs/promises')).readFile(upload.tmpPath) : undefined
      const card = id === null
        ? await customServiceCards.create(input, iconBytes)
        : await customServiceCards.update(id, input, iconBytes)
      return id === null
        ? response.created({ card: customServiceCards.publicCard(card) })
        : { card: customServiceCards.publicCard(card) }
    } catch (error) {
      if (error instanceof CustomCardValidationError) return response.badRequest({ error: error.message })
      throw error
    } finally {
      if (upload?.tmpPath) await rm(upload.tmpPath, { force: true }).catch(() => {})
    }
  }

  async remove({ params, response }: HttpContext) {
    const id = Number(params.id)
    if (!Number.isSafeInteger(id) || id < 1) return response.badRequest({ error: 'Invalid custom card id.' })
    await customServiceCards.remove(id)
    return { success: true }
  }

  async checkAvailability({ params, response }: HttpContext) {
    const id = Number(params.id)
    if (!Number.isSafeInteger(id) || id < 1) return response.badRequest({ error: 'Invalid service card id.' })
    return { result: await customServiceCards.checkPlexAvailability(id) }
  }

  async reorder({ request, response }: HttpContext) {
    const { ids } = request.only(['ids'])
    if (!Array.isArray(ids) || ids.some((id) => !Number.isSafeInteger(id) || id < 1)) {
      return response.badRequest({ error: 'Provide the ordered list of custom card ids.' })
    }
    try {
      return { cards: (await customServiceCards.reorder(ids)).map((card) => customServiceCards.publicCard(card)) }
    } catch (error) {
      if (error instanceof CustomCardValidationError) return response.badRequest({ error: error.message })
      throw error
    }
  }

  async icon({ params, response }: HttpContext) {
    const id = Number(params.id)
    if (!Number.isSafeInteger(id) || id < 1) return response.notFound()
    const bytes = await customServiceCards.icon(id)
    if (!bytes) return response.notFound()
    response.header('Content-Type', 'image/png')
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('Cache-Control', 'private, max-age=3600')
    return response.send(bytes)
  }
}
