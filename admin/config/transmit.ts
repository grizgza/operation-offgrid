import { defineConfig } from '@adonisjs/transmit'
import app from '@adonisjs/core/services/app'
import { TransmitTransport } from '#services/transmit_transport'

export default defineConfig({
  pingInterval: '30s',
  transport: app.getEnvironment() === 'web' || process.argv[2] === 'queue:work'
    ? { driver: () => new TransmitTransport() }
    : null,
})
