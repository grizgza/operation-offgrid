import env from '#start/env'
import { paths } from '#config/runtime'
import { join } from 'node:path'
import { defineConfig, stores } from '@adonisjs/session'

export default defineConfig({
  enabled: true,
  cookieName: 'nomad-session',
  clearWithBrowser: false,
  age: '24h',
  cookie: {
    path: '/',
    httpOnly: true,
    secure: env.get('NOMAD_SECURE_COOKIE', false),
    sameSite: 'lax',
  },
  store: 'file',
  stores: { file: stores.file({ location: join(paths.config, 'sessions') }) },
})
