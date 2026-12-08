import type { ServerResponse } from 'node:http'

const streams = new Set<ServerResponse>()

export function trackAccessStream(response: ServerResponse) {
  streams.add(response)
  response.once('close', () => streams.delete(response))
}

export function closeAccessStreams() {
  for (const response of streams) response.end()
  streams.clear()
}
