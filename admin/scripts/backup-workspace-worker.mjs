import { parentPort, workerData } from 'node:worker_threads'
import { createBackup, verifyBackup, sanitizedSummary, planBackupCompatibility, targetCompatibilityProfile } from './backup-engine.mjs'

const controller = new AbortController()
parentPort.on('message', message => { if (message === 'cancel') controller.abort() })
const progress = value => {
  const safe = Object.fromEntries(Object.entries(value).filter(([key, val]) => key === 'phase' || typeof val === 'number'))
  parentPort.postMessage({ type: 'progress', value: safe })
}
try {
  const { action, options } = workerData
  let result
  if (action === 'create') result = await createBackup({ ...options, signal: controller.signal, onProgress: progress })
  else if (action === 'verify') {
    progress({ phase: 'authenticate' })
    result = await sanitizedSummary(await verifyBackup(options))
  } else if (action === 'plan') {
    progress({ phase: 'planning' })
    const { databasePath, revision, ...rest } = options
    const targetRuntime = await targetCompatibilityProfile({ databasePath, revision })
    result = await planBackupCompatibility({ ...rest, targetRuntime })
  } else throw new Error('Unsupported backup operation')
  parentPort.postMessage({ type: 'complete', result })
} catch (error) {
  // Engine errors can contain local paths. Never return exception text or worker input.
  const message = controller.signal.aborted ? 'Operation cancelled.' :
    /passphrase|authenticat|decrypt|unsupported state|bad decrypt/i.test(error.message) ? 'Archive authentication failed. Check the passphrase and archive.' :
    /storage|space|ENOSPC/i.test(error.message) ? 'Insufficient storage. Check destination and private temporary space.' :
    /compatib|profile|version|ledger/i.test(error.message) ? 'The archive is incompatible with the current runtime or service profile.' :
    'Operation failed. Check the configured destination, runtime configuration and archive integrity.'
  parentPort.postMessage({ type: 'failed', message })
} finally {
  if (workerData?.options) workerData.options.passphrase = undefined
  parentPort.close()
}
