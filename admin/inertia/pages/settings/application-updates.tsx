import { Head } from '@inertiajs/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledSectionHeader from '~/components/StyledSectionHeader'
import { IconAlertTriangle, IconArrowUpRight, IconCheck, IconClock, IconFileUpload, IconHistory, IconLock, IconRefresh, IconShieldCheck } from '@tabler/icons-react'

type Phase = 'idle' | 'queued' | 'running' | 'validating' | 'preparing' | 'staging' | 'checkpointing' | 'ready' | 'prepared' | 'validated' | 'extracting' | 'staged' | 'stopping' | 'migrating' | 'activating' | 'starting' | 'health-checking' | 'complete' | 'failed' | 'failed-preparation' | 'cancelled' | 'recovery-required'
type Updates = {
  application: { version: string; revision: string | null; revisionLabel: string }
  runtime: { kind: string; label: string; supported: boolean; explanation: string; runtimeId?: string | null; revision?: string | null }
  readiness: { state: string; ready: boolean; blockers: string[] }
  signingTrust: string
  controls: { packageSelectionEnabled: boolean; validationEnabled: boolean; activationEnabled: boolean; recoveryEnabled: boolean }
  storage: { availableBytes: number | null; requiredBytes: number | null; requiredBytesSource: string }
  transaction: null | { phase: Phase; updateId: string; proposedRevision: string; previousRevision: string; percent: number | null }
  history: Array<{ updateId: string; phase: string; proposedRevision: string; completedAt?: string; updatedAt?: string }>
  previousRelease: null | { revision: string }
  checkpoint: null | { available: boolean; integrity: string }
  mutationRoutesAvailable: boolean
  authorizationMode?: 'administrator-password' | 'device-local-code' | null
}

type Preview = 'live' | 'ready' | 'validation' | 'progress' | 'failed' | 'recovery'
const phases: Array<{ key: Phase; label: string }> = [
  { key: 'queued', label: 'Queued' }, { key: 'running', label: 'Starting detached operation' },
  { key: 'validating', label: 'Validating package' }, { key: 'preparing', label: 'Preparing' },
  { key: 'staging', label: 'Staging release' }, { key: 'checkpointing', label: 'Creating checkpoint' },
  { key: 'prepared', label: 'Ready for activation' }, { key: 'stopping', label: 'Stopping application' },
  { key: 'migrating', label: 'Applying migrations' }, { key: 'activating', label: 'Activating release' },
  { key: 'starting', label: 'Starting application' }, { key: 'health-checking', label: 'Verifying health' },
  { key: 'complete', label: 'Completed' }, { key: 'failed', label: 'Failed' }, { key: 'recovery-required', label: 'Recovery required' },
]
const fixtureRevision = '85f4c82'
const bytes = (value: number | null) => value == null ? 'Not reported' : `${(value / 1024 ** 3).toFixed(2)} GiB`

