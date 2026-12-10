import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import { applicationRoot, isDocker } from '#config/runtime'
import { EmulatorJSError, emulatorJSCores, nativeEmulatorJS } from '#services/native_emulatorjs'

const policy = [
  "default-src 'none'",
  // EmulatorJS builds its checksum-pinned core worker from a local Blob and uses inline style attributes.
  "script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: data:",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  "frame-src blob: data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ')

const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>Retro Gaming — N.O.M.A.D.</title><link rel="stylesheet" href="/emulatorjs/player.css"></head>
<body><main><header><a href="/home">← Command Center</a><h1>Retro Gaming</h1><p>Choose a game from your shared ROM storage. ROMs and BIOS files must be provided separately where required.</p></header><section id="launcher"><label for="rom">Game</label><select id="rom"><option value="">Loading shared ROMs…</option></select><label for="core">Emulator core</label><select id="core"></select><button id="start" type="button" disabled>Load Game</button></section><p id="message" role="status">Loading local player…</p><div id="game" aria-label="Game screen"></div><p id="license">EmulatorJS is licensed under GPL-3.0. Core licenses vary; ROMs and BIOS are supplied by the user.</p></main><script src="/emulatorjs/player.js" defer></script></body></html>`

export default class NativeEmulatorJSController {
  async page({ response }: HttpContext) {
    if (isDocker) return response.notFound()
    if (!nativeEmulatorJS.installation()) return response.redirect('/settings/emulatorjs')
    response.header('Content-Type', 'text/html; charset=utf-8')
    response.header('Cache-Control', 'private, no-store, max-age=0')
    response.header('Content-Security-Policy', policy)
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    response.header('Referrer-Policy', 'no-referrer')
    response.header('X-Content-Type-Options', 'nosniff')
    return response.send(page)
  }

  async settings({ inertia, response }: HttpContext) {
    if (isDocker) return response.notFound()
    return inertia.render('settings/emulatorjs', { emulatorJS: await nativeEmulatorJS.info(), roms: await nativeEmulatorJS.roms() })
  }

  async info({ response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    return { ...(await nativeEmulatorJS.info()), roms: await nativeEmulatorJS.roms() }
  }

  async change({ request, response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    try {
      switch (request.input('action')) {
        case 'install': return await nativeEmulatorJS.install()
        case 'import': {
          const upload = request.file('archive', { extnames: ['7z'], size: '400mb' })
          if (!upload?.isValid || !upload.tmpPath) return response.badRequest({ error: 'Choose the official EmulatorJS 4.2.3 .7z archive, up to 400 MiB.' })
          return await nativeEmulatorJS.install(upload.tmpPath)
        }
        case 'remove':
          if (request.input('confirmed') !== true) return response.badRequest({ error: 'Confirm EmulatorJS removal first.' })
          return await nativeEmulatorJS.remove()
        default: return response.badRequest({ error: 'Unknown EmulatorJS action.' })
      }
    } catch (error) {
      if (error instanceof EmulatorJSError) return response.badRequest({ error: error.message })
      logger.warn({ err: error }, 'EmulatorJS operation failed')
      return response.status(503).send({ error: 'EmulatorJS could not be changed. Check available storage, connectivity, and the Termux 7z extractor.' })
    }
  }

  async asset({ params, response }: HttpContext) {
    if (isDocker || !Array.isArray(params['*'])) return response.notFound()
    const [directory, ...parts] = params['*'] as string[]
    const asset = await nativeEmulatorJS.asset(directory, parts)
    if (!asset) return response.notFound()
    response.header('Cache-Control', 'private, max-age=31536000, immutable')
    response.header('Content-Security-Policy', policy)
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    response.header('Referrer-Policy', 'no-referrer')
    response.header('X-Content-Type-Options', 'nosniff')
    return response.download(asset.file, false)
  }

  async playerAsset({ params, response }: HttpContext) {
    if (isDocker) return response.notFound()
    const name = params.name
    if (!['player.js', 'player.css'].includes(name)) return response.notFound()
    response.header('Cache-Control', 'private, no-cache, must-revalidate')
    response.header('Content-Security-Policy', policy)
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    response.header('X-Content-Type-Options', 'nosniff')
    return response.download(join(applicationRoot, 'resources/native/emulatorjs', name), false)
  }

  async roms({ response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    return { roms: await nativeEmulatorJS.roms(), installation: nativeEmulatorJS.installation()?.directory ?? null }
  }

  async rom({ request, response }: HttpContext) {
    if (isDocker) return response.notFound()
    const path = request.qs().path
    const locationId = request.qs().locationId
    if (typeof path !== 'string') return response.notFound()
    const rom = await nativeEmulatorJS.romFile(path, typeof locationId === 'string' ? locationId : undefined)
    if (!rom) return response.notFound()
    const range = request.header('range')
    let start = 0
    let end = Math.max(0, rom.size - 1)
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range)
      if (!match || (!match[1] && !match[2])) return response.status(416).header('Content-Range', `bytes */${rom.size}`).send('Range Not Satisfiable')
      if (match[1]) {
        start = Number(match[1])
        if (match[2]) end = Math.min(end, Number(match[2]))
      } else {
        const suffix = Number(match[2])
        if (!Number.isFinite(suffix) || suffix <= 0) return response.status(416).header('Content-Range', `bytes */${rom.size}`).send('Range Not Satisfiable')
        start = Math.max(0, rom.size - suffix)
      }
      if (start > end || start >= rom.size) return response.status(416).header('Content-Range', `bytes */${rom.size}`).send('Range Not Satisfiable')
      response.status(206).header('Content-Range', `bytes ${start}-${end}/${rom.size}`)
    }
    response.header('Accept-Ranges', 'bytes')
    response.header('Content-Length', String(end - start + 1))
    response.header('Content-Type', 'application/octet-stream')
    response.header('Content-Disposition', `inline; filename="${rom.name.replace(/["\\\r\n]/g, '_')}"`)
    response.header('Cache-Control', 'private, no-store')
    response.header('X-Content-Type-Options', 'nosniff')
    return response.stream(createReadStream(rom.file, { start, end }))
  }

  async launch({ request, response }: HttpContext) {
    if (isDocker || !nativeEmulatorJS.installation()) return response.notFound()
    const path = request.qs().rom
    const requestedCore = request.qs().core
    const locationId = request.qs().locationId
    if (typeof path !== 'string' || typeof requestedCore !== 'string' || !Object.hasOwn(emulatorJSCores, requestedCore)) return response.badRequest({ error: 'Choose a valid game and emulator core.' })
    const rom = await nativeEmulatorJS.romFile(path, typeof locationId === 'string' ? locationId : undefined)
    if (!rom) return response.notFound({ error: 'That ROM is unavailable in the shared ROM folder.' })
    const boot = new URLSearchParams({ rom: path, core: requestedCore, locationId: typeof locationId === 'string' ? locationId : 'internal-shared', launch: randomUUID() })
    response.header('Cache-Control', 'private, no-store, max-age=0')
    response.header('Referrer-Policy', 'no-referrer')
    return response.redirect(`/retro-gaming?${boot.toString()}`)
  }
}
