#!/usr/bin/env node
// Fail packaging before publishing a build whose maintenance routes cannot load.
import { lstat, realpath } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const requiredResources = {
  backup: ['backup-engine.mjs', 'service-state-adapters.mjs', 'backup-workspace.mjs', 'backup-workspace-worker.mjs'],
  update: ['browser_update_runner.py', 'issue_browser_authorization.py', 'termux_runtime_paths.py',
    'production_runtime_adapter.py', 'offgrid_production_trust_adapter.py', 'offgrid_update_prototype.py'],
}

export async function verifyProductionResources(build) {
  const root = await realpath(resolve(build))
  for (const [group, names] of Object.entries(requiredResources)) {
    for (const name of names) {
      const path = join(root, 'resources', group, name)
      const info = await lstat(path).catch(() => null)
      if (!info?.isFile() || info.isSymbolicLink() || info.size === 0 || await realpath(path) !== path)
        throw new Error('Missing or unsafe production resource: ' + group + '/' + name)
    }
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (!process.argv[2]) throw new Error('Usage: verify-production-resources.mjs BUILD_DIRECTORY')
  await verifyProductionResources(process.argv[2])
  console.log('Production maintenance resources verified.')
}
