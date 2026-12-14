import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'

type Direction = { id: string; from: string; to: string; label: string; version: string; license: string; sizeBytes: number; installed: boolean; recorded: boolean; pack: { sizeBytes: number; locationId: string; locationLabel: string; available: boolean } | null }
type Operation = { id: string; action: string; direction: string | null; state: 'running' | 'cancelling' | 'complete' | 'cancelled' | 'failed'; phase: string; downloadedBytes: number; totalBytes: number; error: string | null }
type Status = { engine: { name: string; version: string; installed: boolean; recorded: boolean; available: boolean; locationId: string | null; locationLabel: string | null; sizeBytes: number; updateAvailable: boolean; license: string }; directions: Direction[]; operations: Operation[]; storage: Array<{ locationId: string; label: string; state: string; readOnly: boolean; availableBytes: number | null }>; installedSizeBytes: number; license: string }

function bytes(value: number) { return `${(value / 1024 / 1024).toFixed(value > 10 * 1024 ** 2 ? 1 : 2)} MiB` }

export default function TranslationSettings(initial: Status) {
  const [status, setStatus] = useState(initial)
  const [locationId, setLocationId] = useState(initial.engine.locationId ?? initial.storage.find((item) => item.state === 'available' && !item.readOnly)?.locationId ?? '')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [working, setWorking] = useState(false)
  const [operation, setOperation] = useState<Operation | null>(initial.operations.find((item) => item.state === 'running' || item.state === 'cancelling') ?? null)
  const writableStorage = useMemo(() => status.storage.filter((item) => item.state === 'available' && !item.readOnly), [status.storage])

  async function refresh() {
    const result = await axios.get<Status>('/api/translation/status')
    setStatus(result.data)
    const active = result.data.operations.find((item) => item.state === 'running' || item.state === 'cancelling')
    setOperation(active ?? null)
  }

  useEffect(() => {
    if (!operation) return
    const timer = window.setInterval(async () => {
      try {
        const result = await axios.get<Operation>(`/api/translation/operations/${encodeURIComponent(operation.id)}`)
        setOperation(result.data.state === 'running' || result.data.state === 'cancelling' ? result.data : null)
        if (result.data.state === 'complete') { setMessage(result.data.phase); await refresh() }
        if (result.data.state === 'failed') { setError(result.data.error ?? result.data.phase); setOperation(null); await refresh() }
        if (result.data.state === 'cancelled') { setMessage(result.data.phase); setOperation(null); await refresh() }
      } catch { /* continue polling briefly while an operation settles */ }
    }, 700)
    return () => window.clearInterval(timer)
  }, [operation?.id])

  async function engineAction(action: 'install' | 'update' | 'remove') {
    setError(''); setMessage(''); setWorking(true)
    try {
      const result = await axios.post('/api/translation/engine', { action, locationId, confirmed: true })
      if (result.data.operation) setOperation({ id: result.data.operation, action: `engine-${action}`, direction: null, state: 'running', phase: 'Verifying local engine files…', downloadedBytes: 0, totalBytes: status.engine.sizeBytes || 5303101 })
      else { setStatus(result.data); setMessage(action === 'remove' ? 'Translation engine removed.' : 'Translation engine updated.') }
    } catch (cause) { setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'The translation engine could not be changed.' : 'The translation engine could not be changed.') }
    finally { setWorking(false) }
  }

  async function installDirection(direction: Direction, replace = false) {
    setError(''); setMessage('')
    try {
      const result = await axios.post(`/api/translation/packs/${direction.id}/download`, { locationId, replace })
      setOperation({ id: result.data.operation, action: 'pack-download', direction: direction.id, state: 'running', phase: 'Starting verified download…', downloadedBytes: 0, totalBytes: direction.sizeBytes })
    } catch (cause) { setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'The language pack could not be downloaded.' : 'The language pack could not be downloaded.') }
  }

  async function removeDirection(direction: Direction) {
    if (!window.confirm(`Remove ${direction.label} from ${direction.pack?.locationLabel}?`)) return
    setError(''); setMessage('')
    try { const result = await axios.post(`/api/translation/packs/${direction.id}/remove`, { confirmed: true }); setStatus(result.data); setMessage(`${direction.label} removed.`) }
    catch (cause) { setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'The language pack could not be removed.' : 'The language pack could not be removed.') }
  }

  async function cancel() {
    if (!operation) return
    try { await axios.post(`/api/translation/operations/${operation.id}/cancel`) }
    catch (cause) { setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'The operation could not be cancelled.' : 'The operation could not be cancelled.') }
  }

  async function importPackage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setMessage(''); setWorking(true)
    const form = new FormData(event.currentTarget)
    form.set('locationId', locationId)
    try { const result = await axios.post<Status>('/api/translation/packs/import', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 0 }); setStatus(result.data); setMessage('Offline language pack verified and imported.'); event.currentTarget.reset() }
    catch (cause) { setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'The language package could not be imported.' : 'The language package could not be imported.') }
    finally { setWorking(false) }
  }

  const percent = operation?.totalBytes ? Math.min(100, Math.round(operation.downloadedBytes / operation.totalBytes * 100)) : 0
  return <SettingsLayout>
    <Head title="Offline Translation" />
    <main className="w-full min-w-0 space-y-5 p-6 text-text-primary">
      <Link href="/settings/apps" className="underline">Back to Apps</Link>
      <h1 className="text-2xl font-semibold">Offline Translation</h1>
      <p>Translations run in a local browser Web Worker. Text stays in this browser; Operation OFFGRID serves verified engine assets and language models from the selected storage volume. After installation, external internet access is not required.</p>

      {error && <p role="alert" className="rounded border border-red-500 p-3 text-red-700">{error}</p>}
      {message && <p role="status" className="rounded border border-green-600 p-3">{message}</p>}

      <section className="space-y-3 rounded-lg border border-border-primary p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-semibold">Translation engine</h2><p>{status.engine.name} {status.engine.installed ? `v${status.engine.version} · ${bytes(status.engine.sizeBytes)}` : status.engine.recorded ? 'Installation is on unavailable storage' : 'Not installed'}</p><p className="text-sm text-text-muted">MPL-2.0 · bundled assets verified against the pinned upstream npm integrity and SHA-256 manifest.</p></div>
          <div className="flex flex-wrap gap-2">
            {!status.engine.installed && <StyledButton disabled={working || Boolean(operation) || !locationId} loading={working} onClick={() => void engineAction('install')}>Install engine</StyledButton>}
            {status.engine.installed && status.engine.updateAvailable && <StyledButton disabled={working || Boolean(operation)} loading={working} onClick={() => void engineAction('update')}>Verified update</StyledButton>}
            {status.engine.installed && <StyledButton variant="danger" disabled={working || Boolean(operation)} onClick={() => { if (window.confirm('Remove the translation engine? Installed language packs will be preserved.')) void engineAction('remove') }}>Remove engine</StyledButton>}
          </div>
        </div>
        {operation && <div className="space-y-1" role="status"><p>{operation.phase} · {bytes(operation.downloadedBytes)} / {bytes(operation.totalBytes)} ({percent}%)</p><progress max="100" value={percent} className="w-full" /><StyledButton variant="secondary" size="sm" onClick={() => void cancel()}>Cancel operation</StyledButton></div>}
      </section>

      <section className="space-y-3 rounded-lg border border-border-primary p-4">
        <h2 className="text-lg font-semibold">Translation Models storage</h2>
        <p>Select the configured storage location for new packs. A disconnected SD card is reported as unavailable; files are never redirected to another volume.</p>
        <label className="block max-w-xl text-sm">Install engine and packs on
          <select value={locationId} onChange={(event) => setLocationId(event.target.value)} disabled={Boolean(operation)} className="mt-1 block w-full rounded border border-border-primary bg-surface-primary p-2">
            <option value="">Choose a configured location</option>
            {status.storage.map((item) => <option key={item.locationId} value={item.locationId} disabled={item.state !== 'available' || item.readOnly}>{item.label} · {item.state}{item.readOnly ? ' · read-only' : ''}{item.availableBytes !== null ? ` · ${bytes(item.availableBytes)} free` : ''}</option>)}
          </select>
        </label>
        {!writableStorage.length && <p className="text-amber-700">No writable Translation Models location is available. Configure one in <Link href="/settings/storage" className="underline">Settings → Storage</Link>.</p>}
        <p className="text-sm">Installed translation storage: {bytes(status.installedSizeBytes)}. Each direction requires about 35–36 MiB.</p>
      </section>

      <section className="space-y-3 rounded-lg border border-border-primary p-4">
        <h2 className="text-lg font-semibold">Language directions</h2>
        <p>Available directions are individually pinned to Mozilla Firefox Translations model revisions. Model weights, vocabulary and shortlist are each size- and SHA-256-verified. License: MPL-2.0.</p>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {status.directions.map((direction) => <article key={direction.id} className="min-w-0 rounded border border-border-primary p-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="font-semibold">{direction.label}</h3><p className="text-sm text-text-muted">Model v{direction.version} · download {bytes(direction.sizeBytes)}</p>
                {direction.pack && <p className="break-words text-sm">{direction.installed ? 'Installed' : direction.pack.available ? 'Installed' : 'Storage unavailable'} · {direction.pack.locationLabel} · {bytes(direction.pack.sizeBytes)}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {direction.installed ? <><a className="self-center underline" href={`/api/translation/packs/${direction.id}/export`}>Export offline package</a><StyledButton variant="secondary" size="sm" disabled={Boolean(operation)} onClick={() => { if (window.confirm(`Re-download and verify ${direction.label}? The current pack will be kept unless the new copy verifies successfully.`)) void installDirection(direction, true) }}>Reinstall verified pack</StyledButton><StyledButton variant="danger" size="sm" disabled={Boolean(operation)} onClick={() => void removeDirection(direction)}>Remove</StyledButton></> : <StyledButton size="sm" disabled={!status.engine.installed || !locationId || Boolean(operation) || !writableStorage.some((item) => item.locationId === locationId)} onClick={() => void installDirection(direction)}>{direction.recorded ? 'Reconnect or reinstall pack' : 'Download pack'}</StyledButton>}
              </div>
            </div>
          </article>)}
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-border-primary p-4">
        <h2 className="text-lg font-semibold">Import an offline language package</h2>
        <p>Only Operation OFFGRID translation ZIP packages are accepted. Each artifact is streamed to the selected volume and checked against the pinned manifest before it replaces an installed pack.</p>
        <form onSubmit={(event) => void importPackage(event)} className="flex flex-wrap items-end gap-3">
          <label className="block min-w-0">Language package (.zip)<input name="package" type="file" accept=".zip,application/zip" required disabled={working || Boolean(operation)} className="mt-1 block w-full min-w-0 max-w-full" /></label>
          <StyledButton type="submit" disabled={working || Boolean(operation) || !locationId} loading={working}>Verify and import</StyledButton>
        </form>
      </section>

      <p className="text-sm text-text-muted">Six initial directions are available: English ↔ Spanish, French and German. Additional Bergamot languages are deferred until their model sources and quality are validated. Engine: MPL-2.0. Mozilla translation packs: MPL-2.0. Source and pinned revisions are documented in the milestone report.</p>
    </main>
  </SettingsLayout>
}
