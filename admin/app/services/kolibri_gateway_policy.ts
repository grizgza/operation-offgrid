import { isIPv4 } from 'node:net'

export const KOLIBRI_PORT = 39251
export const KOLIBRI_ZIP_PORT = 39252
export const KOLIBRI_BACKEND_PORT = 39253
// Kolibri serves ZIP content on this port on 127.0.0.2. The gateway
// uses the same port on the distinct loopback and LAN interface addresses.
export const KOLIBRI_ZIP_BACKEND_PORT = KOLIBRI_ZIP_PORT

export function kolibriFrameAncestors(parent: string, app: string, zip: boolean) {
  // Educational ZIPs can themselves contain frames on the ZIP origin.
  return zip ? parent + ' ' + app + " 'self'" : parent
}

export function kolibriAuthority(value: string | undefined, port: number, localAddresses: string[]) {
  if (!value) return null
  const match = /^(localhost|[0-9.]+):([0-9]+)$/i.exec(value)
  if (!match || Number(match[2]) !== port) return null
  const host = match[1].toLowerCase()
  if (host !== 'localhost' && (!isIPv4(host) || !(
    host === '127.0.0.1' || localAddresses.includes(host)
  ))) return null
  return host
}

export function selectedCookies(header: string | undefined, allowed: string[], firstOnly: string[] = []) {
  const selected = new Map<string, string>()
  for (const entry of (header ?? '').split(';')) {
    const part = entry.trim()
    const index = part.indexOf('=')
    if (index < 1) continue
    const name = part.slice(0, index)
    if (!allowed.includes(name)) continue
    if (selected.has(name)) {
      if (firstOnly.includes(name)) continue
      throw new Error('Duplicate security cookie')
    }
    selected.set(name, part)
  }
  return [...selected.values()].join('; ')
}

export function kolibriUpstreamCookies(zip: boolean, cookieHeader?: string) {
  // ZIP content is untrusted and remains isolated from Kolibri login state.
  return zip ? '' : selectedCookies(cookieHeader, ['kolibri', 'kolibri_csrftoken'], ['kolibri_csrftoken'])
}

export function permittedBrowserRequest(input: {
  method: string; origin?: string; referer?: string; fetchSite?: string; fetchDest?: string
  own: string; parent: string; other: string; zip: boolean; path: string
}) {
  const { method, origin, referer, fetchSite, fetchDest, own, parent, other, zip, path } = input
  // Sandboxed lesson documents use the ZIP origin (39252), but their bundled
  // media is stored by Kolibri's main application backend. Allow only the
  // checksum-addressed, read-only content files through that isolated origin.
  const contentStorage = kolibriContentStoragePath(path, zip) !== null
  if (!(contentStorage || (zip ? path.startsWith('/zip-lab/') : path.startsWith('/kolibri/')))) return false
  if (path.includes('\\') || /%(?:2e|2f|5c|00)/i.test(path) || path.split(/[/?]/).includes('..')) return false
  if (zip && !['GET', 'HEAD'].includes(method)) return false
  if (origin && origin !== own) return false
  if (contentStorage) {
    // Static Kolibri content files are read-only and are fetched by the
    // same-origin app. They still pass through the OFFGRID session check.
    if (!['GET', 'HEAD'].includes(method)) return false
    if (fetchSite === 'same-origin') return true
    if (fetchSite) return false
    try { return Boolean(referer && new URL(referer).origin === own) } catch { return false }
  }
  if (!['GET', 'HEAD'].includes(method)) return origin === own && fetchSite !== 'cross-site'
  if (fetchSite === 'same-origin') return true
  try {
    const refOrigin = referer ? new URL(referer).origin : ''
    // Fetch Metadata is absent on ordinary LAN HTTP in Chromium.
    if (!fetchSite && refOrigin === own) return true
    const source = zip ? other : parent
    return refOrigin === source && (fetchDest === 'iframe' || (!fetchSite && !fetchDest))
  } catch { return false }
}

/**
 * Kolibri 0.19.5 builds content file URLs from a two-level numeric shard and
 * the file's 32-character checksum. Its URL_PATH_PREFIX does not prefix these
 * ContentURL paths, so thumbnail and lesson media requests use this exact
 * root-relative route on the Kolibri origin.
 */
const KOLIBRI_CONTENT_STORAGE_PATH = /^\/content\/storage\/\d\/\d\/[a-f0-9]{32}(?:-data)?\.[0-9a-z]+$/i

/**
 * Newer Kolibri content renderers can emit the same checksum-addressed file
 * path below URL_PATH_PREFIX. Only the isolated ZIP gateway checks
 * this exact prefixed form; the application gateway keeps its existing route.
 */
export function kolibriContentStoragePath(path: string, zip = false) {
  const normalized = zip
    ? path.startsWith('/kolibri/') ? path.slice('/kolibri'.length) : null
    : path
  if (normalized === null) return null
  return KOLIBRI_CONTENT_STORAGE_PATH.test(normalized) ? path : null
}

export function isKolibriContentStoragePath(path: string) {
  return kolibriContentStoragePath(path) !== null
}

export function kolibriContentStorageRequestPath(rawPath: string, zip: boolean) {
  const path = rawPath.split('?')[0]
  // Strip the prefix for validation only. The beta application server requires it.
  if (!kolibriContentStoragePath(path, zip)) throw new Error('Invalid content path')
  return rawPath
}

export function scopedKolibriCookie(value: string) {
  const name = value.split('=', 1)[0].trim()
  if (!['kolibri', 'kolibri_csrftoken'].includes(name)) return null
  const parts = value.split(';').map((part) => part.trim())
  return [parts[0], ...parts.slice(1).filter((part) => !/^(?:domain|path)=/i.test(part)), 'Path=/kolibri/'].join('; ')
}
