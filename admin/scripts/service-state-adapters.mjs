import { lstat, realpath, readFile } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'

export const KOLIBRI_ADAPTER_VERSION = 1
export const KOLIBRI_SUPPORTED_VERSION = '0.20.0-beta1'

const allowedKolibriComponents = new Set(['database-dump', 'options', 'secret-config'])
const checksum = /^[0-9a-f]{64}$/
const qdrantVersionPattern = /^1\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/
const copypartyVersionPattern = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/
const redisVersionPattern = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/
const redisQueues = ['downloads', 'model-downloads', 'file-embeddings', 'benchmarks', 'system', 'service-updates']
const redisQueueStates = ['waiting', 'active', 'delayed', 'paused', 'failed', 'completed', 'waiting-children', 'prioritized', 'repeat']

export const SERVICE_ADAPTERS = Object.freeze([
  { id: 'kiwix', identity: 'Kiwix', consistency: 'OFFGRID catalog settings are core state; ZIM library remains external.', state: 'Core service-card/settings state is already captured in the application database; ZIM archives are external.', coreStateCovered: true, pauseRequired: false },
  { id: 'maps', identity: 'Maps', consistency: 'OFFGRID map inventory and assignments are core state.', state: 'Map metadata is in core state; PMTiles archives and basemap assets are external.', coreStateCovered: true, pauseRequired: false },
  { id: 'cyberchef', identity: 'CyberChef', consistency: 'User preferences are core state; application assets are reproducible.', state: 'Core preferences are included; static assets are reproducible and excluded.', coreStateCovered: true, pauseRequired: false },
  { id: 'ai', identity: 'Native AI', consistency: 'Conversations and preferences are core state.', state: 'Core conversations/preferences are included; GGUF models and inference binaries are external/reproducible.', coreStateCovered: true, pauseRequired: false },
  { id: 'qdrant', identity: 'Qdrant embeddings store', consistency: 'RAG vectors and payload indexes are stored in the independent Qdrant data directory; the OFFGRID database does not contain vector contents.', state: 'A verified per-collection snapshot can be encrypted and staged; Qdrant executables/config and original source documents remain external.', pauseRequired: true },
  { id: 'emulatorjs', identity: 'EmulatorJS', consistency: 'Game metadata and favorites are core state.', state: 'Core metadata is included; ROMs, BIOS files and artwork are external.', coreStateCovered: true, pauseRequired: false },
  { id: 'translation', identity: 'Translation', consistency: 'Pack selection metadata is core state.', state: 'Core metadata is included; translation models are external.', coreStateCovered: true, pauseRequired: false },
  { id: 'books', identity: 'Books', consistency: 'Reading progress is core state.', state: 'Core progress is included; books and PDFs are external.', coreStateCovered: true, pauseRequired: false },
  { id: 'notes', identity: 'Notes', consistency: 'Note/document records are in the SQLite snapshot.', state: 'Core records are included; separately assigned attachments require an explicit external reference.', coreStateCovered: true, pauseRequired: false },
  { id: 'file-manager', identity: 'Native File Manager', consistency: 'Storage assignments and authorization metadata are core state.', state: 'Core registry/settings are included; referenced files remain external.', coreStateCovered: true, pauseRequired: false },
  { id: 'copyparty', identity: 'Copyparty', consistency: 'The effective file-sharing.json config is captured as an encrypted, version-pinned service component; share roots are external references.', state: 'Configuration is staged inactive for reviewed reconnection; share contents and credentials external to the config remain excluded.', pauseRequired: true },
  { id: 'plex', identity: 'Plex configuration', consistency: 'OFFGRID connection configuration is core state.', state: 'OFFGRID integration settings are included; the separate Plex installation and media library are excluded.', coreStateCovered: true, pauseRequired: false },
  { id: 'redis', identity: 'Redis queue service', consistency: 'BullMQ queues are operational state, not canonical application records. A clean Redis is reconstructable only after all managed queues are empty and producers/workers are quiesced.', state: 'No live RDB/AOF restore is performed. The encrypted bundle records an empty-queue quiescence attestation; recovery provisions a clean Redis and recreates queue metadata.', pauseRequired: true },
  { id: 'kolibri', identity: 'Kolibri', consistency: 'Use Kolibri’s own dbbackup artifact from a managed, stopped service; never raw-copy a live SQLite database.', state: 'Version-pinned database dump and explicitly selected small config files can be encrypted and staged; service restore is not activated.', pauseRequired: true },
])

