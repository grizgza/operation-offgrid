import { closeAccessStreams } from '#services/access_streams'
import type { HttpContext } from '@adonisjs/core/http'
import { AccessSettingsError, readAccessSettings, updateAccessSettings, verifyAdministrator } from '#services/local_credentials'
import { boundToLan, configuredLan } from '#services/access_network'
import { activeAccessInfo, coreInstanceId, coreRestartAvailability, restartNeedsApply, requestCoreRestart } from '#services/core_restart_service'

const attemptWindow = 60_000
let windowStart = 0
let attempts = 0

export default class AdminController {
  async show({ request, response, session }: HttpContext) {
    const settings = await readAccessSettings()
    if (!settings.authEnabled || session.get('administrator') === settings.revision) {
      return response.redirect('/home')
    }
    response.header('Cache-Control', 'no-store')
    response.header('Content-Security-Policy', "default-src 'none'; form-action 'self'; frame-ancestors 'none'")
    return response.header('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Operation OFFGRID administrator</title><h1>Operation OFFGRID administrator</h1>
<form method="post" action="/login">
<input type="hidden" name="_csrf" value="${request.csrfToken}">
<label>Password <input type="password" name="password" autocomplete="current-password" required></label>
<button>Sign in</button></form>
</html>`)
  }

  async login({ request, response, session }: HttpContext) {
    const settings = await readAccessSettings()
    if (!settings.authEnabled) return response.redirect('/home')
    const now = Date.now()
    if (now - windowStart >= attemptWindow) {
      attempts = 0
      windowStart = now
    }
    if (attempts >= 10) {
      return response.header('Retry-After', String(Math.ceil((windowStart + attemptWindow - now) / 1000)))
        .status(429).send('Too many sign-in attempts. Try again shortly.')
    }
    attempts++
    if (!(await verifyAdministrator(request.input('password'), settings.passwordHash))) {
      return response.unauthorized('Invalid credentials. Return to /login to try again.')
    }
    session.regenerate()
    session.put('administrator', settings.revision)
    return response.redirect('/home')
  }

  async access({ inertia }: HttpContext) {
    const settings = await readAccessSettings()
    return inertia.render('settings/access', {
      access: {
        authEnabled: settings.authEnabled,
        hasPassword: Boolean(settings.passwordHash),
        lanEnabled: configuredLan(settings.lanEnabled),
        activeLan: boundToLan(),
        listeningAddress: activeAccessInfo().listeningAddress,
        localAccessAddress: activeAccessInfo().localAccessAddress,
        restartLogPath: activeAccessInfo().restartLogPath,
        restartAvailable: coreRestartAvailability().supported,
        restartRequired: restartNeedsApply(configuredLan(settings.lanEnabled), boundToLan()),
        instanceId: coreInstanceId,
        revision: settings.revision,
      },
    })
  }

  async updateAccess({ request, response, session }: HttpContext) {
    const settings = await readAccessSettings()
    if (settings.authEnabled && session.get('administrator') !== settings.revision) {
      return response.unauthorized({ error: 'Administrator authentication required' })
    }
    const { authEnabled, lanEnabled, confirmed, password, revision, restart } = request.only([
      'authEnabled', 'lanEnabled', 'confirmed', 'password', 'revision', 'restart',
    ])
    if (restart !== undefined && typeof restart !== 'boolean') return response.badRequest({ error: 'Invalid restart setting.' })
    if (revision !== settings.revision) return response.status(409).send({ error: 'Reload access settings and try again.' })
    if (restart === true && !coreRestartAvailability().supported) {
      return response.status(503).send({ error: 'Save & Restart is available in the managed Termux installation.' })
    }
    if (
      typeof authEnabled !== 'boolean' || typeof lanEnabled !== 'boolean' ||
      (password !== undefined && password !== null && typeof password !== 'string')
    ) {
      return response.badRequest({ error: 'Invalid access settings.' })
    }
    try {
      const updated = await updateAccessSettings(settings, {
        authEnabled, lanEnabled, confirmed: confirmed === true, password,
      }, boundToLan())
      if (restart === true) await requestCoreRestart()
      closeAccessStreams()
      session.clear()
      session.regenerate()
      return { authEnabled: updated.authEnabled, restartRequested: restart === true }
    } catch (error) {
      if (error instanceof AccessSettingsError) {
        return response.badRequest({ error: error.message })
      }
      throw error
    }
  }

  async logout({ response, session }: HttpContext) {
    session.clear()
    session.regenerate()
    return response.redirect('/login')
  }
}
