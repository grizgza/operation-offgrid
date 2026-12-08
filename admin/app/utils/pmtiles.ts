import { constants } from 'node:fs'
import { open, type FileHandle } from 'node:fs/promises'
import { promisify } from 'node:util'
import { brotliDecompress, gunzip, zstdDecompress } from 'node:zlib'
import { Compression } from 'pmtiles'
import type { MapArchiveCenter, MapArchiveMetadata, MapSchema } from '../../types/maps.js'

const HEADER_SIZE = 127
const SECTION_OFFSETS = [8, 24, 40, 56]
const METADATA_LIMIT = 1024 ** 2
const decompress = {
  [Compression.Gzip]: promisify(gunzip),
  [Compression.Brotli]: promisify(brotliDecompress),
  [Compression.Zstd]: promisify(zstdDecompress),
}

const warnings: Record<Exclude<MapSchema, 'nomad-legacy'>, string> = {
  'protomaps-v4': 'Protomaps v4 requires a compatible map style. The installed N.O.M.A.D. style may render it incorrectly.',
  unsupported: 'Unrecognized vector layer schema. The installed N.O.M.A.D. style may render it incorrectly.',
}

/** Check the fixed v3 header and section bounds without loading archive data. */
async function readVectorHeader(file: FileHandle): Promise<{ header: Buffer; center: MapArchiveCenter } | null> {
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

  const width = (header.readInt32LE(110) - header.readInt32LE(102)) / 1e7
  const height = (header.readInt32LE(114) - header.readInt32LE(106)) / 1e7
  const span = Math.max(width, height)
  const regionZoom = span > 0 ? Math.floor(Math.log2(90 / span)) : suggestedZoom
  const zoom = Math.max(suggestedZoom, Math.min(header[101], 16, regionZoom))
  return { header, center: { longitude, latitude, zoom } }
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
    const schema = await readSchema(file, archive.header)
    const messages = schema === 'nomad-legacy' ? [] : [warnings[schema]]
    if (archive.header[97] === Compression.Brotli || archive.header[97] === Compression.Zstd) {
      messages.push('The map viewer does not support this archive’s internal compression.')
    }
    return {
      center: archive.center,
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
