import { constants } from 'node:fs'
import { open, type FileHandle } from 'node:fs/promises'
import { promisify } from 'node:util'
import { brotliDecompress, gunzip, zstdDecompress } from 'node:zlib'
import { Compression } from 'pmtiles'
import type { MapArchiveBounds, MapArchiveCenter, MapArchiveMetadata, MapSchema } from '../../types/maps.js'

const HEADER_SIZE = 127
const SECTION_OFFSETS = [8, 24, 40, 56]
const METADATA_LIMIT = 1024 ** 2
const decompress = {
  [Compression.Gzip]: promisify(gunzip),
  [Compression.Brotli]: promisify(brotliDecompress),
  [Compression.Zstd]: promisify(zstdDecompress),
}

const unsupportedSchema = 'Unrecognized vector layer schema. Import a legacy N.O.M.A.D. or Protomaps v4 vector archive to view this region.'

/** Check the fixed v3 header and section bounds without loading archive data. */
async function readVectorHeader(file: FileHandle) {
  const stat = await file.stat({ bigint: true })
  if (!stat.isFile() || stat.size < HEADER_SIZE) return null

  const header = Buffer.alloc(HEADER_SIZE)
  const { bytesRead } = await file.read(header, 0, header.length, 0)
  if (bytesRead !== HEADER_SIZE || header.toString('ascii', 0, 7) !== 'PMTiles') return null
  if (header[7] !== 3 || header[99] !== 1) return null

  const validSections = SECTION_OFFSETS.every((position) => {
    const offset = header.readBigUInt64LE(position)
    const length = header.readBigUInt64LE(position + 8)
    return length === 0n || (offset >= HEADER_SIZE && offset + length <= stat.size)
  })
  if (!validSections || header.readBigUInt64LE(16) === 0n || header.readBigUInt64LE(64) === 0n) {
    return null
  }

  const longitude = header.readInt32LE(119) / 1e7
  const latitude = header.readInt32LE(123) / 1e7
  const suggestedZoom = header[118]
  if (Math.abs(longitude) > 180 || Math.abs(latitude) > 90 || suggestedZoom > 24) return null

  const minZoom = Math.min(24, header[100])
  const maxZoom = Math.max(minZoom, Math.min(24, header[101]))

  const west = header.readInt32LE(102) / 1e7
  const south = header.readInt32LE(106) / 1e7
  const east = header.readInt32LE(110) / 1e7
  const north = header.readInt32LE(114) / 1e7
  const width = east >= west ? east - west : east + 360 - west
  const bounds: MapArchiveBounds | null = width > 0 && north > south &&
    Math.abs(west) <= 180 && Math.abs(east) <= 180 &&
    Math.abs(south) <= 90 && Math.abs(north) <= 90
    ? [west, south, east, north]
    : null
  const span = bounds ? Math.max(width, north - south) : 0
  const regionZoom = span > 0 ? Math.floor(Math.log2(90 / span)) : suggestedZoom
  const zoom = Math.min(maxZoom, Math.max(minZoom, suggestedZoom, Math.min(16, regionZoom)))
  return { header, center: { longitude, latitude, zoom }, bounds, minZoom, maxZoom }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function classifySchema(metadata: unknown): MapSchema {
  if (!isRecord(metadata) || !Array.isArray(metadata.vector_layers)) return 'unsupported'

  const layers = new Map<string, Record<string, unknown>>()
  for (const layer of metadata.vector_layers) {
    if (!isRecord(layer) || typeof layer.id !== 'string' || !isRecord(layer.fields)) continue
    layers.set(layer.id, layer.fields)
  }
  const hasKind = (ids: string[], field: string) => ids.every((id) => {
    const type = layers.get(id)?.[field]
    return typeof type === 'string' && type.toLowerCase() === 'string'
  })

  // The installed style uses the older namespaced fields. V4 uses plain kind,
  // and can also contain an earth layer, so layer names alone are ambiguous.
  if (hasKind(['earth', 'roads', 'places'], 'pmap:kind')) return 'nomad-legacy'
  if (hasKind(['water', 'roads', 'places'], 'kind')) {
    const major = typeof metadata.version === 'string' && /^(\d+)\./.exec(metadata.version)
    if (metadata.name !== 'Protomaps Basemap' || !major || major[1] === '4') return 'protomaps-v4'
  }
  return 'unsupported'
}

async function readSchema(file: FileHandle, header: Buffer): Promise<MapSchema> {
  const length = header.readBigUInt64LE(32)
  const compression = header[97]
  if (length === 0n || length > METADATA_LIMIT ||
    (compression !== Compression.None && !(compression in decompress))) return 'unsupported'

  const bytes = Buffer.alloc(Number(length))
  const { bytesRead } = await file.read(bytes, 0, bytes.length, header.readBigUInt64LE(24))
  if (bytesRead !== bytes.length) return 'unsupported'

  try {
    const json = compression === Compression.None
      ? bytes
      : await decompress[compression as keyof typeof decompress](bytes, { maxOutputLength: METADATA_LIMIT })
    return classifySchema(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json)))
  } catch {
    return 'unsupported'
  }
}

export async function inspectVectorPmtiles(path: string): Promise<MapArchiveMetadata | null> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const archive = await readVectorHeader(file)
    if (!archive) return null
    const { header, ...viewport } = archive
    const schema = await readSchema(file, header)
    const messages = schema === 'unsupported' ? [unsupportedSchema] : []
    const supportedCompression = (value: number) =>
      value === Compression.None || value === Compression.Gzip || value === Compression.Unknown
    if (!supportedCompression(header[97]) || !supportedCompression(header[98])) {
      messages.push('The map viewer does not support this archive’s compression. Import a PMTiles archive that uses gzip or no compression.')
    }
    if (header[100] > header[101] || header[100] > 24) {
      messages.push('The archive has no usable zoom range. Import a PMTiles archive with tiles at zoom 24 or below.')
    }
    return {
      ...viewport,
      schema,
      ...(messages.length > 0 && { warning: messages.join(' ') }),
    }
  } finally {
    await file.close()
  }
}

export async function isValidVectorPmtiles(path: string): Promise<boolean> {
  return (await readVectorPmtilesCenter(path)) !== null
}

export async function readVectorPmtilesCenter(path: string): Promise<MapArchiveCenter | null> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    return (await readVectorHeader(file))?.center ?? null
  } finally {
    await file.close()
  }
}
