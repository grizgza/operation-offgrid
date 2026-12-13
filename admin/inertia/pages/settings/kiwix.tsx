import { useEffect, useState, type FormEvent } from 'react'
import axios from 'axios'
import SettingsLayout from '~/layouts/SettingsLayout'

type KiwixInfo = {
  status: string
  port?: number
  lanPort?: number | null
  version?: string
  resources?: string
  logs?: string
  content?: { freeBytes: number; files: { name: string; bytes: number; title?: string }[] }
}

export default function KiwixSettings() {
  const [info, setInfo] = useState<KiwixInfo>()
  const [working, setWorking] = useState('')
  const [error, setError] = useState('')
  async function load() {
    const response = await axios.get<KiwixInfo>('/api/kiwix')
    setInfo(response.data)
  }
  function describe(cause: unknown) {
    if (axios.isAxiosError(cause)) return cause.response?.data?.error || cause.response?.data?.status || cause.message
    return String(cause)
  }
  useEffect(() => { void load().catch((cause) => setError(describe(cause))) }, [])
  async function change(action: string, body: object = { action }) {
    setWorking(action)
    setError('')
    try {
      await axios.post('/api/kiwix', body)
      await load()
    } catch (cause) { setError(describe(cause)) }
    finally { setWorking('') }
  }
  async function importFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    form.set('action', 'import')
    await change('import', form)
  }
  const installed = ['running', 'stopped', 'failed'].includes(info?.status ?? '')
  const running = info?.status === 'running'
  const noArchives = running && (info?.content?.files.length ?? 0) === 0
  const reason = new URLSearchParams(window.location.search).get('reason')
  const buttons = info?.status === 'not-installed' ? ['install']
    : installed ? (running ? ['stop', 'restart', 'refresh', 'update'] : ['start', 'refresh', 'update']) : []
  return (
    <SettingsLayout>
      <main className="w-full space-y-4 p-6 text-text-primary">
        <h1 className="text-2xl font-semibold">Kiwix</h1>
        <p>Status: {working ? `${working} in progress` : info?.status ?? 'Checking'}</p>
        {noArchives && <p role="status" className="rounded border border-border-subtle p-3">No ZIM archives are installed yet. Browse downloadable ZIMs or import an archive below; the Information Library card will open the library when content is available.</p>}
        {reason === 'unavailable' && <p role="alert" className="text-amber-700">The Information Library is unavailable. Start or restart Kiwix here, then try the dashboard card again.</p>}
        {reason === 'no-archives' && <p role="status" className="text-amber-700">No ZIM archives are installed yet. Browse downloadable ZIMs or import an archive below.</p>}
        {error && <p role="alert" className="text-red-600">{error}</p>}
        <div className="flex flex-wrap gap-4">
          {buttons.map((action) => (
            <button className="rounded border border-border-subtle px-3 py-1 capitalize" key={action}
              disabled={Boolean(working)} onClick={() => void change(action)}>{action}</button>
          ))}
          {running && !noArchives && <a href="/information-library/" target="_blank" rel="noopener noreferrer">Open library</a>}
          <a href="/settings/zim/remote-explorer">Browse downloadable ZIMs</a>
        </div>
        {info?.version && <pre className="whitespace-pre-wrap text-sm">{info.version}</pre>}
        {installed && (
          <form className="flex flex-wrap gap-3" onSubmit={importFile}>
            <label>Import ZIM <input type="file" name="archive" accept=".zim" required /></label>
            <button type="submit" disabled={Boolean(working)}>Import</button>
          </form>
        )}
        {info?.content && <>
          <p>Free storage: {(info.content.freeBytes / 2 ** 30).toFixed(2)} GiB</p>
          <ul className="space-y-2">
            {info.content.files.map((file) => (
              <li key={file.name}>{file.title || file.name} ({(file.bytes / 2 ** 20).toFixed(1)} MiB)
                {installed && <button className="ml-3 text-red-600" disabled={Boolean(working)}
                  onClick={() => { if (window.confirm(`Remove ${file.name}?`)) void change('remove', { action: 'remove', filename: file.name, confirmed: true }) }}>Remove</button>}
              </li>
            ))}
          </ul>
        </>}
        {info?.resources && <details><summary>Resources</summary><pre>{info.resources}</pre></details>}
        {info?.logs && <details><summary>Logs</summary><pre className="whitespace-pre-wrap">{info.logs}</pre></details>}
      </main>
    </SettingsLayout>
  )
}
