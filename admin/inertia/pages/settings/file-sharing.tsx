import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import { useState } from 'react'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'

type Info = {
  supported: boolean
  installed: boolean
  version: string | null
  status: string
  enabled: boolean
  storagePath: string
  gatewayUrl: string
  error: string | null
  unavailableVolumes?: { category: string; locationId: string; label: string; state: 'unavailable' | 'disconnected'; reason: string }[]
}

export default function FileSharingSettings({ fileSharing, folders }: { fileSharing: Info; folders: string[] }) {
  const [info, setInfo] = useState(fileSharing)
  const [storagePath, setStoragePath] = useState(fileSharing.storagePath)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  async function change(action: string, extra: Record<string, unknown> = {}) {
    setWorking(true)
    setError('')
    try {
      const result = await axios.post<Info>('/api/file-sharing', { action, ...extra })
      setInfo(result.data)
      setStoragePath(result.data.storagePath)
      return true
    } catch (cause) {
      setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'File Sharing could not be changed.' : 'File Sharing could not be changed.')
      return false
    } finally { setWorking(false) }
  }

  return (
    <SettingsLayout>
      <Head title="File Sharing" />
      <main className="w-full space-y-5 p-6 text-text-primary">
        <Link href="/settings/apps" className="underline">Back to Apps</Link>
        <h1 className="text-2xl font-semibold">File Sharing</h1>
        <p>Copyparty runs locally through the Command Center gateway. Its listener is restricted to 127.0.0.1; files are shared only from the folder below.</p>
        <section className="rounded-lg border border-border-primary p-4 space-y-3">
          <h2 className="text-lg font-semibold">Service</h2>
          <dl className="grid gap-2 sm:grid-cols-2">
            <div><dt className="text-text-muted">Installation</dt><dd>{info.installed ? `Copyparty ${info.version}` : 'Not installed'}</dd></div>
            <div><dt className="text-text-muted">Service status</dt><dd>{info.status}{info.enabled ? ' · enabled at startup' : ' · disabled at startup'}</dd></div>
          </dl>
          {info.error && <p role="alert" className="text-red-600">{info.error}</p>}
          <div className="flex flex-wrap gap-2">
            {!info.installed ? <StyledButton variant="primary" disabled={working} onClick={() => void change('install')}>Install bundled Copyparty</StyledButton> : <>
              <StyledButton disabled={working} onClick={() => window.open('/file-manager/open', '_blank', 'noopener,noreferrer')}>Open File Sharing</StyledButton>
              <StyledButton disabled={working} onClick={() => void change(info.status === 'running' ? 'stop' : 'start')}>{info.status === 'running' ? 'Stop' : 'Start'}</StyledButton>
              <StyledButton disabled={working} onClick={() => void change('restart')}>Restart</StyledButton>
              <StyledButton disabled={working} onClick={() => void change('update')}>Update bundled release</StyledButton>
              <StyledButton variant="danger" disabled={working} onClick={() => { if (window.confirm('Remove Copyparty? Your shared files and folder will be kept.')) void change('remove', { confirmed: true }) }}>Remove application</StyledButton>
            </>}
          </div>
        </section>

        {(info.unavailableVolumes?.length ?? 0) > 0 && <section role="status" className="rounded-lg border border-amber-500 p-4 space-y-2">
          <h2 className="font-semibold">Some configured storage is unavailable</h2>
          <p>Copyparty is serving the accessible locations below. These saved assignments were skipped without redirecting writes to internal storage.</p>
          <ul className="list-disc space-y-1 pl-5">
            {info.unavailableVolumes?.map((volume) => <li key={`${volume.category}:${volume.locationId}`}>
              <strong>{volume.category}</strong> · {volume.label} · {volume.state}: {volume.reason}
            </li>)}
          </ul>
          <Link href="/settings/storage" className="underline">Review storage locations</Link>
        </section>}

        <section className="rounded-lg border border-border-primary p-4 space-y-3">
          <h2 className="text-lg font-semibold">Shared storage</h2>
          <p>Choose a Termux-accessible directory. Android shared storage and removable SD card paths work only when Android has already granted Termux access. Operation OFFGRID will not request permissions, move existing files, or expose your device filesystem. Copyparty is limited to this directory and rejects symlink escapes.</p>
          <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void change('storage', { storagePath }) }}>
            <label className="block">Shared directory
              <input className="mt-1 block w-full rounded border border-border-primary bg-transparent p-2" value={storagePath} onChange={(event) => setStoragePath(event.currentTarget.value)} disabled={working || info.status === 'running'} />
            </label>
            <StyledButton type="submit" disabled={working || info.status === 'running'}>Save folder and create defaults</StyledButton>
          </form>
          <p className="text-sm text-text-muted">Initial folders: {folders.join(', ')}. Other folders can be created in the Copyparty interface. The default shared root is separate from private application data.</p>
        </section>

        {error && <p role="alert" className="text-red-600">{error}</p>}
        {info.installed && !info.enabled && <p className="rounded border border-amber-500 p-3">Stopping File Sharing also disables startup. Start it here to enable it again.</p>}
        {info.enabled && <p className="rounded border border-amber-500 p-3">Remote File Sharing follows Command Center access settings. With authentication enabled, users must sign in. If you explicitly enable passwordless LAN access, anyone who can reach this server can read, upload, move, and delete files in this shared folder. Use passwordless access only on a trusted network; enable authentication or turn off LAN access to restrict it.</p>}
        <details className="text-sm text-text-muted"><summary className="cursor-pointer">Copyparty licensing</summary><p className="mt-2">Copyparty v1.20.29 is distributed under the MIT License. Copyright (c) 2019 ed &lt;oss@ocv.me&gt;. The license text is included with the bundled distribution at resources/native/copyparty/LICENSE.</p></details>
      </main>
    </SettingsLayout>
  )
}