function isWithin(child, parent) {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))
}

function validTime(value) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) }

/** Validate an offline Kolibri capture descriptor and return sanitized archive metadata. */
export async function prepareServiceSnapshots(snapshots = []) {
  if (!Array.isArray(snapshots)) throw new Error('Optional service snapshots must be an array')
  const seen = new Set()
  const prepared = []
  for (const snapshot of snapshots) {
    if (!snapshot || !['kolibri', 'qdrant', 'copyparty', 'redis'].includes(snapshot.id) || seen.has(snapshot.id)) throw new Error('Only one supported optional-service snapshot descriptor is accepted per service')
    seen.add(snapshot.id)
    if (snapshot.id === 'copyparty') {
      if (snapshot.installed !== true || !copypartyVersionPattern.test(snapshot.version ?? '') || snapshot.status !== 'complete') throw new Error('Copyparty config capture requires an installed service, exact version, and complete config status')
      const capture = snapshot.capture
      if (!capture || capture.method !== 'offgrid-file-sharing-json' || capture.configStable !== true || !validTime(capture.observedAt)) throw new Error('Copyparty config capture requires stable OFFGRID config provenance and a timestamp')
      if (!Array.isArray(snapshot.components) || snapshot.components.length !== 1) throw new Error('Copyparty capture must include exactly one effective config component')
      const root = dirnameAbsolute(snapshot.captureRoot)
      const runtimeRoot = dirnameAbsolute(snapshot.runtimeRoot)
      const rootInfo = await lstat(root)
      if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) throw new Error('Copyparty capture root must be a real directory')
      const realRoot = await realpath(root)
      const runtimeInfo = await lstat(runtimeRoot)
      if (runtimeInfo.isSymbolicLink() || !runtimeInfo.isDirectory() || !isWithin(realRoot, await realpath(runtimeRoot))) throw new Error('Copyparty runtime root must be a real directory containing the config root')
      const item = snapshot.components[0]
      if (!item || item.name !== 'file-sharing-config' || item.required !== true || typeof item.path !== 'string' || !isAbsolute(item.path) || basename(item.path) !== 'file-sharing.json') throw new Error('Copyparty capture must identify the effective file-sharing.json config')
      const path = resolve(item.path)
      const info = await lstat(path)
      if (info.isSymbolicLink() || !info.isFile() || !isWithin(await realpath(path), realRoot) || (info.mode & 0o077) !== 0) throw new Error('Copyparty config must be a private regular file inside its capture root')
      let config
      try { config = JSON.parse(await readFile(path, 'utf8')) } catch { throw new Error('Copyparty config is not valid JSON') }
      if (!config || Array.isArray(config) || typeof config !== 'object' || Object.keys(config).sort().join(',') !== 'enabled,storagePath' || typeof config.enabled !== 'boolean' || typeof config.storagePath !== 'string' || !isAbsolute(config.storagePath)) throw new Error('Copyparty config must contain only enabled and an absolute storagePath')
      const sharePath = resolve(config.storagePath)
      const broadRoots = new Set(['/', '/storage', '/sdcard', '/storage/emulated/0', '/data', runtimeRoot])
      if (broadRoots.has(sharePath) || isWithin(sharePath, runtimeRoot) || isWithin(runtimeRoot, sharePath)) throw new Error('Copyparty storage path overlaps a broad or private runtime location')
      const externalReferences = Array.isArray(snapshot.externalReferences) ? snapshot.externalReferences : []
      if (!externalReferences.some((reference) => reference?.category === 'copyparty-share-root' && reference.required === true && reference.path === sharePath)) throw new Error('Copyparty selected share root must be recorded as a required external reference')
      prepared.push({ id: 'copyparty', adapterVersion: 1, version: snapshot.version, status: 'complete', capture: { method: capture.method, configStable: true, observedAt: capture.observedAt }, components: [{ name: 'file-sharing-config', source: path, basename: 'file-sharing.json', required: true, size: info.size, mode: info.mode & 0o777 }], excluded: [...(snapshot.excluded ?? []), 'Share contents and assigned storage data are external; service activation is not performed'], externalReferences, consistency: { captureEvidenceValidated: true, method: 'effective private OFFGRID config JSON plus SHA-256; reconnection remains an explicit operator action' } })
      continue
    }
    if (snapshot.id === 'redis') {
      if (snapshot.installed !== true || !redisVersionPattern.test(snapshot.version ?? '') || snapshot.status !== 'complete') throw new Error('Redis clean-state capture requires an installed service, exact version, and complete status')
      const capture = snapshot.capture
      if (!capture || capture.method !== 'bullmq-empty-quiesced' || capture.appStopped !== true || capture.workersStopped !== true || !validTime(capture.observedAt) || capture.cancelSignalCount !== 0 || capture.unclassifiedKeyCount !== 0) throw new Error('Redis clean-state capture requires stopped OFFGRID producers/workers and zero residual signals or unknown keys')
      if (!capture.queueCounts || Object.keys(capture.queueCounts).sort().join(',') !== [...redisQueues].sort().join(',')) throw new Error('Redis clean-state capture must attest every managed BullMQ queue')
      for (const queue of redisQueues) {
        const counts = capture.queueCounts[queue]
        if (!counts || Object.keys(counts).sort().join(',') !== [...redisQueueStates].sort().join(',') || redisQueueStates.some((state) => counts[state] !== 0)) throw new Error(`Redis clean-state capture found or omitted queue state: ${queue}`)
      }
      prepared.push({ id: 'redis', adapterVersion: 1, version: snapshot.version, status: 'complete', capture: { method: capture.method, appStopped: true, workersStopped: true, observedAt: capture.observedAt, cancelSignalCount: 0, unclassifiedKeyCount: 0, queueCounts: Object.fromEntries(redisQueues.map((queue) => [queue, Object.fromEntries(redisQueueStates.map((state) => [state, 0]))])) }, components: [], excluded: [...(snapshot.excluded ?? []), 'Redis AOF/RDB files and live operational queue data are not copied; this attestation is valid only while all managed queues are empty'], externalReferences: [], consistency: { captureEvidenceValidated: true, method: 'all six managed BullMQ queues and residual signal/unknown-key counts verified zero after OFFGRID producers and workers were stopped; recovery starts a clean Redis and recreates queue metadata' } })
      continue
    }
    if (snapshot.id === 'qdrant') {
      if (snapshot.installed !== true || !qdrantVersionPattern.test(snapshot.version ?? '') || snapshot.status !== 'staged') throw new Error('Qdrant staged snapshot requires an installed service, exact semantic version, and staged status')
      const capture = snapshot.capture
      if (!capture || capture.method !== 'qdrant-collection-snapshot' || capture.topology !== 'single-node' || capture.aliasesIncluded !== false || !validTime(capture.observedAt)) throw new Error('Qdrant snapshot requires single-node collection-snapshot provenance and an observed timestamp')
      if (!Array.isArray(snapshot.components) || snapshot.components.length === 0) throw new Error('Qdrant snapshot must include at least one collection snapshot')
      const root = dirnameAbsolute(snapshot.captureRoot)
      const rootInfo = await lstat(root)
      if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) throw new Error('Qdrant capture root must be a real directory')
      const realRoot = await realpath(root)
      const collections = new Set()
      const components = []
      for (const item of snapshot.components) {
        if (!item || item.name !== 'collection-snapshot' || typeof item.path !== 'string' || !isAbsolute(item.path) || typeof item.collectionName !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(item.collectionName) || item.required !== true || collections.has(item.collectionName)) throw new Error('Qdrant snapshot component is invalid or duplicates a collection')
        collections.add(item.collectionName)
        const path = resolve(item.path)
        const info = await lstat(path)
        if (info.isSymbolicLink() || !info.isFile() || info.size <= 0 || !basename(path).endsWith('.snapshot') || !isWithin(await realpath(path), realRoot)) throw new Error('Qdrant collection snapshot must be a non-empty regular .snapshot file inside its capture root')
        components.push({ name: item.name, source: path, basename: basename(path), required: true, collectionName: item.collectionName, size: info.size, mode: info.mode & 0o777 })
      }
      if (!collections.has('nomad_knowledge_base')) throw new Error('Qdrant snapshot is missing OFFGRID’s required nomad_knowledge_base collection')
      prepared.push({
        id: 'qdrant', adapterVersion: 1, version: snapshot.version, status: 'staged',
        capture: { method: capture.method, topology: capture.topology, aliasesIncluded: false, observedAt: capture.observedAt },
        components, excluded: [...(snapshot.excluded ?? []), 'Qdrant collection aliases are not included in collection snapshot files', 'Qdrant service binary/configuration are provisioned separately'],
        externalReferences: snapshot.externalReferences ?? [],
        consistency: { captureEvidenceValidated: true, method: 'Qdrant per-collection snapshot artifact plus SHA-256; runtime snapshot creation and restore are not executed in this local milestone' },
      })
      continue
    }
    if (!['staged', 'partial', 'unavailable'].includes(snapshot.status)) throw new Error('Kolibri snapshot status must be staged, partial, or unavailable')
    if (snapshot.status === 'staged' && snapshot.version !== KOLIBRI_SUPPORTED_VERSION) throw new Error(`Kolibri snapshot version must exactly match ${KOLIBRI_SUPPORTED_VERSION}`)
    if (snapshot.version !== null && snapshot.version !== undefined && typeof snapshot.version !== 'string') throw new Error('Kolibri snapshot version metadata is invalid')
    const externalReferences = Array.isArray(snapshot.externalReferences) ? snapshot.externalReferences : []
    const excluded = Array.isArray(snapshot.excluded) ? snapshot.excluded : []
    if (snapshot.status !== 'staged') {
      if (Array.isArray(snapshot.components) && snapshot.components.length) throw new Error('Non-staged service entries cannot include payload components')
      prepared.push({ id: 'kolibri', adapterVersion: KOLIBRI_ADAPTER_VERSION, version: snapshot.version ?? null, status: snapshot.status, files: [], excluded, externalReferences, consistency: { captureEvidenceValidated: false, method: null }, deviceIdentitySha256: null })
      continue
    }
    if (snapshot.installed !== true) throw new Error('Kolibri staged state requires an explicitly confirmed installed service')
    const capture = snapshot.capture
    if (!capture || capture.method !== 'kolibri-manage-dbbackup' || capture.serviceStopped !== true || capture.stopConfirmedBy !== 'offgrid-managed-service' || !validTime(capture.observedAt) || capture.sameDeviceRestore !== true) {
      throw new Error('Kolibri staged snapshot requires managed service-stop evidence, dbbackup method, timestamp, and same-device restore scope')
    }
    if (typeof snapshot.deviceIdentitySha256 !== 'string' || !checksum.test(snapshot.deviceIdentitySha256)) throw new Error('Kolibri staged snapshot requires a SHA-256 device-identity fingerprint')
    if (!Array.isArray(snapshot.components) || !snapshot.components.some((item) => item?.name === 'database-dump' && item.required === true)) throw new Error('Kolibri staged snapshot requires its database-dump component')
    const components = []
    const componentNames = new Set()
    const filePaths = new Set()
    for (const item of snapshot.components) {
      if (!item || !allowedKolibriComponents.has(item.name) || componentNames.has(item.name) || typeof item.path !== 'string' || !isAbsolute(item.path) || typeof item.required !== 'boolean') throw new Error('Kolibri snapshot contains an invalid, duplicate, or unsupported component')
      componentNames.add(item.name)
      if (filePaths.has(resolve(item.path))) throw new Error('Kolibri snapshot contains duplicate component files')
      filePaths.add(resolve(item.path))
      const input = resolve(item.path)
      const info = await lstat(input)
      if (info.isSymbolicLink() || !info.isFile() || info.size <= 0) throw new Error(`Kolibri ${item.name} must be a non-empty regular file`)
      const captureRoot = dirnameAbsolute(snapshot.captureRoot ?? dirname(input))
      const rootInfo = await lstat(captureRoot)
      if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) throw new Error('Kolibri capture root must be a real directory')
      const actual = await realpath(input)
      const actualRoot = await realpath(captureRoot)
      if (!isWithin(actual, actualRoot)) throw new Error('Kolibri component escapes its declared capture root')
      components.push({ name: item.name, source: input, basename: basename(input), required: item.required, size: info.size, mode: info.mode & 0o777 })
    }
    if (components.filter((item) => item.name === 'database-dump').length !== 1) throw new Error('Kolibri snapshot must contain exactly one database-dump component')
    const databaseDump = components.find((item) => item.name === 'database-dump')
    if (!databaseDump.basename.endsWith('.dump')) throw new Error('Kolibri database-dump component must use the Kolibri .dump artifact extension')
    prepared.push({
      id: 'kolibri', adapterVersion: KOLIBRI_ADAPTER_VERSION, version: snapshot.version, status: 'staged',
      capture: { method: capture.method, serviceStopped: true, stopConfirmedBy: capture.stopConfirmedBy, observedAt: capture.observedAt, sameDeviceRestore: true },
      deviceIdentitySha256: snapshot.deviceIdentitySha256,
      components,
      excluded,
      externalReferences,
      consistency: { captureEvidenceValidated: true, method: 'offline kolibri manage dbbackup artifact plus per-file SHA-256; service stop is caller evidence and is not independently verified in this local milestone' },
    })
  }
  return prepared
}

