import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import type { MapArchiveCenter } from '../../types/maps.js'

const HEADER_SIZE = 127
const SECTION_OFFSETS = [8, 24, 40, 56]

/** Check the fixed v3 header and section bounds without loading archive data. */
export async function readVectorPmtilesCenter(path: string): Promise<MapArchiveCenter | null> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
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
    return { longitude, latitude, zoom }
  } finally {
    await file.close()
  }
}

export async function isValidVectorPmtiles(path: string): Promise<boolean> {
  return (await readVectorPmtilesCenter(path)) !== null
}
