import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import { useEffect, useState, type FormEvent } from 'react'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'

type Rom = { path: string; name: string; size: number; core: string; extension: string; locationId: string; locationLabel: string }
type EmulatorJSInfo = {
  version: string | null
  availableVersion: string
  sha256: string
  releaseUrl: string
  openUrl: string | null
  storagePath: string
  fileSharingInstalled: boolean
  fileSharingStatus: string
  dependency: 'ready' | 'missing' | 'unavailable'
  busy?: boolean
  operation?: { phase: string; downloadedBytes: number; totalBytes: number }
}

export default function EmulatorJSSettings({ emulatorJS, roms: initialRoms }: { emulatorJS: EmulatorJSInfo; roms: Rom[] }) {
  const [info, setInfo] = useState(emulatorJS)
  const [roms, setRoms] = useState(initialRoms)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!working) return
    let active = true
    const poll = async () => {
      try {
        const result = await axios.get('/api/emulatorjs', { headers: { 'Cache-Control': 'no-cache' } })
        if (!active) return
        setInfo(result.data)
        setRoms(result.data.roms ?? [])
      } catch { /* The operation endpoint reports the actionable failure. */ }
    }
    void poll()
    const timer = window.setInterval(() => void poll(), 1000)
    return () => { active = false; window.clearInterval(timer) }
  }, [working])

  async function change(body: FormData | { action: 'install' | 'remove' | 'dependency'; confirmed?: boolean }) {
    setError('')
    setWorking(true)
    try {
      const result = await axios.post<EmulatorJSInfo>('/api/emulatorjs', body)
      setInfo(result.data)
      setRoms((await axios.get('/api/emulatorjs/roms')).data.roms)
      return true
    } catch (cause) {
      setError(axios.isAxiosError(cause)
        ? cause.response?.data?.error ?? 'EmulatorJS could not be changed.'
        : 'EmulatorJS could not be changed.')
      return false
    } finally { setWorking(false) }
  }

  async function importArchive(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    data.set('action', 'import')
    if (await change(data)) form.reset()
  }

  const operation = info.operation
  const progress = operation?.totalBytes ? Math.min(100, Math.round(operation.downloadedBytes / operation.totalBytes * 100)) : null

  return (
    <SettingsLayout>
      <Head title="Retro Gaming" />
      <main className="w-full space-y-5 p-6 text-text-primary">
        <Link href="/settings/apps" className="underline">Back to Apps</Link>
        <h1 className="text-2xl font-semibold">Retro Gaming</h1>
        <p>{info.version ? `EmulatorJS ${info.version} is installed.` : 'EmulatorJS is not installed.'}</p>
        <p>Offline browser player · Official release SHA-256: <code className="break-all">{info.sha256}</code></p>
        {error && <p role="alert" className="text-red-600">{error}</p>}
        {working && <div role="status" aria-live="polite">
          <p>{operation?.phase || 'Installing the verified local runtime…'}{progress !== null ? ` (${progress}%)` : ''}</p>
          {progress !== null && <progress max="100" value={progress} className="w-full" />}
          <p className="text-sm">Keep this page open until the operation finishes.</p>
        </div>}
        {info.dependency !== 'ready' && <section className="space-y-2 rounded border border-gray-500/30 p-3" aria-label="7z extractor dependency">
          <h2 className="font-semibold">Termux 7z extractor</h2>
          {info.dependency === 'missing' ? <>
            <p>EmulatorJS needs the bsdtar package. OFFGRID can install it and its required dependencies from your configured Termux repositories. OFFGRID may refresh the package index if needed. Internet access may be required.</p>
            <StyledButton disabled={working} onClick={() => {
              if (window.confirm('Install bsdtar and its required Termux dependencies? No package upgrades or removals will be allowed.')) {
                void change({ action: 'dependency', confirmed: true })
              }
            }}>Install Termux extractor</StyledButton>
          </> : <p>The Termux extractor could not be checked. Check the Companion’s Termux component status and retry.</p>}
        </section>}
        <div className="flex flex-wrap items-center gap-3">
          {info.openUrl && <a href={info.openUrl} className="underline" target="_blank" rel="noopener noreferrer">Open Retro Gaming</a>}
          <StyledButton disabled={working || info.dependency !== 'ready'} onClick={() => void change({ action: 'install' })}>
            {!info.version ? 'Install' : info.version === info.availableVersion ? 'Reinstall' : 'Update'} EmulatorJS {info.availableVersion}
          </StyledButton>
          {info.version && <StyledButton variant="danger" disabled={working} onClick={() => {
            if (window.confirm('Remove the local EmulatorJS runtime? Shared ROM files will be kept.')) void change({ action: 'remove', confirmed: true })
          }}>Remove runtime</StyledButton>}
        </div>
        <form className="flex flex-wrap items-end gap-3" onSubmit={importArchive}>
          <label className="block">Import official EmulatorJS {info.availableVersion} .7z archive
            <input type="file" name="archive" accept=".7z,application/x-7z-compressed" required disabled={working || info.dependency !== 'ready'} className="block" />
          </label>
          <StyledButton type="submit" disabled={working || info.dependency !== 'ready'}>Verify and import</StyledButton>
        </form>
        <p className="text-sm text-text-muted">The archive must match the official pinned SHA-256. The Termux bsdtar package provides the local 7z extractor; games never require an online service.</p>
        <a href={info.releaseUrl} className="underline" target="_blank" rel="noopener noreferrer">Official v{info.availableVersion} distribution</a>

        <section className="space-y-3 border-t border-gray-500/30 pt-5">
          <h2 className="text-xl font-semibold">Shared ROM library</h2>
          <p className="break-all">{info.fileSharingInstalled ? `Copyparty ${info.fileSharingStatus}; shared folder: ${info.storagePath}` : 'Install File Sharing to manage the shared ROM folder from the browser.'}</p>
          {info.fileSharingInstalled && <a href="/file-manager/ROMs/" className="underline" target="_blank" rel="noopener noreferrer">Manage shared ROMs</a>}
          {!roms.length && <p>No supported ROMs found. Add user-supplied ROM files to the shared ROMs folder.</p>}
          {roms.length > 0 && <ul className="space-y-2">
            {roms.map((rom) => {
              const query = new URLSearchParams({ rom: rom.path, core: rom.core, locationId: rom.locationId })
              return <li key={`${rom.locationId}:${rom.path}`} className="flex flex-wrap items-center justify-between gap-2 rounded border border-gray-500/30 p-3">
                <span><strong>{rom.path}</strong><br /><small>{rom.locationLabel} · {rom.extension} · {rom.core} · {(rom.size / (1024 * 1024)).toFixed(1)} MiB</small></span>
                {info.version && <a href={`/retro-gaming/launch?${query.toString()}`} target="_blank" rel="noopener noreferrer" className="underline">Launch</a>}
              </li>
            })}
          </ul>}
        </section>
        <p className="text-sm text-text-muted">Only supported ROM files in the shared ROMs folder are listed. Files are not copied. ROMs and BIOS files are not bundled and must be supplied by you where required. EmulatorJS is GPL-3.0; bundled emulator cores carry individual licenses.</p>
      </main>
    </SettingsLayout>
  )
}
