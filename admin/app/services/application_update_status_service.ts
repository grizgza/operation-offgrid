import { lstat, readFile, readdir, realpath, statfs } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
import { paths } from '#config/runtime'
import { SystemService } from '#services/system_service'

type RuntimeDescriptor = {
  format?: number
  runtimeId?: string
  canonicalRoot?: string
  productionTargetingDisabled?: boolean
  isolatedAndroidTestOnly?: boolean
  fixtureOnly?: boolean
  revision?: string
  activePointer?: string
}

async function readMarker(name: string): Promise<RuntimeDescriptor | null> {
  const file = resolve(paths.root, name)
  try {
    const info = await lstat(file)
    if (!info.isFile() || info.isSymbolicLink()) return null
    const content = JSON.parse(await readFile(file, 'utf8')) as RuntimeDescriptor
    return content && typeof content === 'object' ? content : null
  } catch {
    return null
  }
}

const transactionPhases = new Set(['validated', 'extracting', 'staged', 'prepared', 'quiescing', 'checkpointing', 'checkpoint-verified', 'migrating', 'migrated', 'activated', 'starting', 'health-checking', 'complete', 'failed-preparation', 'cancelled', 'recovery-required', 'recovered'])
const terminalPhases = new Set(['complete', 'failed-preparation', 'cancelled', 'recovered'])

async function isolatedJournal(canonicalRoot: string | null, isolated: boolean) {
  if (!canonicalRoot || !isolated) return { history: [], transaction: null, previousRelease: null, checkpoint: null }
  try {
    const directory = resolve(paths.root, 'update/transactions')
    const realDirectory = await realpath(directory)
    const relativeDirectory = relative(canonicalRoot, realDirectory)
    if (relativeDirectory === '..' || relativeDirectory.startsWith(`..${sep}`) || relativeDirectory.startsWith(sep)) {
      return { history: [], transaction: null, previousRelease: null, checkpoint: null }
    }
    const entries = await readdir(realDirectory, { withFileTypes: true })
    const rows = []
    for (const entry of entries.filter((item) => item.isFile() && /^[0-9a-f-]{36}\.json$/.test(item.name)).slice(0, 100)) {
      try {
        const path = resolve(realDirectory, entry.name)
        const info = await lstat(path)
        if (!info.isFile() || info.isSymbolicLink()) continue
        const record = JSON.parse(await readFile(path, 'utf8'))
        if (!transactionPhases.has(record.phase) || !/^[0-9a-f-]{36}$/.test(record.updateId ?? '')) continue
        rows.push({
          updateId: record.updateId,
          phase: record.phase,
          proposedRevision: typeof record.proposedRevision === 'string' ? record.proposedRevision.slice(0, 80) : 'Unknown',
          previousRevision: typeof record.previousRevision === 'string' ? record.previousRevision.slice(0, 80) : null,
          updatedAt: Number.isSafeInteger(record.updatedAt) ? record.updatedAt : 0,
          completedAt: Number.isSafeInteger(record.completedAt) ? record.completedAt : 0,
          checkpointRecorded: Boolean(record.finalCheckpoint?.path),
        })
      } catch { /* Ignore malformed or unreadable journal entries; never expose their raw contents. */ }
    }
    rows.sort((a, b) => b.updatedAt - a.updatedAt)
    const latest = rows[0]
    const active = rows.find((row) => !terminalPhases.has(row.phase))
    return {
      history: rows.slice(0, 20).map(({ updatedAt, completedAt, ...row }) => ({
        ...row,
        updatedAt: updatedAt ? new Date(updatedAt * 1000).toISOString() : undefined,
        completedAt: completedAt ? new Date(completedAt * 1000).toISOString() : undefined,
      })),
      transaction: active ? { ...active, percent: active.phase === 'recovery-required' ? 100 : null } : null,
      previousRelease: latest?.previousRevision ? { revision: latest.previousRevision } : null,
      checkpoint: latest?.checkpointRecorded ? { available: true, integrity: 'Checkpoint recorded; integrity not rechecked by this read-only view' } : null,
    }
  } catch {
    return { history: [], transaction: null, previousRelease: null, checkpoint: null }
  }
}

/** Read-only facts for the Settings update workspace. This service never mutates runtime state. */
export const applicationUpdateStatus = {
  async snapshot() {
    const [descriptor, marker, disk] = await Promise.all([
      readMarker('offgrid-runtime.json'),
      readMarker('.offgrid-isolated-test.json'),
      statfs(paths.root).catch(() => null),
    ])
    const canonicalRoot = await realpath(paths.root).catch(() => null)
    const isolated = Boolean(
      canonicalRoot && descriptor && marker && descriptor.format === 1 &&
      descriptor.canonicalRoot === canonicalRoot && marker.canonicalRoot === canonicalRoot &&
      descriptor.runtimeId && descriptor.runtimeId === marker.runtimeId &&
      descriptor.productionTargetingDisabled === true && marker.productionTargetingDisabled === true &&
      (descriptor.isolatedAndroidTestOnly === true || descriptor.fixtureOnly === true)
    )
    const revision = isolated && descriptor?.revision && /^[a-zA-Z0-9._-]{3,80}$/.test(descriptor.revision)
      ? descriptor.revision
      : null
    const journal = await isolatedJournal(canonicalRoot, isolated)

    return {
      application: {
        version: SystemService.getAppVersion(),
        revision,
        revisionLabel: revision ? 'Runtime descriptor' : 'Not embedded in this installation',
      },
      runtime: {
        kind: isolated ? 'isolated-test' : 'legacy-source',
        label: isolated ? 'Isolated test runtime' : 'Legacy/source-based installation',
        supported: isolated,
        explanation: isolated
          ? 'The runtime is positively marked as isolated and production targeting is disabled. This page remains read-only in 6B.4A.'
          : 'This installation does not have the verified staged-update runtime markers. Application update operations are unavailable.',
      },
      readiness: {
        state: 'blocked' as const,
        ready: false,
        blockers: [
          ...(!isolated ? ['Runtime is not an approved staged-update target.'] : []),
          'Production signing trust is not configured for browser updates.',
          'Production compatibility and authorization gates have not been completed.',
        ],
      },
      signingTrust: 'unavailable' as const,
      controls: { packageSelectionEnabled: false, validationEnabled: false, activationEnabled: false, recoveryEnabled: false },
      storage: {
        availableBytes: disk ? Number(disk.bavail) * Number(disk.bsize) : null,
        requiredBytes: null,
        requiredBytesSource: 'No package is staged; requirement is not available.',
      },
      transaction: journal.transaction,
      history: journal.history,
      previousRelease: journal.previousRelease,
      checkpoint: journal.checkpoint,
      mutationRoutesAvailable: false,
    }
  },
}
