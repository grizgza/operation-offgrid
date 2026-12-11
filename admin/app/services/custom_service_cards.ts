import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import db from '@adonisjs/lucid/services/db'
import { paths } from '#config/runtime'
import CustomServiceCard from '#models/custom_service_card'
import { checkPlexIdentity } from '#services/plex_availability_service'
import { dashboardCardOrder } from '#services/dashboard_card_order_service'

export const CUSTOM_CARD_ICONS = [
  'IconBooks', 'IconChefHat', 'IconCode', 'IconDatabase', 'IconDeviceTv', 'IconHome',
  'IconMap', 'IconSchool', 'IconServer', 'IconSettings', 'IconWand', 'IconWorld',
] as const

export type CustomCardInput = {
  name: unknown
  description?: unknown
  url: unknown
  port?: unknown
  icon?: unknown
  accentColor?: unknown
  openInNewTab?: unknown
  availabilityIndicator?: unknown
}

export type ParsedCustomCardInput = {
  name: string
  description: string
  url: string
  port: number | null
  icon: typeof CUSTOM_CARD_ICONS[number]
  accentColor: string
  openInNewTab: boolean
  availabilityIndicator: boolean
}

export class CustomCardValidationError extends Error {}

export function parseCustomCardInput(input: CustomCardInput): ParsedCustomCardInput {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name || name.length > 64) throw new CustomCardValidationError('Name is required and must be at most 64 characters.')
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  if (description.length > 240) throw new CustomCardValidationError('Description must be at most 240 characters.')

  const rawUrl = typeof input.url === 'string' ? input.url.trim() : ''
  if (!rawUrl || rawUrl.length > 2048 || !/^https?:\/\//i.test(rawUrl)) {
    throw new CustomCardValidationError('Enter a complete HTTP or HTTPS service address.')
  }
  let parsed: URL
  try { parsed = new URL(rawUrl) } catch { throw new CustomCardValidationError('Enter a valid service address.') }
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password || parsed.hash) {
    throw new CustomCardValidationError('Service addresses must use HTTP or HTTPS and cannot include credentials or fragments.')
  }

  let port = parsed.port ? Number(parsed.port) : null
  if (input.port !== undefined && input.port !== null && input.port !== '') {
    const value = typeof input.port === 'number' ? String(input.port) : String(input.port).trim()
    if (!/^\d{1,5}$/.test(value)) throw new CustomCardValidationError('Port must be an integer from 1 to 65535.')
    const requestedPort = Number(value)
    if (requestedPort < 1 || requestedPort > 65535) throw new CustomCardValidationError('Port must be an integer from 1 to 65535.')
    if (parsed.port && Number(parsed.port) !== requestedPort) {
      throw new CustomCardValidationError('Use either a port in the address or the separate port field, not both.')
    }
    parsed.port = String(requestedPort)
    port = requestedPort
  }

  if (input.icon !== undefined && (typeof input.icon !== 'string' ||
    !CUSTOM_CARD_ICONS.includes(input.icon as typeof CUSTOM_CARD_ICONS[number]))) {
    throw new CustomCardValidationError('Choose one of the supported icons.')
  }
  const icon = (input.icon ?? CUSTOM_CARD_ICONS[11]) as typeof CUSTOM_CARD_ICONS[number]
  const accentColor = typeof input.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.accentColor)
    ? input.accentColor.toUpperCase()
    : '#4D5530'
  if (input.accentColor !== undefined && !/^#[0-9a-fA-F]{6}$/.test(String(input.accentColor))) {
    throw new CustomCardValidationError('Choose a valid six-digit accent color.')
  }
  if (typeof input.openInNewTab !== 'boolean' || typeof input.availabilityIndicator !== 'boolean') {
    throw new CustomCardValidationError('Opening behavior and availability settings must be true or false.')
  }
  return {
    name, description, url: parsed.href, port, icon, accentColor,
    openInNewTab: input.openInNewTab,
    availabilityIndicator: input.availabilityIndicator,
  }
}

export function validatePngIcon(bytes: Buffer): void {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  if (bytes.length < 45 || bytes.length > 1024 * 1024 || !bytes.subarray(0, 8).equals(signature)) {
    throw new CustomCardValidationError('Upload a PNG icon no larger than 1 MiB.')
  }

  let offset = 8
  let sawHeader = false
  let sawData = false
  let sawEnd = false
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    if (length > bytes.length - offset - 12) break
    const type = bytes.toString('ascii', offset + 4, offset + 8)
    if (!sawHeader) {
      if (type !== 'IHDR' || length !== 13) break
      const width = bytes.readUInt32BE(offset + 8)
      const height = bytes.readUInt32BE(offset + 12)
      if (width < 1 || height < 1 || width > 512 || height > 512 || width * height > 262_144) {
        throw new CustomCardValidationError('PNG icons must be no larger than 512 by 512 pixels.')
      }
      sawHeader = true
    }
    if (type === 'IDAT') sawData = true
    offset += length + 12
    if (type === 'IEND') { sawEnd = length === 0 && offset === bytes.length; break }
  }
  if (!sawHeader || !sawData || !sawEnd) throw new CustomCardValidationError('The uploaded file is not a complete PNG image.')
}

