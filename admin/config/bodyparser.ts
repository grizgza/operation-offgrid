import { paths } from '#config/runtime'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { defineConfig } from '@adonisjs/core/bodyparser'

const bodyParserConfig = defineConfig({
  /**
   * The bodyparser middleware will parse the request body
   * for the following HTTP methods.
   */
  allowedMethods: ['POST', 'PUT', 'PATCH', 'DELETE'],

  /**
   * Config for the "application/x-www-form-urlencoded"
   * content-type parser
   */
  form: {
    convertEmptyStringsToNull: true,
    types: ['application/x-www-form-urlencoded'],
  },

  /**
   * Config for the JSON parser
   */
  json: {
    convertEmptyStringsToNull: true,
    types: [
      'application/json',
      'application/json-patch+json',
      'application/vnd.api+json',
      'application/csp-report',
    ],
  },
  // Copyparty's up2k handshake is JSON sent as text/plain. The default text/*
  // parser consumes that stream before the file-sharing gateway can proxy it.
  // No N.O.M.A.D. endpoint consumes raw text bodies, so keep these streams raw.
  raw: {
    types: [],
  },

  /**
   * Config for the "multipart/form-data" content-type parser.
   * File uploads are handled by the multipart parser.
   */
  multipart: {
    /**
     * Enabling auto process allows bodyparser middleware to
     * move all uploaded files inside the tmp folder of your
     * operating system
     */
    autoProcess: true,
    tmpFileName: () => join(paths.temp, randomUUID()),
    convertEmptyStringsToNull: true,
    // Copyparty's reverse-proxied resumable uploads must remain a raw stream.
    processManually: ['/file-manager', '/file-manager/*'],

    /**
     * Maximum limit of data to parse including all files
     * and fields
     */
    // Multipart uploads are first streamed to a temporary file. Individual model routes
    // enforce a 4 GiB file limit; this request cap allows multipart framing overhead.
    limit: '5gb',
    types: ['multipart/form-data'],
  },
})

export default bodyParserConfig
