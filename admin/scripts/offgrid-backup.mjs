#!/usr/bin/env node
import { readdir, stat } from 'node:fs/promises'
import { resolve, isAbsolute } from 'node:path'
import { stdout } from 'node:process'
import { readSecret } from './backup-prompt.mjs'
import { adapterReport, createBackup, estimateBackup, freshRecoveryProfile, inspectRestore, restoreBackup, sanitizedSummary, targetCompatibilityProfile, verifyBackup } from './backup-engine.mjs'

function parseArgs(argv) {
  const [command, ...rest] = argv
  const values = { command, stateFiles: [], externalReferences: [], serviceInventory: {}, serviceSnapshots: null, protectedRoots: [], targetRuntime: {}, targetServices: {} }
  for (let i = 0; i < rest.length; i++) {
    const key = rest[i]
    if (!key.startsWith('--')) throw new Error('Unexpected argument')
    const name = key.slice(2)
    if (['passphrase', 'password', 'secret', 'key'].includes(name)) throw new Error('Secrets are accepted only through hidden interactive entry, never as command-line arguments')
    if (name === 'allow-production-backup') { values[name] = true; continue }
    if (name === 'auth-config-absent') { values.authConfigAbsent = true; continue }
    if (name === 'protected-root') {
      const value = rest[++i]
      if (!value || !isAbsolute(value)) throw new Error('--protected-root requires an absolute path')
      values.protectedRoots.push(resolve(value))
      continue
    }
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
    } else if (name === 'service-snapshots') {
      if (!isAbsolute(value)) throw new Error('--service-snapshots requires an absolute path')
      values.serviceSnapshots = value
    } else if (name === 'target-runtime-profile') {
      if (!isAbsolute(value)) throw new Error('--target-runtime-profile requires an absolute path')
      values.targetRuntimeProfile = value
    } else if (name === 'target-service-profile') {
      if (!isAbsolute(value)) throw new Error('--target-service-profile requires an absolute path')
      values.targetServices = value
    }
    else {
      if (['runtime-root', 'database', 'destination', 'authorized-root', 'application-root', 'termux-home', 'directory', 'file', 'target', 'temp-root'].includes(name) && !isAbsolute(value)) throw new Error(`--${name} requires an absolute path`)
      const targetKeys = {
        'target-platform': 'platform', 'target-architecture': 'architecture', 'target-node-major': 'nodeMajor',
        'target-native-abi': 'nativeModuleAbi', 'target-revision': 'revision',
        'target-database-user-version': 'databaseUserVersion', 'target-migration-ledger-rows': 'migrationLedgerRows',
        'target-migration-ledger-sha256': 'migrationLedgerSha256',
      }
      if (targetKeys[name]) values.targetRuntime[targetKeys[name]] = value
      else {
        const aliases = { 'runtime-root': 'runtimeRoot', 'authorized-root': 'authorizedRoot', 'application-root': 'applicationRoot', 'termux-home': 'termuxHome', 'source-revision': 'sourceRevision', 'temp-root': 'tempRoot', 'available-bytes': 'availableBytes', 'temp-available-bytes': 'tempAvailableBytes' }
        values[aliases[name] ?? name.replaceAll('-', '')] = value
      }
    }
  }
  return values
}

function required(values, names) {
  for (const name of names) if (!values[name]) throw new Error(`Required option missing: --${name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`)
}

