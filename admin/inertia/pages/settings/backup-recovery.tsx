import { Head } from '@inertiajs/react'
import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledSectionHeader from '~/components/StyledSectionHeader'

type Destination = { id: string; label: string; available: boolean; writable: boolean }
type Archive = { destinationId: string; name: string; bytes: number; modifiedAt: string }
type Job = { id: string; action: string; status: string; startedAt: string; message?: string; progress?: { phase?: string; completedBytes?: number; completedPages?: number; totalPages?: number }; result?: Record<string, any> }
type Overview = { destinations: Destination[]; archives: Archive[]; operations: Job[] }
const base = '/api/backup-management'
const size = (n: number) => n >= 1024 ** 3 ? (n / 1024 ** 3).toFixed(2) + ' GiB' : (n / 1024 ** 2).toFixed(1) + ' MiB'
const button = 'rounded-lg border border-border-default px-4 py-2 text-sm font-semibold disabled:opacity-50'
const field = 'w-full rounded-lg border border-border-default bg-surface-primary px-3 py-2 text-sm'

export default function BackupRecovery() {
  const [data, setData] = useState<Overview | null>(null)
  const [destination, setDestination] = useState('')
  const [archive, setArchive] = useState('')
  const [passphrase, setPassphrase] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [partial, setPartial] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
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
            {!data?.destinations.some(d => d.writable) && <p className="text-sm text-text-muted">No destination is available. Configure an independent backup directory in the private backup-destinations.json file described in the recovery guide.</p>}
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
    </main>
  </SettingsLayout>
}
