import { XMLParser } from 'fast-xml-parser'
import { RawListRemoteZimFilesResponse, RawRemoteZimFileEntry } from '../types/zim.js'

export function isRawListRemoteZimFilesResponse(obj: any): obj is RawListRemoteZimFilesResponse {
  if (!(obj && typeof obj === 'object' && 'feed' in obj)) {
    return false
  }
  if (!obj.feed || typeof obj.feed !== 'object') {
    return false
  }
  if (!('entry' in obj.feed)) {
    return true // entry is optional and may be missing if there are no results
  }

  if ('entry' in obj.feed && typeof obj.feed.entry !== 'object') {
    return false // If entry exists, it must be an object or array
  }

  return true
}

export function isRawRemoteZimFileEntry(obj: any): obj is RawRemoteZimFileEntry {
  return obj && typeof obj === 'object' && 'id' in obj && 'title' in obj && 'summary' in obj
}

/** Parse the OPDS acquisition feed and reject HTML challenge pages or malformed responses. */
export function parseRemoteCatalogPage(xml: string): { entries: RawRemoteZimFileEntry[]; total: number } | null {
  if (typeof xml !== 'string' || !/^\s*(?:<\?xml[^>]*>\s*)?<feed(?:\s|>)/.test(xml)) return null
  const parsed = new XMLParser({
    ignoreAttributes: false, attributeNamePrefix: '', textNodeName: '#text',
  }).parse(xml)
  if (!isRawListRemoteZimFilesResponse(parsed) ||
    typeof parsed.feed.totalResults !== 'number' || !Number.isFinite(parsed.feed.totalResults)) return null
  const entries = parsed.feed.entry ? [parsed.feed.entry].flat() : []
  return { entries, total: parsed.feed.totalResults }
}