export default function ApplicationUpdatesPage({ updates, developmentPreviewAllowed }: { updates: Updates; developmentPreviewAllowed: boolean }) {
  const [preview, setPreview] = useState<Preview>('live')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [packageRecord, setPackageRecord] = useState<{ packageId: string; sha256: string } | null>(null)
  const [validation, setValidation] = useState<Record<string, any> | null>(null)
  const [liveHistory, setLiveHistory] = useState(updates.history)
  const [liveTransaction, setLiveTransaction] = useState(updates.transaction)
  const [pollingEnabled, setPollingEnabled] = useState(Boolean(updates.transaction))
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [recoveryDetails, setRecoveryDetails] = useState<Record<string, unknown> | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const fixture = preview !== 'live'
  const browserUpdateEnabled = !fixture && updates.mutationRoutesAvailable && Boolean(updates.runtime.runtimeId)

  async function authorize(scope: Record<string, string>, confirmation: string, action: (grant: string) => Promise<void>) {
    const challenge = (await axios.post('/api/application-updates/authorization/challenges', scope)).data as { challengeId: string; ownerCommand: string }
    const typed = window.prompt(`Confirm this update action by typing exactly:\n${confirmation}`)
    if (typed !== confirmation) throw new Error('The confirmation text did not match; no update action was authorized.')
    let credentials: { ownerCode?: string; password?: string }
    if (updates.authorizationMode === 'device-local-code') {
      window.alert(`Run this command in the isolated runtime's Termux session, then enter the one-use code.\n\n${challenge.ownerCommand}`)
      const ownerCode = window.prompt('Enter the device-local one-use update code')
      if (!ownerCode) throw new Error('Update authorization was cancelled.')
      credentials = { ownerCode }
    } else {
      const password = window.prompt('Re-enter the administrator password to authorize this update action')
      if (!password) throw new Error('Update authorization was cancelled.')
      credentials = { password }
    }
    const response = await axios.post('/api/application-updates/authorization/grants', { challengeId: challenge.challengeId, confirmation, ...credentials })
    await action(`${response.data.grantId}.${response.data.token}`)
  }

  async function action(operation: () => Promise<void>) {
    setBusy(true); setError(null); setNotice(null)
    try { await operation() } catch (cause) {
      setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'Update operation failed.' : cause instanceof Error ? cause.message : 'Update operation failed.')
    } finally { setBusy(false) }
  }

  async function importAndValidate() {
    if (!selectedFile) return
    await action(() => authorize({ operation: 'package-import' }, 'IMPORT PACKAGE', async (grant) => {
      setNotice('Uploading selected archive…')
      const uploaded = await axios.put('/api/application-updates/packages', selectedFile, {
        headers: { 'Content-Type': 'application/octet-stream', 'X-Offgrid-Update-Grant': grant },
        onUploadProgress: (event) => setNotice(event.total ? `Uploading ${Math.round(event.loaded / event.total * 100)}%` : `Uploaded ${(event.loaded / 1024 ** 2).toFixed(1)} MiB`),
      })
      const record = uploaded.data as { packageId: string; sha256: string }
      setPackageRecord(record)
      const checked = await axios.post(`/api/application-updates/packages/${record.packageId}/validate`)
      setValidation(checked.data)
      setNotice('Package signature, payload, compatibility, migration, and storage review completed.')
    }))
  }

  async function prepareUpdate() {
    if (!packageRecord || !updates.runtime.runtimeId) return
    await action(() => authorize({ operation: 'prepare', packageId: packageRecord.packageId, digest: packageRecord.sha256 }, 'PREPARE PACKAGE', async (grant) => {
      const result = await axios.post('/api/application-updates/transactions', { runtimeId: updates.runtime.runtimeId, packageId: packageRecord.packageId, digest: packageRecord.sha256 }, { headers: { 'X-Offgrid-Update-Grant': grant } })
      setLiveTransaction({ updateId: result.data.updateId, phase: 'validating', proposedRevision: validation?.candidateRevision ?? 'Unknown', previousRevision: validation?.currentRevision ?? 'Unknown', percent: null })
      setPollingEnabled(true)
      setNotice('Preparation is running independently of the web process. This page reconnects using its transaction ID.')
    }))
  }

  async function transactionAction(operation: 'activate' | 'cancel', transactionId: string) {
    if (!updates.runtime.runtimeId) return
    await action(() => authorize({ operation, transactionId }, `${operation.toUpperCase()} ${transactionId}`, async (grant) => {
      await axios.post(`/api/application-updates/transactions/${transactionId}/${operation}`, { runtimeId: updates.runtime.runtimeId }, { headers: { 'X-Offgrid-Update-Grant': grant } })
      setPollingEnabled(true)
      setNotice(`${operation === 'activate' ? 'Activation' : 'Cancellation'} queued. Reconnecting to the persistent transaction.`)
    }))
  }

  async function inspectRecovery(transactionId: string) {
    await action(async () => { setRecoveryDetails((await axios.get(`/api/application-updates/transactions/${transactionId}/recovery`)).data) })
  }

  useEffect(() => {
    if (!browserUpdateEnabled || !pollingEnabled) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let delay = 1000
    const poll = async () => {
      try {
        const response = await axios.get('/api/application-updates/status')
        if (stopped) return
        setLiveHistory(response.data.transactions)
        const item = response.data.transactions.find((row: { phase: string }) => !['complete', 'failed-preparation', 'cancelled', 'recovered'].includes(row.phase))
        if (item) {
          const result = await axios.get(`/api/application-updates/transactions/${item.updateId}`)
          if (stopped) return
          setLiveTransaction({ updateId: result.data.updateId, phase: result.data.phase, proposedRevision: result.data.proposedRevision ?? 'Unknown', previousRevision: result.data.previousRevision ?? 'Unknown', percent: null })
          if (result.data.phase === 'prepared') { setPollingEnabled(false); return }
          delay = Math.min(15000, Math.round(delay * 1.6))
          timer = setTimeout(poll, delay)
        } else { setLiveTransaction(null); setPollingEnabled(false); delay = 1000 }
      } catch {
        if (!stopped) { delay = Math.min(15000, Math.round(delay * 1.6)); timer = setTimeout(poll, delay) }
      }
    }
    void poll()
    return () => { stopped = true; if (timer) clearTimeout(timer) }
  }, [browserUpdateEnabled, pollingEnabled])
  const display = useMemo(() => {
    const value = structuredClone(updates)
    if (!fixture) return value
    value.application = { version: 'Fixture 6B.4A', revision: 'fixture-current', revisionLabel: 'Development fixture only' }
    value.runtime = { kind: 'isolated-test', label: 'Development fixture — isolated test runtime', supported: true, explanation: 'Synthetic preview data. No runtime was inspected or changed.' }
    value.signingTrust = 'fixture-only key'
    value.storage = { availableBytes: 8 * 1024 ** 3, requiredBytes: 700 * 1024 ** 2, requiredBytesSource: 'Synthetic development fixture.' }
    value.previousRelease = { revision: 'fixture-previous' }
    value.checkpoint = { available: true, integrity: 'fixture verified' }
    value.readiness = { state: preview === 'ready' ? 'review-only' : 'blocked', ready: false, blockers: preview === 'ready' ? ['Activation is intentionally unavailable in 6B.4A.'] : ['Synthetic preview scenario; not a real signed package.'] }
    value.history = [{ updateId: 'fixture-transaction-001', phase: preview === 'failed' ? 'failed' : 'complete', proposedRevision: fixtureRevision, completedAt: 'Development fixture timestamp' }]
    value.transaction = preview === 'progress'
      ? { phase: 'health-checking', updateId: 'fixture-transaction-active', proposedRevision: fixtureRevision, previousRevision: 'fixture-current', percent: 88 }
      : preview === 'recovery'
        ? { phase: 'recovery-required', updateId: 'fixture-transaction-recovery', proposedRevision: fixtureRevision, previousRevision: 'fixture-current', percent: 100 }
        : null
    return value
  }, [updates, fixture, preview])

  if (!fixture) {
    display.history = liveHistory
    display.transaction = liveTransaction
    if (validation) {
      display.readiness = { state: validation.valid && validation.storageSufficient ? 'reviewed' : 'blocked',
        ready: validation.valid && validation.storageSufficient, blockers: validation.blockers ?? [] }
      display.storage = { availableBytes: validation.availableStorageBytes, requiredBytes: validation.requiredStorageBytes,
        requiredBytesSource: 'Signed package manifest and current preflight.' }
    }
  }

  const currentPhase = display.transaction?.phase
  const phaseIndex = currentPhase ? phases.findIndex((item) => item.key === currentPhase) : -1

  return <SettingsLayout>
    <Head title="Application Updates | Operation OFFGRID" />
    <main className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-5 px-4 py-5 text-text-primary sm:px-6 lg:px-10 lg:py-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">System maintenance</p>
          <h1 className="mt-1 font-display text-3xl font-bold sm:text-4xl">Application Updates</h1>
          <p className="mt-2 max-w-3xl text-text-secondary">Review locally supplied OFFGRID releases, their compatibility evidence, and recovery state. Update checks and downloads never run automatically.</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-state-warning/40 bg-state-warning/10 px-3 py-1.5 text-sm font-semibold text-text-primary"><IconLock size={16}/> {browserUpdateEnabled ? 'Isolated test runtime only' : 'Read-only · production updates blocked'}</span>
      </header>

      {browserUpdateEnabled && display.authorizationMode === 'device-local-code' && <div role="note" className="rounded-control border border-state-warning/40 bg-state-warning/10 p-3 text-sm text-text-primary">
        Update authorization is device-local. Use Android Chrome on this device with the isolated loopback runtime. Never enter a one-time update code through unencrypted LAN HTTP.
      </div>}

      {developmentPreviewAllowed && <section aria-label="Development-only previews" className="rounded-card border border-state-warning/50 bg-state-warning/10 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <strong className="text-sm">Development preview scenarios</strong>
          <span className="rounded-full bg-surface-primary px-2 py-1 text-xs font-semibold text-state-warning">Synthetic data — never live runtime status</span>
          <label className="ml-auto flex items-center gap-2 text-sm">Scenario
            <select value={preview} onChange={(event) => { setPreview(event.target.value as Preview); setSelectedFile(null) }} className="rounded-control border border-border-default bg-surface-primary px-3 py-2 text-text-primary">
              {(['live', 'ready', 'validation', 'progress', 'failed', 'recovery'] as Preview[]).map((item) => <option key={item} value={item}>{item === 'live' ? 'Live read-only status' : `${item} fixture`}</option>)}
            </select>
          </label>
        </div>
      </section>}

      {fixture && <div role="status" className="rounded-control border border-state-warning/50 bg-state-warning/10 p-3 text-sm">Development preview is active. Every release, transaction, storage figure, and checkpoint below is synthetic.</div>}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-label="Installed version and readiness">
        <InfoCard title="Installed version" icon={<IconRefresh size={19}/>} value={display.application.version} detail={`Build revision: ${display.application.revision ?? 'Unknown'} · ${display.application.revisionLabel}`} />
        <InfoCard title="Runtime" icon={<IconLock size={19}/>} value={display.runtime.label} detail={display.runtime.explanation} />
        <InfoCard title="Update readiness" icon={<IconAlertTriangle size={19}/>} value={display.readiness.ready ? 'Ready for review' : 'Blocked'} detail={`${display.readiness.blockers.length} blocking requirement${display.readiness.blockers.length === 1 ? '' : 's'}`} />
        <InfoCard title="Signing trust" icon={<IconShieldCheck size={19}/>} value={display.signingTrust} detail="No package signature is accepted until a trusted key and policy are configured." />
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)]">
        <div className="space-y-5">
          <section className="rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm sm:p-5">
            <StyledSectionHeader title="Select a signed update package" />
            <p className="mb-4 text-sm text-text-secondary">A locally selected signed archive is streamed into private staging. Server-side filesystem paths are never accepted from the browser.</p>
            <button type="button" onClick={() => fileInput.current?.click()} disabled={!browserUpdateEnabled || busy} className={`flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-card border border-dashed border-border-default bg-surface-secondary/60 p-4 text-center ${browserUpdateEnabled ? 'cursor-pointer hover:border-brand-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary' : 'cursor-not-allowed opacity-70'}`}>
              <IconFileUpload size={24} className="text-brand-primary" />
              <span className="font-semibold">Choose an OFFGRID update archive</span>
              <span className="text-xs text-text-muted">Local file · maximum 512 MiB · automatic downloads are disabled</span>
            </button>
            <input ref={fileInput} className="sr-only" type="file" accept=".tar.gz,.offgrid-update" onChange={(event) => { setSelectedFile(event.currentTarget.files?.[0] ?? null); setPackageRecord(null); setValidation(null) }} />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-text-muted">{selectedFile ? `${selectedFile.name} (${(selectedFile.size / 1024 ** 2).toFixed(1)} MiB)` : 'No package selected.'}</p>
              <button type="button" onClick={importAndValidate} disabled={!browserUpdateEnabled || !selectedFile || selectedFile.size > 512 * 1024 ** 2 || busy} className="rounded-control bg-brand-primary px-4 py-2 font-semibold text-white disabled:bg-interactive-disabled disabled:text-text-muted">{busy ? 'Working…' : 'Import and validate'}</button>
            </div>
            {notice && <p role="status" className="mt-3 rounded-control bg-state-success/10 p-3 text-sm text-state-success">{notice}</p>}
            {error && <p role="alert" className="mt-3 rounded-control border border-state-error/30 bg-state-error/5 p-3 text-sm text-state-error">{error}</p>}
          </section>

          {!fixture && display.runtime.kind === 'production-review' && <section className="rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm sm:p-5">
            <StyledSectionHeader title="Production signing trust" />
            <p className="text-sm text-text-secondary">Verify the host-staged signed package without preparing or activating it.</p>
            <button type="button" disabled={busy} className="mt-3 rounded-control border border-border-default px-4 py-2 font-semibold disabled:opacity-50"
              onClick={async () => {
                setBusy(true); setError(null); setNotice(null)
                try {
                  const { data } = await axios.post('/api/application-updates/production/review')
                  setNotice(`Signed package verified · ${String(data.revision ?? 'revision unavailable')} · SHA-256 ${String(data.packageSha256)}. Activation remains disabled.`)
                } catch { setError('Production trust or the staged signed package could not be verified.') }
                finally { setBusy(false) }
              }}>Verify staged production package</button>
          </section>}

          <section className="rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm sm:p-5">
            <StyledSectionHeader title="Review requirements" />
            <div className="grid gap-3 sm:grid-cols-2">
              <ReviewItem name="Current → replacement release" value={validation ? `${validation.currentRevision} → ${validation.candidateRevision}` : display.application.revision && fixture ? `fixture-current → ${fixtureRevision}` : `${display.application.revision ?? 'Unknown'} → No candidate`} state={validation?.valid ? 'ok' : 'unknown'} />
              <ReviewItem name="Signature and payload checksums" value={validation ? `${validation.signature}; ${validation.payloadIntegrity}` : fixture ? 'Fixture key shown for layout only' : 'Awaiting a signed package'} state={validation?.valid ? 'ok' : 'blocked'} />
              <ReviewItem name="Platform and application compatibility" value={validation ? `${validation.platform}/${validation.architecture} · Node ${validation.nodeMajor}` : 'Not evaluated without a verified package'} state={validation?.valid ? 'ok' : 'blocked'} />
              <ReviewItem name="Database migrations" value={validation ? `${validation.migrations.length} migration(s) · schema ${validation.schemaFrom} → ${validation.schemaTo}` : 'No candidate manifest available'} state={validation?.valid ? 'ok' : 'unknown'} />
              <ReviewItem name="Storage" value={`${bytes(validation?.availableStorageBytes ?? display.storage.availableBytes)} available · ${bytes(validation?.requiredStorageBytes ?? display.storage.requiredBytes)} required`} state={validation?.storageSufficient ? 'ok' : 'unknown'} />
              <ReviewItem name="Interruption estimate" value="Not measured; report as estimate after package review" state="unknown" />
              <ReviewItem name="Recovery checkpoint" value={display.checkpoint ? `${display.checkpoint.integrity} (fixture)` : 'No verified checkpoint information'} state={display.checkpoint ? 'ok' : 'unknown'} />
              <ReviewItem name="Optional service compatibility" value="Not evaluated" state="blocked" />
            </div>
            <div className="mt-4 rounded-control border border-state-error/30 bg-state-error/5 p-3 text-sm">
              <h3 className="font-semibold">Blocking conditions</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">{display.readiness.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}</ul>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={prepareUpdate} disabled={!browserUpdateEnabled || !validation?.valid || !validation?.storageSufficient || busy || Boolean(display.transaction)} className="rounded-control bg-brand-primary px-4 py-2 font-semibold text-white disabled:bg-interactive-disabled disabled:text-text-muted">Prepare update</button>
              {display.transaction?.phase === 'prepared' && <button type="button" onClick={() => transactionAction('activate', display.transaction!.updateId)} disabled={!browserUpdateEnabled || busy} className="rounded-control border border-border-default px-4 py-2 font-semibold disabled:opacity-50">Activate update</button>}
              {display.transaction && ['validated', 'extracting', 'staged', 'prepared'].includes(display.transaction.phase) && <button type="button" onClick={() => transactionAction('cancel', display.transaction!.updateId)} disabled={!browserUpdateEnabled || busy} className="rounded-control border border-border-default px-4 py-2 font-semibold disabled:opacity-50">Cancel pre-activation update</button>}
              {!browserUpdateEnabled && <span className="self-center text-xs text-text-muted">Update operations require a positively marked isolated test runtime.</span>}
            </div>
          </section>

          <section className="rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm sm:p-5">
            <StyledSectionHeader title="Transaction progress" />
            {!display.transaction ? <p className="rounded-control bg-surface-secondary p-4 text-sm text-text-muted">No active update transaction was reported.</p> : <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><strong>{display.transaction.phase.replaceAll('-', ' ')}</strong><span>{display.transaction.percent == null ? `Phase progress not reported · ID ${display.transaction.updateId}` : `${display.transaction.percent}% · ID ${display.transaction.updateId}`}</span></div>
              {display.transaction.percent != null && <progress className="mt-3 h-2 w-full accent-primary" max={100} value={display.transaction.percent} aria-label="Update transaction progress" />}
              {currentPhase === 'recovery-required' && <div role="alert" className="mt-3 rounded-control border border-state-error/40 bg-state-error/10 p-3 text-sm">Recovery is required. This display has no restore action; use only the separately reviewed recovery procedure with explicit authorization.</div>}
              <ol className="mt-4 grid gap-2 sm:grid-cols-2">{phases.slice(0, 11).map((item, index) => <li key={item.key} className={`flex items-center gap-2 rounded-control border p-2 text-sm ${index < phaseIndex ? 'border-state-success/40 bg-state-success/10' : index === phaseIndex ? 'border-brand-primary/50 bg-brand-primary/10 font-semibold' : 'border-border-subtle text-text-muted'}`}>{index < phaseIndex ? <IconCheck size={16}/> : <IconClock size={16}/>} {item.label}</li>)}</ol>
            </>}
            <p className="mt-3 text-xs text-text-muted">Update work runs detached from the web process. Refreshing or closing this page does not cancel it; the page reconnects to the durable transaction journal.</p>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm sm:p-5">
            <StyledSectionHeader title="Recovery and release history" />
            <dl className="space-y-3 text-sm">
              <Datum label="Previous release" value={display.previousRelease?.revision ?? 'Not reported'} />
              <Datum label="Checkpoint" value={display.checkpoint ? (fixture ? 'Recorded (synthetic fixture)' : 'Recorded; integrity was not rechecked') : 'No verified checkpoint reported'} />
              <Datum label="Checkpoint integrity" value={display.checkpoint?.integrity ?? 'Unknown'} />
              <Datum label="Recovery action" value="Separate administrator authorization required" />
            </dl>
            <p className="mt-4 rounded-control bg-surface-secondary p-3 text-xs text-text-secondary">A paired restore can replace application code, database, and configuration with their checkpoint versions. Writes created after the checkpoint may be lost. No automatic rollback is performed.</p>
            {display.transaction && <button type="button" onClick={() => inspectRecovery(display.transaction!.updateId)} disabled={!browserUpdateEnabled || busy} className="mt-3 rounded-control border border-border-default px-4 py-2 text-sm font-semibold disabled:opacity-50">Inspect recovery details</button>}
            {recoveryDetails && <div role="status" className="mt-3 break-words rounded-control bg-surface-secondary p-3 text-xs text-text-secondary">{String(recoveryDetails.checkpoint && (recoveryDetails.checkpoint as Record<string, unknown>).integrity)} · {String(recoveryDetails.potentialLoss ?? 'No restoration action is available in this interface.')}</div>}
          </section>
          <section className="rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm sm:p-5">
            <StyledSectionHeader title="Recent transactions" />
            {display.history.length === 0 ? <p className="text-sm text-text-muted">No transaction history is available for this runtime.</p> : <ul className="space-y-3">{display.history.map((item) => <li key={item.updateId} className="rounded-control border border-border-subtle p-3 text-sm"><div className="flex items-center gap-2 font-semibold"><IconHistory size={16}/>{item.phase}</div><p className="mt-1 break-all text-text-secondary">{item.proposedRevision} · {item.updateId}</p><p className="mt-1 text-xs text-text-muted">{item.completedAt ? `Completed ${item.completedAt}` : item.updatedAt ? `Last updated ${item.updatedAt}` : 'Timestamp not reported'} · {fixture ? 'synthetic fixture' : 'journal record'}</p></li>)}</ul>}
          </section>
          <section className="rounded-card border border-border-subtle bg-surface-secondary p-4 text-sm text-text-secondary">
            <h2 className="font-semibold text-text-primary">Safe update boundary</h2>
            <p className="mt-2">Operations are limited to isolated runtimes. Packages are selected locally, verified before extraction, and prepared through the existing staged updater. Recovery inspection is read-only; no browser restoration action exists.</p>
            <a href="/docs/offgrid-update-and-migration-design" className="mt-3 inline-flex items-center gap-1 font-semibold text-brand-primary">Read update architecture <IconArrowUpRight size={15}/></a>
          </section>
        </aside>
      </section>
      <footer className="border-t border-border-subtle pt-3 text-xs text-text-muted">Offline-first · Update packages are locally supplied · No scheduled update checks</footer>
    </main>
  </SettingsLayout>
}

function InfoCard({ title, icon, value, detail }: { title: string; icon: React.ReactNode; value: string; detail: string }) {
  return <article className="min-w-0 rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm"><h2 className="flex items-center gap-2 text-sm font-semibold text-text-secondary">{icon}{title}</h2><p className="mt-3 break-words font-display text-xl font-bold">{value}</p><p className="mt-2 break-words text-xs leading-relaxed text-text-muted">{detail}</p></article>
}
function ReviewItem({ name, value, state }: { name: string; value: string; state: 'ok' | 'unknown' | 'blocked' }) {
  const tone = state === 'ok' ? 'text-state-success' : state === 'blocked' ? 'text-state-error' : 'text-state-warning'
  return <div className="min-w-0 rounded-control border border-border-subtle bg-surface-secondary/50 p-3"><p className="text-xs font-semibold text-text-secondary">{name}</p><p className={`mt-1 break-words text-sm ${tone}`}>{value}</p></div>
}
function Datum({ label, value }: { label: string; value: string }) { return <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-border-subtle pb-2"><dt className="text-text-secondary">{label}</dt><dd className="text-right font-medium">{value}</dd></div> }
