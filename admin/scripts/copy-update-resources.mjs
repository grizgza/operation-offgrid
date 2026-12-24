import { mkdir, copyFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const adminRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(adminRoot, 'resources/update')
const destination = resolve(adminRoot, 'build/resources/update')
await mkdir(destination, { recursive: true })
for (const name of ['browser_update_runner.py', 'issue_browser_authorization.py', 'termux_runtime_paths.py', 'production_runtime_adapter.py']) {
  await copyFile(resolve(source, name), resolve(destination, name))
}

const backupDestination = resolve(adminRoot, 'build/resources/backup')
await mkdir(backupDestination, { recursive: true })
for (const name of ['backup-engine.mjs', 'service-state-adapters.mjs', 'backup-workspace.mjs', 'backup-workspace-worker.mjs']) {
  await copyFile(resolve(adminRoot, 'scripts', name), resolve(backupDestination, name))
}
