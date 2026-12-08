import type { FileEntry } from './files.js'

export type MapArchiveCenter = { longitude: number; latitude: number; zoom: number }
export type MapArchiveBounds = [west: number, south: number, east: number, north: number]
export type MapSchema = 'nomad-legacy' | 'protomaps-v4' | 'unsupported'
export type MapArchiveMetadata = {
  center: MapArchiveCenter
  bounds: MapArchiveBounds | null
  minZoom: number
  maxZoom: number
  schema: MapSchema
  warning?: string
}
export type MapArchive = Extract<FileEntry, { type: 'file' }> & MapArchiveMetadata
