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