function dirnameAbsolute(value) {
  if (typeof value !== 'string' || !isAbsolute(value)) throw new Error('Kolibri capture root must be an absolute path')
  return resolve(value)
}

export function buildServiceReport(inventory = {}, snapshots = []) {
  const bySnapshot = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]))
  return SERVICE_ADAPTERS.map((definition) => {
    const observed = inventory[definition.id] ?? {}
    const snapshot = bySnapshot.get(definition.id)
    const installed = observed.installed === false ? false : snapshot ? true : observed.installed === true ? true : null
    const requestedStatus = observed.status
    let status
    if (installed === false) status = 'not-installed'
    else if (snapshot) status = snapshot.status
    else if (requestedStatus === 'failed' || requestedStatus === 'unavailable' || requestedStatus === 'unsupported' || requestedStatus === 'partial' || requestedStatus === 'requires-pause') status = requestedStatus === 'requires-pause' ? 'partial' : requestedStatus
    else if (installed === true && definition.coreStateCovered === true) status = 'complete'
    else if (installed === true) status = 'metadata-only'
    else status = 'unsupported'
    return {
      ...definition,
      adapterVersion: snapshot?.adapterVersion ?? 1,
      version: snapshot?.version ?? (typeof observed.version === 'string' ? observed.version : null),
      installed,
      running: typeof observed.running === 'boolean' ? observed.running : null,
      backupSafeWhileRunning: observed.backupSafeWhileRunning === true,
      pauseRequired: snapshot ? false : observed.pauseRequired ?? definition.pauseRequired,
      requiredLocations: Array.isArray(observed.requiredLocations) ? observed.requiredLocations : [],
      estimatedBytes: snapshot ? snapshot.components?.reduce((sum, item) => sum + item.size, 0) ?? 0 : Number.isSafeInteger(observed.estimatedBytes) && observed.estimatedBytes >= 0 ? observed.estimatedBytes : null,
      included: snapshot?.components?.map((item) => item.name) ?? (Array.isArray(observed.included) ? observed.included : definition.coreStateCovered ? ['offgrid-database', 'paired-config'] : []),
      excluded: snapshot?.excluded ?? (Array.isArray(observed.excluded) ? observed.excluded : [definition.state]),
      status,
      ...(snapshot ? { consistency: snapshot.consistency, sameDeviceRestore: snapshot.id === 'kolibri' ? true : undefined } : {}),
    }
  })
}