function iconPath(filename: string) {
  if (!/^card-[0-9a-f-]{36}\.png$/.test(filename)) throw new CustomCardValidationError('Invalid icon reference.')
  return join(paths.customServiceIcons, filename)
}

export class CustomServiceCardsService {
  async list() {
    return CustomServiceCard.query().orderBy('display_order', 'asc').orderBy('id', 'asc')
  }

  async create(input: ParsedCustomCardInput, icon?: Buffer) {
    const order = await CustomServiceCard.query().max('display_order as maximum').first()
    const card = await CustomServiceCard.create({
      ...this.toRecord(input), display_order: Number(order?.$extras.maximum ?? -1) + 1,
    })
    if (icon) {
      try {
        card.custom_icon_filename = await this.writeIcon(icon)
        await card.save()
      } catch (error) {
        await card.delete()
        if (card.custom_icon_filename) await rm(iconPath(card.custom_icon_filename), { force: true }).catch(() => {})
        throw error
      }
    }
    return card
  }

  async update(id: number, input: ParsedCustomCardInput, icon?: Buffer) {
    const card = await CustomServiceCard.findOrFail(id)
    const oldIcon = card.custom_icon_filename
    const oldIconName = card.icon
    let newIcon: string | null | undefined
    if (icon) newIcon = await this.writeIcon(icon)
    try {
      Object.assign(card, this.toRecord(input))
      if (newIcon) card.custom_icon_filename = newIcon
      else if (input.icon !== oldIconName) card.custom_icon_filename = null
      await card.save()
      if (oldIcon && oldIcon !== card.custom_icon_filename) await rm(iconPath(oldIcon), { force: true }).catch(() => {})
      return card
    } catch (error) {
      if (newIcon) await rm(iconPath(newIcon), { force: true })
      throw error
    }
  }

  async remove(id: number) {
    const card = await CustomServiceCard.findOrFail(id)
    const filename = card.custom_icon_filename
    await card.delete()
    await dashboardCardOrder.removeCustomCard(id)
    if (filename) await rm(iconPath(filename), { force: true })
  }

  async checkPlexAvailability(id: number) {
    const card = await CustomServiceCard.find(id)
    if (!card || card.name.trim().toLowerCase() !== 'plex') {
      return { status: 'offline' as const, message: 'Plex availability can only be checked for the saved Plex card.' }
    }
    return checkPlexIdentity(card.url)
  }

  async reorder(ids: number[]) {
    const existing = await CustomServiceCard.query().select('id').orderBy('display_order', 'asc')
    if (ids.length !== existing.length || new Set(ids).size !== ids.length ||
      existing.some((card) => !ids.includes(card.id))) {
      throw new CustomCardValidationError('Reload the dashboard and reorder all custom cards together.')
    }
    await db.transaction(async (trx) => {
      for (const [displayOrder, id] of ids.entries()) {
        await CustomServiceCard.query({ client: trx }).where('id', id).update({ display_order: displayOrder })
      }
    })
    return this.list()
  }

  async icon(id: number) {
    const card = await CustomServiceCard.find(id)
    if (!card?.custom_icon_filename) return null
    return readFile(iconPath(card.custom_icon_filename))
  }

  publicCard(card: CustomServiceCard) {
    return {
      id: card.id, name: card.name, description: card.description, url: card.url,
      port: card.port, icon: card.icon, accentColor: card.accent_color,
      customIconUrl: card.custom_icon_filename ? `/api/custom-service-cards/${card.id}/icon` : null,
      openInNewTab: Boolean(card.open_in_new_tab),
      availabilityIndicator: Boolean(card.availability_indicator),
      displayOrder: card.display_order,
    }
  }

  private toRecord(input: ParsedCustomCardInput) {
    return {
      name: input.name, description: input.description, url: input.url, port: input.port,
      icon: input.icon, accent_color: input.accentColor, open_in_new_tab: input.openInNewTab,
      availability_indicator: input.availabilityIndicator,
    }
  }

  private async writeIcon(bytes: Buffer) {
    validatePngIcon(bytes)
    await mkdir(paths.customServiceIcons, { recursive: true, mode: 0o700 })
    const filename = `card-${randomUUID()}.png`
    await writeFile(iconPath(filename), bytes, { flag: 'wx', mode: 0o600 })
    return filename
  }
}

export const customServiceCards = new CustomServiceCardsService()
