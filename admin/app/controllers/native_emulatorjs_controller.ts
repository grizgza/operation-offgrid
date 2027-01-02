import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { applicationRoot, isDocker } from '#config/runtime'
import { SystemService } from '#services/system_service'
import { readAccessSettings } from '#services/local_credentials'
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
  "manifest-src 'self'",
  "media-src 'self' blob: data:",
  "frame-src blob: data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ')
const libraryPolicy = [
  "default-src 'none'",
  // The library performs a same-document transition to the player after a
  // trusted game tap so that fullscreen can be requested before activation
  // expires. These capabilities match the separately served player policy.
  "script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "img-src 'self' blob: data:",
  "connect-src 'self' blob: data:",
  "font-src 'self' data:",
  "manifest-src 'self'",
  "media-src 'self' blob: data:",
  "frame-src blob: data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')

const playerPage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#1c2019"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="OFFGRID"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><link rel="manifest" href="/site.webmanifest"><title>Retro Gaming — Operation OFFGRID</title><link rel="stylesheet" href="/emulatorjs/player.css"></head>
<body><main><header><h1>Retro Gaming</h1><p>ROMs and BIOS files must be supplied separately where required.</p></header><p id="message" role="status" aria-live="polite">Loading game…</p><section id="emulator-shell" aria-label="Emulator"><nav id="player-toolbar" aria-label="Game controls"><a id="back-library" href="/retro-gaming">← Back to Library</a><button id="emulator-menu-toggle" type="button" hidden aria-label="Open emulator menu" aria-pressed="false">☰ Menu</button><button id="sound-activation" type="button" hidden aria-label="Enable game audio"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg><span>Enable Sound</span></button><button id="fullscreen" type="button" aria-label="Fullscreen" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/></svg><span>Fullscreen</span></button></nav><div id="game" aria-label="Game screen"></div><button id="loading-fullscreen-exit" class="loading-fullscreen-exit" type="button" hidden aria-label="Exit Fullscreen"><span aria-hidden="true">⛶</span><span>Exit Fullscreen</span></button><div id="game-activation" class="game-activation" hidden><div class="game-activation-card"><p>Ready when you are</p><button id="game-activation-button" type="button">Tap to Play</button></div></div></section><p id="license">EmulatorJS is licensed under GPL-3.0. Core licenses vary; ROMs and BIOS are supplied by the user.</p></main><button id="retro-diagnostics-toggle" type="button" hidden>Diagnostics</button><aside id="retro-diagnostics-panel" hidden aria-label="Retro Gaming diagnostics"><header><strong>Local diagnostics</strong><button id="retro-diagnostics-copy" type="button">Copy log</button><button id="retro-diagnostics-close" type="button" aria-label="Close diagnostics">Close</button></header><textarea id="retro-diagnostics-log" readonly aria-label="Diagnostic log"></textarea><button id="retro-diagnostics-disable" type="button">Turn off diagnostics</button></aside><section id="launch-overlay" role="status" aria-live="polite" aria-labelledby="launch-title"><div class="launch-card"><div class="launch-spinner" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="M16 17h16a9 9 0 0 1 8.7 11.3l-1 4a5 5 0 0 1-8.4 2.3L27 30h-6l-4.3 4.6a5 5 0 0 1-8.4-2.3l-1-4A9 9 0 0 1 16 17Z" stroke="currentColor" stroke-width="2.5"/><path d="M14 23v6m-3-3h6m16-1h.1m4 3h.1" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg></div><p class="launch-eyebrow">OPERATION OFFGRID · RETRO GAMING</p><h1 id="launch-title">Loading game…</h1><p id="launch-console"></p><p id="launch-stage">Loading game…</p><div class="launch-error" id="launch-error" hidden><p id="launch-error-message"></p><div class="launch-actions"><button id="retry-launch" type="button">Try Again</button><button id="error-back-library" type="button">Back to Library</button></div></div><button id="cancel-launch" class="launch-cancel" type="button">Cancel</button></div></section><script src="/emulatorjs/player.js" defer></script></body></html>`

async function getSharedStylesheet() {
  try {
    const manifest = JSON.parse(await readFile(join(applicationRoot, 'public/assets/.vite/manifest.json'), 'utf8')) as Record<string, { file?: string; css?: string[] }>
    const entry = manifest['inertia/retro-footer.tsx']
    const css = entry?.css?.[0] || manifest['inertia/app/app.tsx']?.css?.[0]
    const script = entry?.file
    const safe = (file: string | undefined, extension: string) => !!file && /^[\w./-]+$/.test(file) && !file.includes('..') && file.endsWith(extension)
    return {
      styles: safe(css, '.css') ? `<link id="offgrid-shared-styles" rel="stylesheet" href="/assets/${css}">` : '',
      script: safe(script, '.js') ? `<script type="module" src="/assets/${script}"></script>` : '',
    }
  } catch {
    return { styles: '', script: '' }
  }
}

const escapeAttribute = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const libraryPage = (sharedStyles: string, footerScript: string, version: string, authEnabled: boolean) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#1c2019"><title>Retro Gaming Library — Operation OFFGRID</title><script src="/branding/offgrid-appearance.js"></script>${sharedStyles}<link rel="stylesheet" href="/emulatorjs/library.css"></head>
<body><header class="library-shell-header"><a class="library-brand" href="/home" aria-label="Operation OFFGRID Command Center"><img id="retro-brand-logo" src="/branding/operation-offgrid-light-transparent.png" alt="Operation OFFGRID — Digital Basecamp"></a><a class="library-command-link" href="/home"><span aria-hidden="true">←</span><span class="library-command-full">Back to Command Center</span><span class="library-command-short">Command Center</span></a></header>
<main class="library"><header class="library-header"><div class="library-title"><div class="library-heading-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 9.5h11a4.5 4.5 0 0 1 4.35 5.67l-.5 2a2.5 2.5 0 0 1-4.2 1.15L15 16h-6l-2.15 2.32a2.5 2.5 0 0 1-4.2-1.15l-.5-2A4.5 4.5 0 0 1 6.5 9.5Z"/><path d="M7 12v4m-2-2h4m7-.5h.01m2 2h.01"/></svg></div><div class="library-heading-copy"><p class="library-eyebrow">Game library</p><h1>Retro Gaming</h1><p class="library-description">Browse and play your offline game collection across configured storage locations.</p></div></div><button id="rescan" class="library-primary-action" type="button"><svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.4-3"/></svg><span>Rescan Library</span></button></header>
<section class="library-toolbar" aria-label="Search and filter games"><input id="search" type="search" placeholder="Search games" aria-label="Search games"><select id="location" aria-label="Storage location"><option value="">All storage</option></select><select id="sort" aria-label="Sort games"><option value="title">Alphabetical</option><option value="recent">Recently played</option></select><div class="view-toggle"><button id="grid-view" type="button" aria-pressed="true">Grid</button><button id="list-view" type="button" aria-pressed="false">List</button></div></section>
<section class="artwork-tools" aria-label="Artwork downloads"><button id="download-artwork" type="button">Download Missing Artwork</button><select id="artwork-console" aria-label="Artwork download console"><option value="">All consoles</option><option value="nes">NES</option><option value="snes">Super Nintendo</option><option value="segaMD">Sega Genesis</option><option value="gb">Game Boy</option><option value="gbc">Game Boy Color</option><option value="gba">Game Boy Advance</option></select><label><input id="artwork-replace" type="checkbox"> Replace existing artwork</label><button id="cancel-artwork" type="button" hidden>Cancel</button><button id="retry-artwork" type="button" hidden>Retry failed</button><progress id="artwork-progress" max="1" value="0" hidden></progress><p id="artwork-status" role="status" aria-live="polite"></p></section>
<nav id="categories" class="categories" aria-label="Library categories"></nav><p id="library-status" role="status">Loading library…</p><p id="library-diagnostics" role="note" hidden></p><section id="games" class="games" aria-live="polite"></section><button id="load-more" class="load-more" type="button" hidden>Load more</button>
<div class="library-notes"><a href="/file-manager/ROMs/" target="_blank" rel="noopener noreferrer">Manage ROMs in File Sharing</a><span>Games and downloaded artwork stay on their original storage volume. No ROMs are copied.</span><span>Libretro thumbnail art is copyrighted by respective publishers/developers; each downloaded image links to its upstream source.</span></div></main><div id="offgrid-retro-footer" data-version="${escapeAttribute(version)}" data-auth="${authEnabled}"></div>${footerScript}<script src="/emulatorjs/library.js" defer></script></body></html>`

export default class NativeEmulatorJSController {
  async page({ response }: HttpContext) {
    if (isDocker) return response.notFound()
    if (!nativeEmulatorJS.installation()) return response.redirect('/settings/emulatorjs')
    response.header('Content-Type', 'text/html; charset=utf-8')
    response.header('Cache-Control', 'private, no-store, max-age=0')
    response.header('Content-Security-Policy', libraryPolicy)
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    response.header('Referrer-Policy', 'no-referrer')
    response.header('X-Content-Type-Options', 'nosniff')
    const assets = await getSharedStylesheet()
    const { authEnabled } = await readAccessSettings()
    return response.send(libraryPage(assets.styles, assets.script, SystemService.getAppVersion(), authEnabled))
  }

  async playerPage({ response }: HttpContext) {
    if (isDocker) return response.notFound()
    if (!nativeEmulatorJS.installation()) return response.redirect('/settings/emulatorjs')
    response.header('Content-Type', 'text/html; charset=utf-8')
    response.header('Cache-Control', 'private, no-store, max-age=0')
    response.header('Content-Security-Policy', policy)
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    response.header('Referrer-Policy', 'no-referrer')
    response.header('X-Content-Type-Options', 'nosniff')
    return response.send(playerPage)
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
        case 'dependency':
          if (request.input('confirmed') !== true) return response.badRequest({ error: 'Confirm Termux dependency installation first.' })
          return await nativeEmulatorJS.provisionDependency()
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
    const consoleIcons = ['nes', 'snes', 'genesis', 'gb', 'gbc', 'gba'].map((console) => `console-${console}-v1.webp`)
    if (!['player.js', 'player.css', 'library.js', 'library.css', ...consoleIcons].includes(name)) return response.notFound()
    if (consoleIcons.includes(name)) {
      response.header('Cache-Control', 'private, max-age=31536000, immutable')
      response.header('Cross-Origin-Resource-Policy', 'same-origin')
      response.header('X-Content-Type-Options', 'nosniff')
      response.header('Content-Type', 'image/webp')
      return response.download(join(applicationRoot, 'resources/native/emulatorjs', name), false)
    }
    response.header('Cache-Control', 'private, no-store, max-age=0')
    response.header('Content-Security-Policy', name.startsWith('library.') ? libraryPolicy : policy)
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    response.header('X-Content-Type-Options', 'nosniff')
    return response.download(join(applicationRoot, 'resources/native/emulatorjs', name), false)
  }

  async roms({ request, response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    const path = request.qs().path
    const locationId = request.qs().locationId
    const core = request.qs().core
    // A direct player launch only needs to validate and stat its one selected ROM.
    // Avoid walking thousands of files in the library just to show the loading screen.
    if (typeof path === 'string' && typeof locationId === 'string' && typeof core === 'string' && Object.hasOwn(emulatorJSCores, core)) {
      const direct = await nativeEmulatorJS.romFile(path, locationId)
      if (!direct) return response.notFound({ error: 'That game is no longer available in its storage location.' })
      return { roms: [{ id: '', path, name: direct.name, title: direct.name, size: direct.size, core, console: core, extension: direct.name.split('.').pop()?.toUpperCase() ?? '', locationId, locationLabel: locationId, artworkPath: null, favorite: false, lastPlayedAt: null, available: true }], installation: nativeEmulatorJS.installation()?.directory ?? null }
    }
    return { roms: await nativeEmulatorJS.roms(), installation: nativeEmulatorJS.installation()?.directory ?? null }
  }

  async library({ request, response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    const q = request.qs()
    return nativeEmulatorJS.library({ search: typeof q.search === 'string' ? q.search : undefined, console: typeof q.console === 'string' ? q.console : undefined, locationId: typeof q.locationId === 'string' ? q.locationId : undefined, view: q.view === 'favorites' || q.view === 'recent' ? q.view : 'all', sort: q.sort === 'recent' ? 'recent' : 'title', offset: Number(q.offset) || 0, limit: Number(q.limit) || 48, cursor: typeof q.cursor === 'string' ? q.cursor : undefined })
  }

  async libraryAction({ request, response, params }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    const action = request.input('action')
    const id = String(params.id ?? '')
    if (action === 'favorite') {
      const favorite = request.input('favorite')
      if (typeof favorite !== 'boolean') return response.badRequest({ error: 'Choose whether this game is a favorite.' })
      return response.ok({ updated: await nativeEmulatorJS.setFavorite(id, favorite) })
    }
    if (action === 'play') {
      const game = await nativeEmulatorJS.markPlayed(id)
      if (!game) return response.notFound({ error: 'This game is no longer available in its storage location.' })
      const rom = await nativeEmulatorJS.romFile(game.path, game.locationId)
      if (!rom) return response.notFound({ error: 'This game storage is currently unavailable.' })
      const boot = new URLSearchParams({ rom: game.path, core: game.core, locationId: game.locationId, launch: randomUUID(), from: 'library' })
      return response.ok({ url: `/retro-gaming/launch?${boot.toString()}` })
    }
    return response.badRequest({ error: 'Unknown library action.' })
  }

  async librarySettings({ request, response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    try { return response.ok({ preferences: nativeEmulatorJS.setPreferences(request.input('preferences')) }) }
    catch (error) { return response.badRequest({ error: error instanceof Error ? error.message : 'Invalid library preferences.' }) }
  }

  async rescan({ response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    await nativeEmulatorJS.requestLibraryScan(true)
    return response.ok(await nativeEmulatorJS.library())
  }

  async artworkJob({ response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    return response.ok({ job: nativeEmulatorJS.artworkDownloadStatus() })
  }

  async artworkCandidates({ params, response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    try { return response.ok(await nativeEmulatorJS.artworkCandidates(String(params.id ?? ''))) }
    catch (error) {
      if (error instanceof EmulatorJSError) return response.status(400).send({ error: error.message })
      logger.warn({ err: error }, 'Retro gaming artwork candidates could not be loaded')
      return response.status(503).send({ error: 'Artwork candidates could not be loaded. Check internet access and storage availability.' })
    }
  }

  async artworkSelect({ params, request, response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    const filename = request.input('filename')
    if (typeof filename !== 'string') return response.badRequest({ error: 'Choose an artwork candidate.' })
    try { return response.ok(await nativeEmulatorJS.selectArtwork(String(params.id ?? ''), filename, request.input('replace') === true)) }
    catch (error) {
      if (error instanceof EmulatorJSError) return response.status(400).send({ error: error.message })
      logger.warn({ err: error }, 'Retro gaming artwork selection failed')
      return response.status(503).send({ error: 'The selected artwork could not be downloaded. Check internet and storage availability.' })
    }
  }

  async artworkDownload({ request, response }: HttpContext) {
    if (isDocker) return response.status(503).send({ error: 'Native EmulatorJS is unavailable in Docker mode.' })
    const action = request.input('action')
    try {
      if (action === 'cancel') return response.ok({ cancelled: nativeEmulatorJS.cancelArtworkDownload(), job: nativeEmulatorJS.artworkDownloadStatus() })
      if (action !== 'download' && action !== 'retry') return response.badRequest({ error: 'Choose an artwork download or retry action.' })
      const scope = action === 'retry' ? 'retry' : request.input('scope')
      const job = await nativeEmulatorJS.startArtworkDownload({
        scope,
        console: request.input('console'),
        gameId: request.input('gameId'),
        replace: request.input('replace') === true,
      })
      return response.accepted({ job })
    } catch (error) {
      if (error instanceof EmulatorJSError) return response.status(error.message.includes('already running') ? 409 : 400).send({ error: error.message })
      logger.warn({ err: error }, 'Retro gaming artwork download could not start')
      return response.status(503).send({ error: 'Artwork download could not start. Check internet access, GitHub availability, storage access, and free space.' })
    }
  }

  async artwork({ params, request, response }: HttpContext) {
    if (isDocker) return response.notFound()
    const art = await nativeEmulatorJS.artworkFile(String(params.id ?? ''))
    if (!art) return response.notFound()
    const types: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }
    response.header('Content-Type', types[art.type] ?? 'application/octet-stream')
    const etag = art.etag
    response.header('ETag', etag)
    response.header('Cache-Control', 'private, max-age=300')
    if (request.header('if-none-match') === etag) return response.status(304).send('')
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('Content-Security-Policy', "default-src 'none'; sandbox")
    return response.stream(createReadStream(art.file))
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
    nativeEmulatorJS.markPlayedPath(path, typeof locationId === 'string' ? locationId : 'internal-shared')
    const boot = new URLSearchParams({ rom: path, core: requestedCore, locationId: typeof locationId === 'string' ? locationId : 'internal-shared', launch: randomUUID() })
    if (request.qs().from === 'library') boot.set('from', 'library')
    if (request.qs().fullscreen === '1') boot.set('fullscreen', '1')
    if (request.qs().spa === '1') boot.set('spa', '1')
    response.header('Cache-Control', 'private, no-store, max-age=0')
    response.header('Referrer-Policy', 'no-referrer')
    return response.redirect(`/retro-gaming/player?${boot.toString()}`)
  }
}
