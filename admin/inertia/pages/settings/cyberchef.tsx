import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import { useState, type FormEvent } from 'react'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'

type CyberChefInfo = {
  version: string | null
  availableVersion: string
  releaseUrl: string
  openUrl: string | null
}

export default function CyberChefSettings({ cyberChef }: { cyberChef: CyberChefInfo }) {
  const [info, setInfo] = useState(cyberChef)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  async function change(body: FormData | { action: 'download' | 'remove'; confirmed?: boolean }) {
    setError('')
    setWorking(true)
    try {
      const result = await axios.post<CyberChefInfo>('/api/cyberchef', body)
      setInfo(result.data)
      return true
    } catch (cause) {
      setError(axios.isAxiosError(cause)
        ? cause.response?.data?.error ?? 'CyberChef could not be changed.'
        : 'CyberChef could not be changed.')
      return false
    } finally {
      setWorking(false)
    }
  }

  async function importArchive(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    data.set('action', 'import')
    if (await change(data)) form.reset()
  }

  const downloadLabel = !info.version ? 'Install' : info.version === info.availableVersion ? 'Reinstall' : 'Update'

  return (
    <SettingsLayout>
      <Head title="CyberChef" />
      <main className="w-full space-y-5 p-6 text-text-primary">
        <Link href="/settings/apps" className="underline">Back to Apps</Link>
        <h1 className="text-2xl font-semibold">CyberChef</h1>
        <p>{info.version ? `Installed version ${info.version}` : 'CyberChef is not installed.'}</p>
        {error && <p role="alert" className="text-red-600">{error}</p>}
        {working && <p role="status">Updating the local installation…</p>}
        <div className="flex flex-wrap items-center gap-3">
          {info.openUrl && <a href={info.openUrl} className="underline" target="_blank" rel="noopener noreferrer">Open CyberChef</a>}
          <StyledButton disabled={working} onClick={() => void change({ action: 'download' })}>
            {downloadLabel} {info.availableVersion} from GitHub
          </StyledButton>
          {info.version && (
            <StyledButton variant="danger" disabled={working}
              onClick={() => {
                if (window.confirm('Remove the local CyberChef installation?')) {
                  void change({ action: 'remove', confirmed: true })
                }
              }}>
              Remove
            </StyledButton>
          )}
        </div>
        <form className="flex flex-wrap items-end gap-3" onSubmit={importArchive}>
          <label className="block">
            Import the official {info.availableVersion} ZIP archive
            <input type="file" name="archive" accept=".zip,application/zip" required disabled={working} className="block" />
          </label>
          <StyledButton type="submit" disabled={working}>Import archive</StyledButton>
        </form>
        <p className="text-sm text-text-muted">
          Import a copy of the verified release ZIP to install offline. CyberChef runs in your browser after installation.
        </p>
        <a href={info.releaseUrl} className="underline" target="_blank" rel="noopener noreferrer">Official release archive</a>
      </main>
    </SettingsLayout>
  )
}
