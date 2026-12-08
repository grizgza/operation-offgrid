import type { HttpContext } from '@adonisjs/core/http'
import { readAdministrator, verifyAdministrator } from '#services/local_credentials'

const attemptWindow = 60_000
let windowStart = 0
let attempts = 0

export default class AdminController {
  async show({ request, response, session }: HttpContext) {
    if (session.get('administrator') === true) return response.redirect('/home')
    const configured = await readAdministrator()
    response.header('Cache-Control', 'no-store')
    response.header('Content-Security-Policy', "default-src 'none'; form-action 'self'; frame-ancestors 'none'")
    return response.header('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>N.O.M.A.D. administrator</title><h1>N.O.M.A.D. administrator</h1>
${configured ? `<form method="post" action="/login">
<input type="hidden" name="_csrf" value="${request.csrfToken}">
<label>Password <input type="password" name="password" autocomplete="current-password" required></label>
<button>Sign in</button></form>` : '<p>Run the admin:setup command in the server terminal to create an administrator.</p>'}
</html>`)
  }

  async login({ request, response, session }: HttpContext) {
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
    if (!(await verifyAdministrator(request.input('password')))) {
      return response.unauthorized('Invalid credentials. Return to /login to try again.')
    }
    session.regenerate()
    session.put('administrator', true)
    return response.redirect('/home')
  }

  async logout({ response, session }: HttpContext) {
    session.clear()
    session.regenerate()
    return response.redirect('/login')
  }
}
