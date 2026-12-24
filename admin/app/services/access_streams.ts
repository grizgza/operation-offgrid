import type { ServerResponse } from 'node:http'

const streams = new Set<ServerResponse>()

export function trackAccessStream(response: ServerResponse, deadline?: () => number | null) {
  streams.add(response)
  let timer: ReturnType<typeof setTimeout> | undefined
  const check = () => {
    const expires = deadline?.()
    if (expires == null || expires <= Date.now()) { response.end(); return }
    timer = setTimeout(check, Math.min(expires - Date.now() + 10, 2_147_483_647))
    timer.unref()
  }
  if (deadline) check()
  response.once('close', () => { streams.delete(response); if (timer) clearTimeout(timer) })
}

export function closeAccessStreams() {
  for (const response of streams) response.end()
  streams.clear()
}
