export type PlexCheckResult = {
  status: 'checking' | 'online' | 'offline' | 'authentication_required' | 'error'
  message?: string
}

type CacheEntry = { address: string; expiresAt: number; result: PlexCheckResult }

const CACHE_TTL_MS = 60_000
const cache = new Map<number, CacheEntry>()
const inFlight = new Map<string, Promise<PlexCheckResult>>()

/**
 * Cache reachability for one minute, while sharing any in-progress request for
 * the same saved server. The address is part of the key so editing a Plex card
 * immediately discards its previous result.
 */
export async function getCachedPlexAvailability(
  serverId: number,
  address: string,
  request: () => Promise<PlexCheckResult>,
  force = false,
  now: () => number = Date.now,
): Promise<PlexCheckResult> {
  const prior = cache.get(serverId)
  if (prior && prior.address !== address) cache.delete(serverId)

  const entry = cache.get(serverId)
  if (!force && entry && entry.expiresAt > now()) return entry.result

  let requestKey = address
  try { requestKey = new URL(address).origin } catch { /* invalid addresses are still deduplicated verbatim */ }
  const active = inFlight.get(requestKey)
  if (active) {
    const result = await active
    cache.set(serverId, { address, result, expiresAt: now() + CACHE_TTL_MS })
    return result
  }

  const pending = request()
    .then((result) => {
      cache.set(serverId, { address, result, expiresAt: now() + CACHE_TTL_MS })
      return result
    })
    .finally(() => inFlight.delete(requestKey))
  inFlight.set(requestKey, pending)
  return pending
}

/** Exported for deterministic tests and when a saved Plex card is removed. */
export function clearPlexAvailabilityCache(serverId?: number) {
  if (serverId === undefined) cache.clear()
  else cache.delete(serverId)
}

export const plexAvailabilityCacheTtlMs = CACHE_TTL_MS
