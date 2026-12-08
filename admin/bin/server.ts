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
import { createServer } from 'node:http'
import type { Socket } from 'node:net'
import { Ignitor, prettyPrintError } from '@adonisjs/core'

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
let shutdownTimer: NodeJS.Timeout | undefined

new Ignitor(APP_ROOT, { importer: IMPORTER })
  .tap((app) => {
    app.booting(async () => {
      const { default: env } = await import('#start/env')
      const { readAdministrator } = await import('#services/local_credentials')
      const host = env.get('HOST', '127.0.0.1')
      const port = env.get('PORT', 8080)
      if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be 1–65535')
      if (!['127.0.0.1', '::1', 'localhost'].includes(host)) {
        if (!env.get('NOMAD_ALLOW_LAN', false) || !(await readAdministrator())) {
          throw new Error('Non-loopback binding requires NOMAD_ALLOW_LAN=true and admin:setup')
        }
      }
      process.env.HOST = host
      process.env.PORT = String(port)
    })
    const stop = () => {
      if (!shutdownTimer) {
        shutdownTimer = setTimeout(() => {
          for (const socket of sockets) socket.destroy()
        }, 5000).unref()
      }
      return app.terminate()
    }
    app.listen('SIGTERM', stop)
    app.listen('SIGINT', stop)
    app.ready(async () => {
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