export function validateServiceRestoreCompatibility(snapshots = [], targetServices = {}) {
  for (const snapshot of snapshots) {
    if (snapshot.id === 'copyparty') {
      const target = targetServices.copyparty
      if (!target || target.version !== snapshot.version) throw new Error('Staged Copyparty config requires an exact-version Copyparty target profile')
      continue
    }
    if (snapshot.status !== 'staged') continue
    if (snapshot.id === 'kolibri') {
      const target = targetServices.kolibri
      if (!target || target.version !== snapshot.version) throw new Error('Staged Kolibri service state requires an exact-version Kolibri target profile')
      if (target.deviceIdentitySha256 !== snapshot.deviceIdentitySha256) throw new Error('Kolibri service state can only be staged for the same verified device identity')
    }
    if (snapshot.id === 'qdrant') {
      const target = targetServices.qdrant
      if (!target || target.version !== snapshot.version) throw new Error('Staged Qdrant snapshots require an exact-version Qdrant target profile')
    }
  }
}

export async function verifyServiceSnapshotFiles(manifest, files) {
  const snapshots = manifest.serviceSnapshots ?? []
  if (!Array.isArray(snapshots)) throw new Error('Optional-service snapshot manifest is invalid')
  const known = new Set(SERVICE_ADAPTERS.map((item) => item.id))
  const seen = new Set()
  for (const snapshot of snapshots) {
    if (!snapshot || !known.has(snapshot.id) || seen.has(snapshot.id)) throw new Error('Optional-service snapshot contains an unknown or duplicate adapter')
    seen.add(snapshot.id)
    if (snapshot.id === 'qdrant') {
      if (snapshot.adapterVersion !== 1 || !qdrantVersionPattern.test(snapshot.version ?? '') || snapshot.status !== 'staged' || snapshot.capture?.method !== 'qdrant-collection-snapshot' || snapshot.capture?.topology !== 'single-node' || snapshot.capture?.aliasesIncluded !== false || !validTime(snapshot.capture?.observedAt) || snapshot.consistency?.captureEvidenceValidated !== true || !Array.isArray(snapshot.components) || snapshot.components.length === 0) throw new Error('Qdrant snapshot metadata is invalid or unsupported')
      const collections = new Set()
      for (const component of snapshot.components) {
        const path = `services/qdrant/collection-snapshot/${component.collectionName}/${component.basename}`
        if (component.name !== 'collection-snapshot' || !/^[A-Za-z0-9_-]{1,128}$/.test(component.collectionName ?? '') || collections.has(component.collectionName) || typeof component.basename !== 'string' || component.basename.includes('/') || component.basename.includes('\\') || component.archivePath !== path) throw new Error('Qdrant snapshot component path or collection metadata is invalid')
        collections.add(component.collectionName)
        const entry = files.find((candidate) => candidate.path === path && candidate.serviceId === 'qdrant' && candidate.componentId === 'collection-snapshot' && candidate.collectionName === component.collectionName)
        if (!entry || entry.size !== component.size || entry.sha256 !== component.sha256 || entry.required !== true) throw new Error('Qdrant collection snapshot integrity metadata is inconsistent')
      }
      if (!collections.has('nomad_knowledge_base')) throw new Error('Qdrant snapshot is missing OFFGRID’s required nomad_knowledge_base collection')
      continue
    }
    if (snapshot.id === 'redis') {
      const capture = snapshot.capture
      if (snapshot.adapterVersion !== 1 || !redisVersionPattern.test(snapshot.version ?? '') || snapshot.status !== 'complete' || capture?.method !== 'bullmq-empty-quiesced' || capture?.appStopped !== true || capture?.workersStopped !== true || !validTime(capture?.observedAt) || capture.cancelSignalCount !== 0 || capture.unclassifiedKeyCount !== 0 || snapshot.consistency?.captureEvidenceValidated !== true || (snapshot.components ?? []).length !== 0) throw new Error('Redis clean-state evidence is invalid or incomplete')
      if (!capture.queueCounts || Object.keys(capture.queueCounts).sort().join(',') !== [...redisQueues].sort().join(',')) throw new Error('Redis clean-state evidence does not cover all managed queues')
      for (const queue of redisQueues) {
        const counts = capture.queueCounts[queue]
        if (!counts || Object.keys(counts).sort().join(',') !== [...redisQueueStates].sort().join(',') || redisQueueStates.some((state) => counts[state] !== 0)) throw new Error('Redis clean-state evidence contains nonzero or missing queue state')
      }
      continue
    }
    if (snapshot.id === 'copyparty') {
      if (snapshot.adapterVersion !== 1 || !copypartyVersionPattern.test(snapshot.version ?? '') || snapshot.status !== 'complete' || snapshot.capture?.method !== 'offgrid-file-sharing-json' || snapshot.capture?.configStable !== true || !validTime(snapshot.capture?.observedAt) || snapshot.consistency?.captureEvidenceValidated !== true || !Array.isArray(snapshot.components) || snapshot.components.length !== 1) throw new Error('Copyparty config snapshot metadata is invalid or unsupported')
      const component = snapshot.components[0]
      const path = 'services/copyparty/file-sharing-config/file-sharing.json'
      if (component.name !== 'file-sharing-config' || component.basename !== 'file-sharing.json' || component.required !== true || component.archivePath !== path) throw new Error('Copyparty config component path is invalid')
      const entry = files.find((candidate) => candidate.path === path && candidate.serviceId === 'copyparty' && candidate.componentId === 'file-sharing-config')
      if (!entry || entry.size !== component.size || entry.sha256 !== component.sha256 || entry.required !== true) throw new Error('Copyparty config integrity metadata is inconsistent')
      continue
    }
    if (snapshot.id !== 'kolibri' || snapshot.adapterVersion !== KOLIBRI_ADAPTER_VERSION) throw new Error('Optional-service snapshot adapter version is unsupported')
    if (!['staged', 'partial', 'unavailable'].includes(snapshot.status) || (snapshot.status === 'staged' && snapshot.version !== KOLIBRI_SUPPORTED_VERSION) || (snapshot.version !== null && typeof snapshot.version !== 'string')) throw new Error('Kolibri service snapshot version or status is unsupported')
    if (snapshot.status !== 'staged') {
      if (snapshot.components?.length) throw new Error('Unstaged Kolibri snapshot cannot declare included component files')
      continue
    }
    if (snapshot.capture?.method !== 'kolibri-manage-dbbackup' || snapshot.capture?.serviceStopped !== true || snapshot.capture?.stopConfirmedBy !== 'offgrid-managed-service' || snapshot.capture?.sameDeviceRestore !== true || !validTime(snapshot.capture?.observedAt) || !checksum.test(snapshot.deviceIdentitySha256) || snapshot.consistency?.captureEvidenceValidated !== true) throw new Error('Kolibri snapshot consistency or identity metadata is invalid')
    if (!Array.isArray(snapshot.components) || !snapshot.components.some((item) => item.name === 'database-dump' && item.required === true)) throw new Error('Kolibri snapshot required database dump is missing')
    const paths = new Set()
    const componentNames = new Set()
    for (const component of snapshot.components) {
      const path = `services/kolibri/${component.name}/${component.basename}`
      if (!allowedKolibriComponents.has(component.name) || componentNames.has(component.name) || paths.has(path) || typeof component.basename !== 'string' || component.basename.includes('/') || component.basename.includes('\\')) throw new Error('Kolibri service component path is invalid')
      componentNames.add(component.name)
      paths.add(path)
      if (component.archivePath !== path) throw new Error('Kolibri service archive path is inconsistent')
      const entry = files.find((candidate) => candidate.path === path && candidate.serviceId === 'kolibri' && candidate.componentId === component.name)
      if (!entry || entry.size !== component.size || entry.sha256 !== component.sha256 || entry.required !== component.required) throw new Error('Kolibri service component integrity metadata is inconsistent')
      if (component.name === 'database-dump' && !component.basename.endsWith('.dump')) throw new Error('Kolibri database dump extension is invalid')
    }
  }
}

export function serviceRestoreLayout(snapshots = []) {
  return snapshots.filter((item) => item.status === 'staged' || (item.id === 'redis' && item.status === 'complete') || (item.id === 'copyparty' && item.status === 'complete')).map((item) => ({ id: item.id, status: item.id === 'redis' ? 'clean-reinitialize' : 'staged-inactive', version: item.version, sameDeviceOnly: item.id === 'kolibri', activation: false, requiredComponents: (item.components ?? []).filter((component) => component.required).map((component) => component.name), collections: item.id === 'qdrant' ? item.components.map((component) => component.collectionName) : undefined, excludedContent: item.excluded ?? [], externalReferences: item.externalReferences ?? [], instruction: item.id === 'redis' ? 'Provision a clean Redis instance with persistence enabled, recreate OFFGRID queues, then start the application and workers. Do not restore an old AOF/RDB; this attestation is valid only for the captured empty queue state.' : item.id === 'copyparty' ? 'Review the restored config path and original storage assignment availability, then activate Copyparty through OFFGRID. This restore engine never starts or reconfigures the service.' : 'Review this service payload with its exact-version service manager; this restore engine does not run a service restore command, install, migrate, start, or activate the service.' }))
}
