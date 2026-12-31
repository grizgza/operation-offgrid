import { Head } from '@inertiajs/react'
import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledSectionHeader from '~/components/StyledSectionHeader'
import StorageDirectoryPicker, { type PickedDirectory, type PickerLocation, type PickerVolume } from '~/components/StorageDirectoryPicker'

type Destination = { id: string; label: string; available: boolean; writable: boolean }
type Archive = { destinationId: string; name: string; bytes: number; modifiedAt: string }
type Job = { id: string; action: string; status: string; startedAt: string; message?: string; progress?: { phase?: string; completedBytes?: number; completedPages?: number; totalPages?: number }; result?: Record<string, any> }
type Overview = { destinations: Destination[]; archives: Archive[]; operations: Job[] }
const base = '/api/backup-management'
const size = (n: number) => n >= 1024 ** 3 ? (n / 1024 ** 3).toFixed(2) + ' GiB' : (n / 1024 ** 2).toFixed(1) + ' MiB'
const button = 'rounded-lg border border-border-default px-4 py-2 text-sm font-semibold disabled:opacity-50'
const field = 'w-full rounded-lg border border-border-default bg-surface-primary px-3 py-2 text-sm'

export default function BackupRecovery({ volumes, locations }: { volumes: PickerVolume[]; locations: PickerLocation[] }) {
  const [data, setData] = useState<Overview | null>(null)
  const [destination, setDestination] = useState('')
  const [archive, setArchive] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [partial, setPartial] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [picking, setPicking] = useState(false)
  const [pendingFolder, setPendingFolder] = useState<PickedDirectory | null>(null)
  const [configuring, setConfiguring] = useState(false)
  const [configurationError, setConfigurationError] = useState('')
  const configure = async () => {
    if (!pendingFolder) return
    setConfiguring(true); setNotice(''); setConfigurationError('')
    try {
      const response = await axios.post(base + '/destinations', { ...pendingFolder, confirmed: true })
      setData(response.data)
      setDestination(response.data.configuredDestinationId)
      setPendingFolder(null)
      setNotice('Backup destination verified and authorized.')
    } catch (cause) {
      setConfigurationError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'Could not configure the destination.' : 'Could not configure the destination.')
    } finally { setConfiguring(false) }
  }

  const refresh = useCallback(async () => {
    try { setData((await axios.get(base)).data) }
    catch { setNotice('Cannot load backup workspace. Check administrator access and configuration.') }
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  const running = Boolean(data?.operations.some(j => ['running', 'cancelling'].includes(j.status)))
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => void refresh(), 1500)
    return () => window.clearInterval(timer)
  }, [running, refresh])
  const selected = data?.archives.find(a => a.destinationId + '/' + a.name === archive)
  const submit = async (action: 'create' | 'verify' | 'plan') => {
    if (action === 'create' && (passphrase !== confirmation || !partial)) {
      setNotice('Confirm the passphrase and acknowledge the coverage limitations.'); return
    }
    if (passphrase.length < 12) { setNotice('Use a recovery passphrase of at least 12 characters.'); return }
    setBusy(true); setNotice('')
    try {
      await axios.post(base + '/operations', {
        action, destinationId: action === 'create' ? destination : selected?.destinationId,
        name: action === 'create' ? undefined : selected?.name, passphrase, acknowledgePartial: partial,
      })
      setNotice('Operation started. Keep the application running until it finishes.')
      await refresh()
    } catch { setNotice('Operation could not start. Check access, destination and runtime configuration.') }
    finally { setPassphrase(''); setConfirmation(''); setBusy(false) }
  }
  const upload = async (file?: File) => {
    if (!file) return
    setBusy(true); setNotice('')
    try {
      const result = await axios.post(base + '/import', file, { headers: { 'Content-Type': 'application/octet-stream' } })
      await refresh()
      setArchive('imports/' + result.data.name)
      setNotice('Imported into private storage. Authenticate the archive with its passphrase before relying on it.')
    } catch { setNotice('Import failed. Check available private storage and the archive size.') }
    finally { setBusy(false) }
  }
  return <SettingsLayout>
    <Head title="Backup & Recovery" />
    <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <StyledSectionHeader title="Backup & Recovery" />
      <p className="text-sm text-text-muted">Create and inspect encrypted application-state backups. External libraries and service binaries are not copied.</p>
      {notice && <p role="status" className="rounded-lg border border-border-default p-3 text-sm">{notice}</p>}
      <section className="space-y-4 rounded-xl border border-border-default bg-surface-primary p-4 md:p-6">
        <h2 className="text-xl font-semibold">Backup operations</h2>
        <p className="text-sm text-text-muted">The passphrase is used only for this operation. Store it separately; it cannot be recovered here.</p>
        <label className="block text-sm">Recovery passphrase
          <input className={field} type="password" autoComplete="off" value={passphrase} onChange={e => setPassphrase(e.target.value)} />
        </label>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <h3 className="font-semibold">Create encrypted backup</h3>
            <label className="block text-sm">Authorized destination
              <select className={field} value={destination} onChange={e => setDestination(e.target.value)}>
                <option value="">Choose a destination</option>
                {data?.destinations.filter(d => d.writable).map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </label>
            <button type="button" className={button} disabled={configuring} onClick={() => setPicking(true)}>Configure Backup Destination</button>
            {!volumes.length && <p role="status" className="text-sm text-text-muted">No independent writable storage is detected. Check Termux file access and reconnect the microSD if needed.</p>}
            <p className="text-sm text-text-muted">Choose an existing folder outside OFFGRID and Termux private storage. For Android shared storage or microSD, grant Termux file access in Android Settings if needed. Companion permissions do not grant Termux access.</p>
            <label className="block text-sm">Confirm passphrase
              <input className={field} type="password" autoComplete="off" value={confirmation} onChange={e => setConfirmation(e.target.value)} />
            </label>
            <p className="text-sm text-text-muted">Browser creation captures core state. Services requiring quiescence are reported as partial; use the managed CLI procedure for a complete service backup.</p>
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={partial} onChange={e => setPartial(e.target.checked)} />I understand the service coverage limitations.</label>
            <button className={button} disabled={busy || running || !destination} onClick={() => void submit('create')}>Create backup</button>
          </div>
          <div className="space-y-3">
            <h3 className="font-semibold">Inspect an archive</h3>
            <label className="block text-sm">Archive
              <select className={field} value={archive} onChange={e => setArchive(e.target.value)}>
                <option value="">Choose an archive</option>
                {data?.archives.map(a => <option key={a.destinationId + '/' + a.name} value={a.destinationId + '/' + a.name}>{a.name} · {size(a.bytes)}</option>)}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <button className={button} disabled={busy || running || !selected} onClick={() => void submit('verify')}>Authenticate & inspect</button>
              <button className={button} disabled={busy || running || !selected} onClick={() => void submit('plan')}>Plan compatibility</button>
              {selected && <a className={button} href={base + '/archives/' + encodeURIComponent(selected.destinationId) + '/' + encodeURIComponent(selected.name)}>Export encrypted</a>}
            </div>
            <p className="text-sm text-text-muted">Authenticate an archive before exporting it. Changed files must be authenticated again.</p>
            <label className="block text-sm">Import encrypted archive
              <input className="mt-2 block w-full text-sm" type="file" accept=".ogb,application/octet-stream" disabled={busy || running} onChange={e => { void upload(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </div>
        </div>
      </section>
      <section className="space-y-3 rounded-xl border border-border-default bg-surface-primary p-4 md:p-6">
        <h2 className="text-xl font-semibold">Operation history</h2>
        {!data?.operations.length && <p className="text-sm text-text-muted">No operations recorded.</p>}
        {data?.operations.map(j => <article key={j.id} className="space-y-2 border-t border-border-default pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{j.action} · {j.status}</strong><span className="text-sm text-text-muted">{new Date(j.startedAt).toLocaleString()}</span>
          </div>
          {j.progress && <p className="text-sm">{j.progress.phase}{j.progress.totalPages ? ' · ' + j.progress.completedPages + '/' + j.progress.totalPages + ' pages' : ''}</p>}
          {j.message && <p className="text-sm">{j.message}</p>}
          {j.status === 'running' && j.action === 'create' && <button className={button} onClick={async () => { try { await axios.post(base + '/operations/' + j.id + '/cancel'); await refresh() } catch { setNotice('Cancellation could not be requested.') } }}>Request cancellation</button>}
          {j.result && <details><summary className="cursor-pointer text-sm font-semibold">Result and coverage</summary>
            <pre className="mt-2 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(j.result, null, 2)}</pre>
          </details>}
        </article>)}
      </section>
      <section className="space-y-2 rounded-xl border border-border-default p-4 md:p-6">
        <h2 className="text-xl font-semibold">Recovery instructions</h2>
        <p className="text-sm">Authenticate the archive and review its compatibility and exclusions. Restoration and production migration are disabled in this browser. Follow the OFFGRID backup CLI guide on an isolated target, reconnect original external content locations, and review service recovery before activation.</p>
      </section>
      {picking && <StorageDirectoryPicker title="Choose a backup folder" volumeOnly volumes={volumes} locations={locations}
        busy={configuring} onCancel={() => setPicking(false)} onSelect={(folder) => { setPicking(false); setConfigurationError(''); setPendingFolder(folder) }}/>}
      {pendingFolder && <div role="dialog" aria-modal="true" aria-labelledby="backup-folder-title" className="fixed inset-0 z-[110] grid place-items-center bg-black/55 p-4">
        <section className="w-full max-w-lg space-y-4 rounded-card border border-border-default bg-surface-primary p-5">
          <h2 id="backup-folder-title" className="text-lg font-semibold">Authorize backup folder?</h2>
          <p className="break-words text-sm">{pendingFolder.relativePath}</p>
          <p className="text-sm text-text-muted">Encrypted backups will be written to this folder only after you create a backup. No files will be moved or replaced.</p>
          {configurationError && <p role="alert" className="text-sm text-state-error">{configurationError}</p>}
          <div className="flex gap-3"><button type="button" className={button} disabled={configuring} onClick={() => setPendingFolder(null)}>Cancel</button>
          <button type="button" className={button} disabled={configuring} onClick={() => void configure()}>{configuring ? 'Verifying…' : 'Verify and authorize'}</button></div>
        </section>
      </div>}
    </main>
  </SettingsLayout>
}
