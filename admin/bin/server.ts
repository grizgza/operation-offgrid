/*
|--------------------------------------------------------------------------
| HTTP server entrypoint
|--------------------------------------------------------------------------
|
| The "server.ts" file is the entrypoint for starting the AdonisJS HTTP
| server. Either you can run this file directly or use the "serve"
| command to run this file and monitor file changes
|
*/

import 'reflect-metadata'
import { createServer, type Server } from 'node:http'
import type { Socket } from 'node:net'
import { Ignitor, prettyPrintError } from '@adonisjs/core'

// A native production server must never bootstrap an accidental empty runtime.
// Fresh installations run migrations before starting this entrypoint.
if (process.platform === 'android' && !['development', 'test'].includes(process.env.NODE_ENV ?? '')) {
  const { verifyRuntimeIdentity } = await import('#services/runtime_identity')
  await verifyRuntimeIdentity({
    root: process.env.NOMAD_HOME,
    environment: process.env.NOMAD_ENV_FILE,
    database: process.env.DB_FILENAME,
  })
}

/**
 * URL to the application root. AdonisJS need it to resolve
 * paths to file and directories for scaffolding commands
 */
const APP_ROOT = new URL('../', import.meta.url)

/**
 * The importer is used to import files in context of the
 * application.
 */
const IMPORTER = (filePath: string) => {
  if (filePath.startsWith('./') || filePath.startsWith('../')) {
    return import(new URL(filePath, APP_ROOT).href)
  }
  return import(filePath)
}

const sockets = new Set<Socket>()
let registerListener: ((server: Server) => void) | undefined
let shutdownTimer: NodeJS.Timeout | undefined

new Ignitor(APP_ROOT, { importer: IMPORTER })
  .tap((app) => {
    app.booting(async () => {
      const { default: env } = await import('#start/env')
      const { readAccessSettings } = await import('#services/local_credentials')
      const { listenerHost, trackHttpListener } = await import('#services/access_network')
      registerListener = trackHttpListener
      const settings = await readAccessSettings()
      const host = listenerHost(settings.lanEnabled, settings.authEnabled, settings.unauthenticatedLanConfirmed)
      const port = env.get('PORT', 8080)
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be 1–65535')
      process.env.HOST = host
      process.env.PORT = String(port)
    })
    let stopPromise: Promise<void> | undefined
    const stop = () => {
      if (stopPromise) return stopPromise
      if (!shutdownTimer) {
        shutdownTimer = setTimeout(() => {
          for (const socket of sockets) socket.destroy()
        }, 5000).unref()
      }
      stopPromise = import('#services/native_inference_service')
        .then(({ NativeInferenceService }) => {
          NativeInferenceService.instance().interruptForShutdown()
          return import('#services/native_copyparty_service').then(async ({ nativeCopyparty }) => {
            await nativeCopyparty.shutdown()
            return app.terminate()
          })
        })
        .catch((error) => {
          console.error('Failed to interrupt native inference during shutdown:', error)
          return app.terminate()
        })
      return stopPromise
    }
    app.listen('SIGTERM', stop)
    app.listen('SIGINT', stop)
    app.ready(async () => {
      const { nativeCopyparty } = await import('#services/native_copyparty_service')
      app.terminating(() => nativeCopyparty.shutdown())
      await nativeCopyparty.autoStart()
      const { nativeKolibri } = await import('#services/native_kolibri_service')
      app.terminating(() => nativeKolibri.shutdown())
      void nativeKolibri.autoStart()
      const { startKiwixLan, stopKiwixLan } = await import('#services/kiwix_lan')
      startKiwixLan((error) => console.error('Kiwix LAN listener:', error.message))
      app.terminating(stopKiwixLan)
      try {
        const collectionManifestService = new (await import('#services/collection_manifest_service')).CollectionManifestService()
        await collectionManifestService.reconcileFromFilesystem()
      } catch (error) {
        // Catch and log any errors during reconciliation to prevent the server from crashing
        console.error('Error during collection manifest reconciliation:', error)
      }
    })
  })
  .httpServer()
  .start((handler) => {
    const server = createServer(handler)
    registerListener?.(server)
    server.on('connection', (socket) => {
      sockets.add(socket)
      socket.once('close', () => sockets.delete(socket))
    })
    return server
  })
  .catch((error) => {
    process.exitCode = 1
    prettyPrintError(error)
  })