function help() {
  stdout.write(`OFFGRID independent state backup and restoration (local CLI only)\n\nCommands:\n  estimate --runtime-root DIR --database FILE [--state-file category=FILE] [--service-snapshots JSON] [--external category=PATH]\n  create   --runtime-root DIR --database FILE --destination DIR --authorized-root DIR [--application-root DIR] [--termux-home DIR] [--state-file category=FILE] [--state-file-external category=FILE] [--service-snapshots JSON] [--service-inventory JSON] [--auth-config-absent] [--external category=PATH]\n  verify   --file FILE\n  summary  --file FILE\n  inventory --directory DIR\n  fresh-recovery-profile --file FILE --database FRESH_DB --revision VERIFIED_REVISION --output-profile NEW_FILE\n  target-profile --database FILE --revision VERIFIED_REVISION [--architecture ARCH]\n  plan-restore --file FILE --target NEW_DIR --authorized-root ISOLATED_ROOT --protected-root PRODUCTION_DIR [target compatibility options] [--target-service-profile JSON]\n  restore --file FILE --target NEW_DIR --authorized-root ISOLATED_ROOT --protected-root PRODUCTION_DIR --confirm RESTORE-CODE [target compatibility options] [--target-service-profile JSON]\n\nKolibri snapshots accept version-pinned offline dbbackup artifacts and stage inactive for same-device restoration. Copyparty config stages inactive with exact-version matching. Redis is represented only by a quiesced all-queues-empty attestation; recovery creates clean Redis and never replays AOF/RDB. The engine never runs dbrestore, provisions or activates services.\nTarget compatibility options (all required): --target-platform --target-architecture --target-node-major --target-native-abi --target-revision --target-database-user-version --target-migration-ledger-rows --target-migration-ledger-sha256.\nPassphrases are entered interactively and are never command-line arguments. Restore writes isolated application state only; it never installs code, migrates a database, starts services or activates production.\n`)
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
  } else if (values.command === 'fresh-recovery-profile') {
    required(values, ['file', 'database', 'revision', 'outputprofile'])
    if (!isAbsolute(values.outputprofile)) throw new Error('--output-profile requires an absolute path')
    const passphrase = await readSecret('Backup passphrase')
    const result = await freshRecoveryProfile({ filePath: resolve(values.file), databasePath: resolve(values.database),
      revision: values.revision, passphrase, tempRoot: values.tempRoot })
    await (await import('node:fs/promises')).writeFile(values.outputprofile, JSON.stringify(result, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
    stdout.write('Authenticated recovery profile written to the selected new file.\n')
  } else if (values.command === 'target-profile') {
    required(values, ['database', 'revision'])
    const profile = await targetCompatibilityProfile({ databasePath: resolve(values.database), revision: values.revision, architecture: values.architecture ?? process.arch })
    stdout.write(`${JSON.stringify(profile, null, 2)}\n`)
  } else if (values.command === 'estimate') {
    required(values, ['runtimeRoot', 'database'])
    if (values.serviceSnapshots) {
      const parsed = JSON.parse(await (await import('node:fs/promises')).readFile(resolve(values.serviceSnapshots), 'utf8'))
      values.serviceSnapshots = Array.isArray(parsed) ? parsed : parsed.snapshots
    }
    const estimate = await estimateBackup({ databasePath: resolve(values.database), stateFiles: values.stateFiles, externalReferences: values.externalReferences, serviceSnapshots: values.serviceSnapshots ?? [] })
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
    const fs = await import('node:fs/promises')
    if (values.serviceInventory) values.serviceInventory = JSON.parse(await fs.readFile(resolve(values.serviceInventory), 'utf8'))
    if (values.serviceSnapshots) {
      const parsed = JSON.parse(await fs.readFile(resolve(values.serviceSnapshots), 'utf8'))
      values.serviceSnapshots = Array.isArray(parsed) ? parsed : parsed.snapshots
    }
    const result = await createBackup({ ...values, runtimeRoot: runtimePath, databasePath: resolve(values.database), destination: resolve(values.destination), authorizedRoot: resolve(values.authorizedRoot), applicationRoot: values.applicationRoot ? resolve(values.applicationRoot) : undefined, termuxHome, passphrase, onProgress: (progress) => stdout.write(`progress ${progress.phase}${progress.completedPages !== undefined ? ` ${progress.completedPages}/${progress.totalPages} pages` : ''}${progress.completedBytes !== undefined ? ` ${progress.completedBytes} bytes` : ''}\n`) })
    stdout.write(`${JSON.stringify({ ...result, passphrase: undefined }, null, 2)}\n`)
  } else if (values.command === 'verify' || values.command === 'summary') {
    required(values, ['file'])
    const passphrase = await readSecret('Backup passphrase')
    const result = await verifyBackup({ filePath: resolve(values.file), passphrase })
    stdout.write(`${JSON.stringify(await sanitizedSummary(result), null, 2)}\n`)
  } else if (values.command === 'plan-restore' || values.command === 'restore') {
    required(values, ['file', 'target', 'authorizedRoot'])
    if (values.command === 'restore') required(values, ['confirm'])
    if (values.targetRuntimeProfile) {
      const fs = await import('node:fs/promises')
      const document = JSON.parse(await fs.readFile(values.targetRuntimeProfile, 'utf8'))
      values.targetRuntime = document.profile ?? document
    }
    const targetFields = ['platform', 'architecture', 'nodeMajor', 'nativeModuleAbi', 'revision', 'databaseUserVersion', 'migrationLedgerRows', 'migrationLedgerSha256']
    for (const field of targetFields) if (!values.targetRuntime[field]) throw new Error(`Required target compatibility option missing: ${field}`)
    const protectedRoots = values.protectedRoots.length ? values.protectedRoots : process.env.NOMAD_HOME ? [resolve(process.env.NOMAD_HOME)] : []
    if (!protectedRoots.length) throw new Error('At least one --protected-root or NOMAD_HOME is required for isolated restore safety')
    if (values.targetServices) values.targetServices = typeof values.targetServices === 'string' ? JSON.parse(await (await import('node:fs/promises')).readFile(resolve(values.targetServices), 'utf8')) : values.targetServices
    const passphrase = await readSecret('Backup passphrase')
    const options = { filePath: resolve(values.file), passphrase, target: resolve(values.target), authorizedRoot: resolve(values.authorizedRoot), protectedRoots, targetRuntime: values.targetRuntime, targetServices: values.targetServices, tempRoot: values.tempRoot ? resolve(values.tempRoot) : undefined }
    if (values.command === 'plan-restore') {
      const plan = await inspectRestore(options)
      stdout.write(`${JSON.stringify(plan, null, 2)}\n`)
    } else {
      const result = await restoreBackup({ ...options, confirmation: values.confirm, onProgress: (progress) => stdout.write(`progress ${progress.phase}${progress.completedFiles !== undefined ? ` ${progress.completedFiles}/${progress.totalFiles} files` : ''}\n`) })
      stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    }
  } else throw new Error('Unknown command')
} catch (error) {
  stdout.write(`Backup operation failed: ${error.message.replace(/(?:APP_KEY|passphrase|cookie|token)\s*[:=]\s*\S+/gi, '[redacted]')}\n`)
  process.exitCode = 1
}
