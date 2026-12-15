import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import { useEffect, useState } from 'react'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'
import ServiceStatusBadge from '~/components/ServiceStatusBadge'

type Volume = { id: string; label: string; state: string; readOnly: boolean; availableBytes: number | null }
type Status = {
  supported: boolean; installed: boolean; version: string | null; running: boolean; healthy: boolean
  phase: string; error: string | null; locationId: string | null; contentInitialized: boolean
  volumes: Volume[]; runtimeMiB: number; logAvailable: boolean
}

export default function EducationSettings({ kolibri }: { kolibri: Status }) {
  const [status, setStatus] = useState(kolibri)
  const [location, setLocation] = useState(kolibri.locationId ?? '')
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    if (!working && status.phase === 'idle') return
    const timer = window.setInterval(() => {
      void axios.get<Status>('/api/kolibri/status').then((result) => setStatus(result.data)).catch(() => {})
    }, 1500)
    return () => window.clearInterval(timer)
  }, [working, status.phase])

  async function action(name: string) {
    if (['install', 'update', 'remove', 'location'].includes(name) &&
      !window.confirm(name === 'remove' ? 'Remove the Kolibri runtime? Accounts, progress and content will be kept.' : 'Confirm this Kolibri ' + name + ' action?')) return
    if (name !== 'cancel') setWorking(true)
    setError(''); setMessage('')
    try {
      const result = await axios.post<Status>('/api/kolibri/action', { action: name, confirmed: true, locationId: location || null })
      setStatus(result.data)
      setMessage(name === 'cancel' ? 'Cancellation requested.' : 'Kolibri ' + name + ' complete.')
    } catch (cause) {
      setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'The action failed.' : 'The action failed.')
    } finally { if (name !== 'cancel') setWorking(false) }
  }

  return <SettingsLayout>
    <Head title="Kolibri Settings" />
    <main className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-4 p-4 sm:p-6">
      <header><h1 className="font-display text-3xl font-bold">Education Platform</h1>
        <p className="text-text-secondary">Manage the optional native Kolibri service and its content location.</p></header>
      <section className="flex flex-col gap-4 rounded-card border border-border-default bg-surface-primary p-5">
        <div className="flex flex-wrap items-center gap-3">
          <ServiceStatusBadge tone={status.healthy ? 'success' : 'neutral'}>{status.healthy ? 'Operational' : status.running ? 'Starting' : status.installed ? 'Stopped' : 'Not installed'}</ServiceStatusBadge>
          <span>Version {status.version ?? '0.19.5 available'}</span>
        </div>
        <p className="text-sm text-text-secondary">Allow about {status.runtimeMiB} MiB for the runtime, plus your educational content. Accounts and progress remain in private internal storage.</p>
        {!status.supported && <p>Native installation requires ARM64 Termux.</p>}
        {(error || status.error) && <p role="alert" className="text-state-error">{error || status.error}</p>}
        {message && <p role="status">{message}</p>}
        {status.phase !== 'idle' && <div role="status"><progress aria-label="Installation progress" /> {status.phase}</div>}
        <div className="flex flex-wrap gap-2">
          {!status.installed && <StyledButton disabled={!status.supported || working} onClick={() => void action('install')}>Install Kolibri</StyledButton>}
          {status.installed && <>
            <StyledButton disabled={working || status.running} onClick={() => void action('start')}>Start</StyledButton>
            <StyledButton variant="secondary" disabled={working || !status.running} onClick={() => void action('stop')}>Stop</StyledButton>
            <StyledButton variant="secondary" disabled={working || !status.running} onClick={() => void action('restart')}>Restart</StyledButton>
            <StyledButton variant="secondary" disabled={working || status.running} onClick={() => void action('update')}>Reinstall verified runtime</StyledButton>
            <StyledButton variant="danger" disabled={working} onClick={() => void action('remove')}>Remove runtime</StyledButton>
          </>}
          {(working || status.phase !== 'idle') && status.phase !== 'idle' && <StyledButton variant="secondary" onClick={() => void action('cancel')}>Cancel installation</StyledButton>}
        </div>
        {status.healthy && <Link href="/education" className="text-brand-primary underline">Open Education Platform</Link>}
      </section>
      <section className="flex flex-col gap-3 rounded-card border border-border-default bg-surface-primary p-5">
        <h2 className="text-lg font-semibold">Content storage</h2>
        <label className="flex flex-col gap-1 text-sm">Location
          <select className="rounded-control border border-border-default bg-surface-secondary p-2" value={location}
            disabled={status.contentInitialized || working} onChange={(event) => setLocation(event.target.value)}>
            <option value="">Private internal storage</option>
            {status.volumes.map((volume) => <option key={volume.id} value={volume.id} disabled={volume.state !== 'available' || volume.readOnly}>
              {volume.label} · {volume.state}{volume.availableBytes !== null ? ' · ' + Math.floor(volume.availableBytes / 1024 ** 3) + ' GiB free' : ''}
            </option>)}
          </select>
        </label>
        <p className="text-sm text-text-secondary">Choose before first start. Content is never redirected when a card is missing. Education folders are not shared with File Manager.</p>
        <StyledButton variant="secondary" disabled={!status.supported || working || status.contentInitialized || location === (status.locationId ?? '')} onClick={() => void action('location')}>Save location</StyledButton>
      </section>
    </main>
  </SettingsLayout>
}
