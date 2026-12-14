import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import { useState } from 'react'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'

type Location = { id: string; label: string; path: string; kind: string; state: string; readOnly: boolean; totalBytes: number | null; usedBytes: number | null; availableBytes: number | null; filesystem: string | null }
type RomDirectory = { locationId: string; label: string; path: string; state: string; readOnly: boolean; availableBytes: number | null }
type Category = 'roms' | 'music' | 'videos' | 'books' | 'photos' | 'documents' | 'downloads' | 'software' | 'translation_models' | 'notes'
const categories: Array<{ id: Category; name: string }> = [
  { id: 'roms', name: 'ROMs' }, { id: 'music', name: 'Music' }, { id: 'videos', name: 'Videos' }, { id: 'books', name: 'Books' },
  { id: 'photos', name: 'Photos' }, { id: 'documents', name: 'Documents' }, { id: 'downloads', name: 'Downloads' }, { id: 'software', name: 'Software' },
  { id: 'translation_models', name: 'Translation Models' }, { id: 'notes', name: 'Notes' },
]
type Props = { locations: Location[]; romDirectories: RomDirectory[]; assignments: Record<Category, string[]> }

function formatBytes(value: number | null) {
  if (value === null) return 'Unavailable'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let size = value
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++ }
  return `${size.toFixed(unit > 1 ? 1 : 0)} ${units[unit]}`
}

export default function StorageSettings({ locations, romDirectories, assignments: initialAssignments }: Props) {
  const [selected, setSelected] = useState<Record<Category, string[]>>(initialAssignments)
  const [detected, setDetected] = useState(locations)
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function toggle(category: Category, id: string) {
    setSelected((current) => {
      const values = current[category] ?? []
      return { ...current, [category]: values.includes(id) ? values.length > 1 ? values.filter((value) => value !== id) : values : [...values, id] }
    })
  }

  async function save() {
    setWorking(true); setError(''); setMessage('')
    try {
      const result = await axios.post('/api/storage', { assignments: selected })
      setSelected(result.data.assignments)
      setDetected(result.data.locations)
      setMessage(result.data.fileSharingRestarted ? 'Storage settings saved. File Sharing restarted with the configured folders.' : 'Storage settings saved.')
    } catch (cause) {
      setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'Storage settings could not be saved.' : 'Storage settings could not be saved.')
    } finally { setWorking(false) }
  }

  return <SettingsLayout>
    <Head title="Storage Management" />
    <main className="w-full space-y-5 p-6 text-text-primary">
      <Link href="/settings/apps" className="underline">Back to Apps</Link>
      <h1 className="text-2xl font-semibold">Storage</h1>
      <p>Configure independent content locations. Files stay where they are; changing a selection does not move or copy files. Application databases, credentials and runtime configuration remain in Operation OFFGRID's private internal storage.</p>

      <section className="space-y-3 rounded-lg border border-border-primary p-4">
        <h2 className="text-lg font-semibold">Detected storage locations</h2>
        {detected.map((location) => <article key={location.id} className="rounded border border-border-primary p-3">
          <h3 className="font-medium">{location.label}</h3>
          <p className="break-all text-sm text-text-muted">{location.path}</p>
          <p className="text-sm">{location.state}{location.readOnly ? ' · read-only' : ' · read/write'}{location.filesystem ? ` · ${location.filesystem}` : ''}</p>
          <p className="text-sm">Total {formatBytes(location.totalBytes)} · Used {formatBytes(location.usedBytes)} · Available {formatBytes(location.availableBytes)}</p>
          {location.availableBytes !== null && location.availableBytes < 5 * 1024 ** 3 && <p className="text-sm text-amber-600">Low free space: less than 5 GiB available.</p>}
        </article>)}
      </section>

      {romDirectories.length > 0 && <section className="space-y-3 rounded-lg border border-border-primary p-4">
        <h2 className="text-lg font-semibold">Existing ROM folders</h2>
        <p className="text-sm text-text-muted">Existing folders named ROMs at the root of a detected removable card are included in the Retro Gaming library without moving or copying files. Discovery is limited to those named folders; the card root is not shared by File Sharing.</p>
        {romDirectories.map((directory) => <article key={directory.locationId} className="rounded border border-border-primary p-3">
          <h3 className="font-medium">{directory.label}</h3>
          <p className="break-all text-sm text-text-muted">{directory.path}</p>
          <p className="text-sm">{directory.state}{directory.readOnly ? ' · read-only' : ' · read/write'}</p>
        </article>)}
      </section>}

      <section className="space-y-4 rounded-lg border border-border-primary p-4">
        <h2 className="text-lg font-semibold">Content locations</h2>
        <p className="text-sm text-text-muted">Select one or more volumes for each category. Directories are created only inside the selected volume. Removable storage is served from its category folders only; the card root is never shared. Read-only locations can be used for browsing and playback.</p>
        {categories.map((category) => <fieldset key={category.id} className="space-y-2 border-b border-border-primary pb-3">
          <legend className="font-medium">{category.name}</legend>
          {detected.map((location) => <label key={location.id} className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={(selected[category.id] ?? []).includes(location.id)} disabled={working || location.state !== 'available'} onChange={() => toggle(category.id, location.id)} />
            <span>{location.label}{location.readOnly ? ' (read-only)' : ''}</span>
          </label>)}
          <p className="break-all text-xs text-text-muted">{detected.filter((location) => (selected[category.id] ?? []).includes(location.id)).map((location) => location.kind === 'internal' ? `${location.path}/${category.name}` : `${location.path}/NOMAD-Shared/${category.name}`).join(' · ')}</p>
        </fieldset>)}
        {error && <p role="alert" className="text-red-600">{error}</p>}
        {message && <p role="status">{message}</p>}
        <StyledButton variant="primary" disabled={working} onClick={() => void save()}>{working ? 'Saving…' : 'Save storage locations'}</StyledButton>
      </section>
      <section className="rounded-lg border border-border-primary p-4 text-sm">
        <h2 className="font-semibold">Future archive storage</h2>
        <p>Kiwix archives, PMTiles maps and AI models remain in their current internal locations. Moving those libraries to removable storage is deferred; this settings page does not relocate existing content.</p>
      </section>
    </main>
  </SettingsLayout>
}
