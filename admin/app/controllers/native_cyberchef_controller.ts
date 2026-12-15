import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import { readFile, rm } from 'node:fs/promises'
import { isDocker } from '#config/runtime'
import { CyberChefError, nativeCyberChef } from '#services/native_cyberchef'
import { withOffgridCyberChefTheme } from '#services/cyberchef_theme'

// CyberChef's bundled Bombe help diagram is an animated data SVG.
const helpAnimation = "'sha256-4eKxokKWbTKlQp5EjSwiFDHlrBFXjxbRM3b9tWrfxYY='"
const policy = [
  "default-src 'none'",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: data:",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  "frame-src blob: data:",
  'object-src data:',
  "script-src-attr 'unsafe-hashes' 'sha256-Gz65svWgBbYrAHnd1zEMC1e9hTzTPI+y/F7RuhMYVtQ='",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

export default class NativeCyberChefController {
  async page({ inertia, response }: HttpContext) {
    if (isDocker) return response.notFound()
    return inertia.render('settings/cyberchef', { cyberChef: nativeCyberChef.info() })
  }

  async change({ request, response }: HttpContext) {
    if (isDocker) return response.notFound()

    try {
      switch (request.input('action')) {
        case 'download':
          return await nativeCyberChef.install()
        case 'import': {
          const upload = request.file('archive', { extnames: ['zip'], size: '100mb' })
          if (!upload?.isValid || !upload.tmpPath) {
            return response.badRequest({ error: 'Choose the official CyberChef ZIP archive up to 100 MiB' })
          }
          return await nativeCyberChef.install(upload.tmpPath)
        }
        case 'remove':
          if (request.input('confirmed') !== true) return response.badRequest({ error: 'Confirm CyberChef removal first' })
          return await nativeCyberChef.remove()
        default:
          return response.badRequest({ error: 'Unknown CyberChef action' })
      }
    } catch (error) {
      if (error instanceof CyberChefError) return response.badRequest({ error: error.message })
      logger.warn({ err: error }, 'CyberChef operation failed')
      return response.status(503).send({
        error: 'CyberChef could not be changed. Check available storage and connectivity, or import the verified ZIP.',
      })
    } finally {
      const uploads = Object.values(request.allFiles()).flat()
      await Promise.all(uploads.map(async (upload) => {
        if (!upload.tmpPath) return
        await rm(upload.tmpPath, { force: true }).catch((error: NodeJS.ErrnoException) => {
          logger.warn({ code: error.code }, 'Could not remove a temporary CyberChef upload')
        })
      }))
    }
  }

  async open({ inertia, response }: HttpContext) {
    if (isDocker) return response.notFound()
    const active = nativeCyberChef.installation()
    return inertia.render('data-tools', {
      workspaceUrl: active ? `/cyberchef/${active.directory}/CyberChef_v${active.version}.html` : null,
      version: active?.version ?? null,
    })
  }

  async asset({ params, response }: HttpContext) {
    if (isDocker || !Array.isArray(params['*'])) return response.notFound()
    const [directory, ...parts] = params['*'] as string[]
    const asset = await nativeCyberChef.asset(directory, parts)
    if (!asset) return response.notFound()

    response.header('Cache-Control', 'private, no-store')
    const scriptSources = ["'self'", "'wasm-unsafe-eval'", helpAnimation,
      ...asset.inlineScripts.map((hash) => `'sha256-${hash}'`)]
    const active = nativeCyberChef.installation()
    const entry = active && parts.length === 1 && parts[0] === `CyberChef_v${active.version}.html`
    // Only the verified entry point may be embedded by the same-origin workspace.
    const assetPolicy = entry ? policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'") : policy
    if (entry) response.header('X-Frame-Options', 'SAMEORIGIN')
    response.header('Content-Security-Policy', `${assetPolicy}; script-src ${scriptSources.join(' ')}`)
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    response.header('Referrer-Policy', 'no-referrer')
    if (entry) {
      const html = await readFile(asset.file, 'utf8')
      return response.type('text/html').send(withOffgridCyberChefTheme(html))
    }
    return response.download(asset.file, false)
  }
}
