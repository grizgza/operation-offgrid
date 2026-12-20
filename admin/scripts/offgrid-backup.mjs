#!/usr/bin/env node
import { readdir, stat } from 'node:fs/promises'
import { resolve, isAbsolute } from 'node:path'
import { stdin, stdout } from 'node:process'
import { adapterReport, createBackup, estimateBackup, sanitizedSummary, verifyBackup } from './backup-engine.mjs'

function parseArgs(argv) {
  const [command, ...rest] = argv
  const values = { command, stateFiles: [], externalReferences: [], serviceInventory: {} }
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i]
    if (!key.startsWith('--')) throw new Error('Unexpected argument')
    const name = key.slice(2)
    if (['passphrase', 'password', 'secret', 'key'].includes(name)) throw new Error('Secrets are accepted only through hidden interactive entry, never as command-line arguments')
    if (name === 'allow-production-backup') { values[name] = true; continue }
    if (name === 'auth-config-absent') { values.authConfigAbsent = true; continue }
    const value = rest[++i]
    if (!value || value.startsWith('--')) throw new Error(`Missing value for --${name}`)
    if (name === 'state-file' || name === 'state-file-external') {
      const split = value.indexOf('=')
      if (split < 1) throw new Error('--state-file requires category=/absolute/file')
      const path = value.slice(split + 1)
      if (!isAbsolute(path)) throw new Error('--state-file requires an absolute source path')
      values.stateFiles.push({ category: value.slice(0, split), path: resolve(path), include: true, userManagedRoot: name === 'state-file-external' })
    } else if (name === 'external') {
      const split = value.indexOf('=')
      if (split < 1) throw new Error('--external requires category=/absolute/path')
      if (!isAbsolute(value.slice(split + 1))) throw new Error('--external requires an absolute path')
      values.externalReferences.push({ category: value.slice(0, split), path: resolve(value.slice(split + 1)) })
    } else if (name === 'service-inventory') {
      if (!isAbsolute(value)) throw new Error('--service-inventory requires an absolute path')
      values.serviceInventory = value
    }
    else {
      if (['runtime-root', 'database', 'destination', 'authorized-root', 'application-root', 'termux-home', 'directory', 'file'].includes(name) && !isAbsolute(value)) throw new Error(`--${name} requires an absolute path`)
      values[name.replaceAll('-', '')] = value
    }
  }
  return values
}

async function readSecret(label) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') throw new Error('Secret entry requires an interactive terminal; passphrases are never accepted as command-line arguments')
  stdout.write(`${label}: `)
  const wasRaw = stdin.isRaw
  stdin.setRawMode(true)
  stdin.resume()
  let value = ''
  try {
    for await (const chunk of stdin) {
      for (const byte of chunk) {
        if (byte === 3) throw new Error('Cancelled')
        if (byte === 13 || byte === 10) { stdout.write('\n'); return value }
        if (byte === 8 || byte === 127) value = value.slice(0, -1)
        else if (byte >= 32 && byte <= 126) value += String.fromCharCode(byte)
      }
    }
    throw new Error('No passphrase was entered')
  } finally {
    stdin.setRawMode(wasRaw ?? false)
  }
}

function required(values, names) {
  for (const name of names) if (!values[name]) throw new Error(`Required option missing: --${name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`)
}

function help() {
  stdout.write(`OFFGRID independent state backup (local CLI only)\n\nCommands:\n  estimate --runtime-root DIR --database FILE [--state-file category=FILE] [--external category=PATH]\n  create   --runtime-root DIR --database FILE --destination DIR --authorized-root DIR [--application-root DIR] [--termux-home DIR] [--state-file category=FILE] [--state-file-external category=FILE] [--auth-config-absent] [--external category=PATH]\n  verify   --file FILE\n  summary  --file FILE\n  inventory --directory DIR\n\nPassphrases are entered interactively and are never command-line arguments. Production backup creation requires separate owner approval before invocation; --allow-production-backup is only a software guard, not that approval.\n`)
}

try {
  const values = parseArgs(process.argv.slice(2))
  if (!values.command || values.command === 'help' || values.command === '--help') { help(); process.exit(0) }
  if (values.command === 'inventory') {
    required(values, ['directory'])
    const entries = await readdir(resolve(values.directory), { withFileTypes: true })
    const result = []
    for (const entry of entries) if (entry.isFile() && entry.name.endsWith('.ogb')) result.push({ fileName: entry.name, bytes: (await stat(resolve(values.directory, entry.name))).size })
    stdout.write(`${JSON.stringify({ count: result.length, backups: result }, null, 2)}\n`)
  } else if (values.command === 'estimate') {
    required(values, ['runtimeRoot', 'database'])
    const estimate = await estimateBackup({ databasePath: resolve(values.database), stateFiles: values.stateFiles, externalReferences: values.externalReferences })
    stdout.write(`${JSON.stringify({ ...estimate, adapters: adapterReport() }, null, 2)}\n`)
  } else if (values.command === 'create') {
    required(values, ['runtimeRoot', 'database', 'destination', 'authorizedRoot', 'sourceRevision'])
    const termuxHome = values.termuxHome ? resolve(values.termuxHome) : process.env.PREFIX?.includes('/com.termux/') ? process.env.HOME : undefined
    const runtimePath = resolve(values.runtimeRoot)
    const runtimeWithinTermux = termuxHome && (runtimePath === resolve(termuxHome) || runtimePath.startsWith(`${resolve(termuxHome)}/`))
    if (runtimeWithinTermux && !values['allow-production-backup']) throw new Error('Production-root backup creation is gated; obtain separate owner approval and provide --allow-production-backup')
    const passphrase = await readSecret('Backup passphrase (12+ bytes)')
    const confirmation = await readSecret('Confirm backup passphrase')
    if (passphrase !== confirmation) throw new Error('Passphrases did not match')
    if (values.serviceInventory) values.serviceInventory = JSON.parse(await (await import('node:fs/promises')).readFile(resolve(values.serviceInventory), 'utf8'))
    const result = await createBackup({ ...values, runtimeRoot: runtimePath, databasePath: resolve(values.database), destination: resolve(values.destination), authorizedRoot: resolve(values.authorizedRoot), applicationRoot: values.applicationRoot ? resolve(values.applicationRoot) : undefined, termuxHome, passphrase, onProgress: (progress) => stdout.write(`progress ${progress.phase}${progress.completedPages !== undefined ? ` ${progress.completedPages}/${progress.totalPages} pages` : ''}${progress.completedBytes !== undefined ? ` ${progress.completedBytes} bytes` : ''}\n`) })
    stdout.write(`${JSON.stringify({ ...result, passphrase: undefined }, null, 2)}\n`)
  } else if (values.command === 'verify' || values.command === 'summary') {
    required(values, ['file'])
    const passphrase = await readSecret('Backup passphrase')
    const result = await verifyBackup({ filePath: resolve(values.file), passphrase })
    stdout.write(`${JSON.stringify(await sanitizedSummary(result), null, 2)}\n`)
  } else throw new Error('Unknown command')
} catch (error) {
  stdout.write(`Backup operation failed: ${error.message.replace(/(?:APP_KEY|passphrase|cookie|token)\s*[:=]\s*\S+/gi, '[redacted]')}\n`)
  process.exitCode = 1
}
