import { Head } from '@inertiajs/react'
import { useCallback, useEffect, useState } from 'react'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledSectionHeader from '~/components/StyledSectionHeader'
import type { ServiceDiagnostics } from '../../../types/service_diagnostics'

const button = 'rounded-lg border border-border-default px-4 py-2 text-sm font-semibold text-text-primary hover:bg-surface-secondary disabled:opacity-50'
const panel = 'rounded-xl border border-border-default bg-surface-primary p-4'
const duration = (seconds: number | null) => {
  if (seconds === null) return 'Unavailable'
  const minutes = Math.floor(seconds / 60)
  return minutes >= 1440 ? Math.floor(minutes / 1440) + 'd ' + Math.floor(minutes % 1440 / 60) + 'h'
    : minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes + 'm ' + seconds % 60 + 's'
}
const memory = (bytes: number | null) => bytes === null ? 'Unavailable' : (bytes / 1024 ** 2).toFixed(1) + ' MiB'
const storageSize = (bytes: number | null) => bytes === null ? 'Unavailable' : (bytes / 1024 ** 3).toFixed(2) + ' GiB'

export default function ServiceLogs() {
  const [data, setData] = useState<ServiceDiagnostics | null>(null)
  const [selected, setSelected] = useState('web')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const refresh = useCallback(async () => {
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch('/api/system/service-diagnostics', { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) throw new Error('Unavailable')
      setData(await response.json() as ServiceDiagnostics)
    } catch { setNotice('Could not load service diagnostics. Check your sign-in and try again.') }
    finally { setBusy(false) }
  }, [])
  useEffect(() => { void refresh() }, [refresh])
  const service = data?.services.find(item => item.id === selected) ?? data?.services[0]

  async function copy() {
    if (!data) return
    const content = JSON.stringify(data, null, 2)
    try {
      let copied = false
      try {
        if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(content); copied = true }
      } catch {}
      if (!copied) {
        const field = document.createElement('textarea')
        field.value = content
        field.style.position = 'fixed'
        field.style.opacity = '0'
        document.body.appendChild(field)
        field.select()
        try { copied = document.execCommand('copy') } finally { field.remove() }
        if (!copied) throw new Error('Copy failed')
      }
      setNotice('Diagnostics copied.')
    } catch { setNotice('Copy was unavailable in this browser.') }
  }

  return <SettingsLayout>
    <Head title="Service Logs & Metrics" />
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
      <StyledSectionHeader title="Service Logs & Metrics" />
      <p className="text-sm text-text-secondary">Inspect native OFFGRID services and recent diagnostic events.</p>
      <div className="flex flex-wrap items-center gap-2">
        <button className={button} disabled={busy} onClick={() => void refresh()}>{busy ? 'Refreshing…' : 'Refresh'}</button>
        <button className={button} disabled={!data || busy} onClick={() => void copy()}>Copy diagnostics</button>
        {data && <span className="text-xs text-text-secondary">Updated {new Date(data.capturedAt).toLocaleTimeString()}</span>}
      </div>
      {notice && <p role="status" className="text-sm text-text-secondary">{notice}</p>}
      {!data && busy && <p className="text-text-secondary">Loading service diagnostics…</p>}
      {data && <>
        {data.readiness && <section className={panel + ' space-y-2'}>
          <h2 className="font-semibold text-text-primary">Operational readiness</h2>
          <p className="text-sm text-text-secondary">Boot entry: {data.readiness.bootEntry ? 'present; Android execution unverified' : 'not detected'} · Core watchdog: {data.readiness.watchdog ? 'running' : 'not detected'}</p>
          <p className="text-sm text-text-secondary">Runtime storage available: {storageSize(data.readiness.availableBytes)} · Battery optimization: verify in Android settings.</p>
          {data.readiness.availableBytes !== null && data.readiness.availableBytes < 20 * 1024 ** 3 &&
            <p className="text-sm text-state-warning">Storage is below 20 GiB. {data.readiness.availableBytes < 10 * 1024 ** 3 ? 'Avoid large operations without approval.' : 'Review capacity before large operations.'}</p>}
          {data.readiness.removable.map(volume => <p key={volume.id} className="text-sm text-text-secondary">{volume.label} · {volume.state}</p>)}
        </section>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.services.map(item => <button key={item.id} type="button" aria-pressed={service?.id === item.id}
            onClick={() => setSelected(item.id)} className={panel + ' text-left ' + (service?.id === item.id ? 'ring-2 ring-brand-primary' : '')}>
            <span className="flex items-center justify-between gap-2">
              <span className="font-semibold text-text-primary">{item.name}</span>
              <span className={'text-xs font-medium ' + (item.status === 'running' ? 'text-emerald-600 dark:text-emerald-400' : item.status === 'error' ? 'text-red-600 dark:text-red-400' : 'text-text-secondary')}>{item.status}</span>
            </span>
            <span className="mt-3 block text-sm text-text-secondary">Uptime: {duration(item.uptimeSeconds)}</span>
            <span className="block text-sm text-text-secondary">CPU: {item.cpuPercent === null ? 'Unavailable' : item.cpuPercent + '%'} · Memory: {memory(item.memoryBytes)}</span>
          </button>)}
        </div>
        {service && <section className={panel + ' space-y-4'}>
          <h2 className="text-lg font-semibold text-text-primary">{service.name} diagnostics</h2>
          <p className="text-sm text-text-secondary">{service.recovery}</p>
          <div><h3 className="mb-2 font-semibold text-text-primary">Restart and recovery history</h3>
            {service.history.length ? <ul className="space-y-1 break-words text-sm text-text-secondary">{service.history.map((line, i) => <li key={i}>{line}</li>)}</ul>
              : <p className="text-sm text-text-secondary">No recorded events available.</p>}
          </div>
          <div><h3 className="mb-2 font-semibold text-text-primary">Startup and crash errors</h3>
            {service.logs.some(line => /error|failed|failure|crash|exited|fatal/i.test(line))
              ? <ul className="space-y-1 break-words text-sm text-text-secondary">{service.logs.filter(line => /error|failed|failure|crash|exited|fatal/i.test(line)).map((line, i) => <li key={i}>{line}</li>)}</ul>
              : <p className="text-sm text-text-secondary">No recent errors in the available log.</p>}
          </div>
          <div><h3 className="mb-2 font-semibold text-text-primary">Recent logs</h3>
            {service.logs.length ? <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-secondary p-3 text-xs text-text-primary">{service.logs.join('\n')}</pre>
              : <p className="text-sm text-text-secondary">No readable diagnostic lines available.</p>}
          </div>
        </section>}
      </>}
    </div>
  </SettingsLayout>
}
