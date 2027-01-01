import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import { useMemo, useState } from 'react'
import { IconBook2, IconCloudDownload, IconDeviceGamepad2, IconDeviceSdCard, IconFileText, IconFolder, IconLanguage, IconMusic, IconPhoto, IconVideo } from '@tabler/icons-react'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'
import StorageDirectoryPicker, { type PickedDirectory, type PickerLocation, type PickerVolume } from '~/components/StorageDirectoryPicker'

type Location = PickerLocation & { label: string; kind: string; state: string; readOnly: boolean; status?: string; totalBytes: number | null; usedBytes: number | null; availableBytes: number | null; filesystem: string | null }
type Volume = PickerVolume & { kind: string; readOnly: boolean; totalBytes: number | null; usedBytes: number | null; availableBytes: number | null; filesystem: string | null }
type Category = 'roms' | 'music' | 'videos' | 'books' | 'photos' | 'documents' | 'downloads' | 'software' | 'translation_models' | 'notes'
type Directory = { category: Category; locationId: string; volumeId?: string; physicalVolumeId?: string; label: string; state: string; readOnly: boolean; status?: string; availableBytes: number | null; problem?: string; source?: string; relativePath?: string; assigned?: boolean; externalVolumeChild?: boolean }
type AuthorizedRoot = Directory & { id: string; fileManagerId: string }
type State = { volumes: Volume[]; locations: Location[]; directories: Directory[]; romDirectories: Directory[]; authorizedRoots: AuthorizedRoot[]; assignments: Record<Category, string[]> }
const categories: Array<{ id: Category; name: string; Icon: typeof IconFolder }> = [
  { id: 'roms', name: 'ROMs', Icon: IconDeviceGamepad2 }, { id: 'music', name: 'Music', Icon: IconMusic },
  { id: 'videos', name: 'Videos', Icon: IconVideo }, { id: 'books', name: 'Books', Icon: IconBook2 },
  { id: 'photos', name: 'Photos', Icon: IconPhoto }, { id: 'documents', name: 'Documents', Icon: IconFileText },
  { id: 'downloads', name: 'Downloads', Icon: IconCloudDownload }, { id: 'software', name: 'Software', Icon: IconFolder },
  { id: 'translation_models', name: 'Translation Models', Icon: IconLanguage }, { id: 'notes', name: 'Notes', Icon: IconFileText },
]
function formatBytes(value: number | null) {
  if (value === null) return 'Unavailable'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']; let size = value; let unit = 0
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++ }
  return `${size.toFixed(unit > 1 ? 1 : 0)} ${units[unit]}`
}
function physicalLabel(volume: Volume) { return volume.kind === 'removable' ? 'microSD Card' : 'Internal Storage' }
function displayPath(directory: Directory, volumes: Volume[], locations: Location[]) {
  const volume = volumes.find((item) => item.id === directory.physicalVolumeId || (!directory.physicalVolumeId && item.locationIds.includes(directory.volumeId ?? '')))
  const location = locations.find((item) => item.id === directory.volumeId)
  const relative = directory.relativePath?.replace(/^NOMAD-Shared(?=\/|$)/, 'OFFGRID Shared') ?? directory.label
  const area = location?.kind === 'internal' ? 'OFFGRID Shared / ' : location?.kind === 'shared' ? 'Android Shared Storage / ' : ''
  return `${volume ? physicalLabel(volume) : 'Storage'} / ${area}${relative}`
}
function errorText(cause: unknown, fallback: string) {
  return axios.isAxiosError(cause) ? cause.response?.data?.error ?? fallback : fallback
}
function accessLabel(item: { status?: string; state: string; readOnly: boolean }) {
  const labels: Record<string, string> = { writable: 'Available and writable', 'read-only': 'Available, read only', missing: 'Missing / not initialized', unavailable: 'Unavailable', disconnected: 'Disconnected', 'permission-required': 'Permission required' }
  return item.status ? labels[item.status] ?? item.status : item.state === 'available' ? (item.readOnly ? 'Available, read only' : 'Available and writable') : item.state
}

export default function StorageSettings(props: State & { lanEnabled: boolean | null; authEnabled: boolean }) {
  const [state, setState] = useState<State>({ volumes: props.volumes, locations: props.locations, directories: props.directories, romDirectories: props.romDirectories, authorizedRoots: props.authorizedRoots, assignments: props.assignments })
  const [picker, setPicker] = useState<{ kind: 'assignment'; category: Category } | { kind: 'authorization' } | null>(null)
  const [pendingAuthorization, setPendingAuthorization] = useState<PickedDirectory | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [savingCategory, setSavingCategory] = useState<Category | null>(null)
  const [initLocation, setInitLocation] = useState(() => props.locations.find((item) => item.id === 'android-shared' && item.status === 'writable')?.id ?? '')
  const [initCategory, setInitCategory] = useState<Category | 'all'>('all')
  const [initConfirmed, setInitConfirmed] = useState(false)
  const [useInitialized, setUseInitialized] = useState(true)
  const grouped = useMemo(() => state.volumes.map((volume) => ({ ...volume, locations: state.locations.filter((location) => volume.locationIds.includes(location.id)) })), [state.volumes, state.locations])
  const update = (next: State) => setState(next)

  async function initializeFolders() {
    if (!initConfirmed || !initLocation) return
    setWorking(true); setError(''); setMessage('')
    try {
      const response = await axios.post('/api/storage/initialize-folders', {
        locationId: initLocation, categories: initCategory === 'all' ? categories.map((item) => item.id) : [initCategory],
        confirmed: true, useForCategories: useInitialized,
      })
      update(response.data); setInitConfirmed(false)
      setMessage('Folders verified. Existing files were left in place.' + (useInitialized ? ' Selected folders were added to the content assignments.' : ''))
    } catch (cause) { setError(errorText(cause, 'Folder initialization failed. Some folders may already exist; check storage and try again.')) }
    finally { setWorking(false) }
  }

  async function removeAssignment(category: Category, id: string) {
    const current = state.assignments[category] ?? []
    if (current.length <= 1) return
    const assignments = { ...state.assignments, [category]: current.filter((value) => value !== id) }
    setSavingCategory(category); setError(''); setMessage('')
    try {
      const response = await axios.post('/api/storage', { assignments })
      update(response.data); setMessage(`${categories.find((item) => item.id === category)?.name} assignment removed. Files were left in place.`)
    } catch (cause) { setError(errorText(cause, 'The assignment could not be removed.')) }
    finally { setSavingCategory(null) }
  }

  async function reassignSavedRom(id: string) {
    const assignments = { ...state.assignments, roms: [...new Set([...(state.assignments.roms ?? []), id])] }
    setSavingCategory('roms'); setError(''); setMessage('')
    try {
      const response = await axios.post('/api/storage', { assignments })
      update(response.data); setMessage('Saved ROM folder reassigned. The original games remain in place.')
    } catch (cause) { setError(errorText(cause, 'The saved ROM folder could not be reassigned.')) }
    finally { setSavingCategory(null) }
  }

  async function chooseDirectory(directory: PickedDirectory) {
    if (!picker) return
    setPicker(null); setError(''); setMessage('')
    if (picker.kind === 'assignment') {
      setWorking(true)
      try {
        const response = await axios.post('/api/storage/assign-directory', { ...directory, category: picker.category })
        update(response.data); setMessage(`${categories.find((item) => item.id === picker.category)?.name} folder assigned. Files were not moved or copied.`)
      } catch (cause) { setError(errorText(cause, 'The content folder could not be assigned.')) }
      finally { setWorking(false) }
    } else { setPendingAuthorization(directory); setConfirmed(false) }
  }

  async function authorize() {
    if (!pendingAuthorization || !confirmed) return
    setWorking(true); setError(''); setMessage('')
    try {
      const response = await axios.post('/api/storage/authorize-directory', { ...pendingAuthorization, confirmed: true })
      update(response.data); setPendingAuthorization(null); setMessage('Shared folder authorization added. It is now available in File Manager.')
    } catch (cause) { setError(errorText(cause, 'The shared folder could not be authorized.')) }
    finally { setWorking(false) }
  }

  async function revoke(root: AuthorizedRoot) {
    if (!root.fileManagerId.startsWith('shared:')) return
    if (!window.confirm(`Revoke File Manager access to ${root.label}? Files will remain unchanged.`)) return
    setWorking(true); setError(''); setMessage('')
    try {
      const response = await axios.post('/api/storage/revoke-authorization', { fileManagerId: root.fileManagerId, confirmed: true })
      update(response.data); setMessage('Additional File Manager access revoked. Files were left in place.')
    } catch (cause) { setError(errorText(cause, 'The authorization could not be revoked.')) }
    finally { setWorking(false) }
  }

  return <SettingsLayout>
    <Head title="Storage Management" />
    <main className="mx-auto w-full max-w-6xl min-w-0 space-y-5 p-4 text-text-primary sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/settings/apps" className="text-sm font-semibold text-brand-primary underline">Back to Apps</Link><Link href="/files" className="text-sm font-semibold text-brand-primary underline">Open File Manager</Link></div>
      <header><p className="text-xs font-bold uppercase tracking-[.16em] text-brand-primary">Storage management</p><h1 className="mt-1 text-2xl font-display font-bold">Storage</h1><p className="mt-2 max-w-3xl text-sm text-text-secondary">Choose which existing folders each OFFGRID service uses. Assignments never move, copy, rename, or delete files. Databases, credentials, runtime settings, and application files remain in private internal storage.</p></header>

      <section className="space-y-3 rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm">
        <div><h2 className="text-lg font-semibold">Physical storage</h2><p className="text-sm text-text-muted">Capacity is listed once per physical device; logical OFFGRID and Android shared folders remain navigable under the same device.</p></div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {grouped.map((volume) => {
            const percent = volume.totalBytes && volume.usedBytes !== null ? Math.min(100, Math.max(0, volume.usedBytes / volume.totalBytes * 100)) : null
            return <article key={volume.id} className="min-w-0 rounded-control border border-border-subtle bg-surface-secondary p-4">
              <div className="flex items-start gap-3"><IconDeviceSdCard size={24} className="shrink-0 text-brand-primary"/><div className="min-w-0 flex-1"><h3 className="font-semibold">{physicalLabel(volume)}</h3><p className="text-xs text-text-muted">{volume.state}{volume.state === 'available' ? (volume.readOnly ? ' · read-only' : ' · read/write') : ''}{volume.filesystem ? ` · ${volume.filesystem}` : ''}</p></div></div>
              <p className="mt-3 text-sm">Available <strong>{formatBytes(volume.availableBytes)}</strong> · {formatBytes(volume.usedBytes)} used of {formatBytes(volume.totalBytes)}</p>
              {percent !== null && <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-primary" role="img" aria-label={`${Math.round(percent)} percent of ${physicalLabel(volume)} capacity used`}><div className="h-full rounded-full bg-brand-primary" style={{ width: `${percent}%` }}/></div>}
              <div className="mt-3 space-y-1 border-t border-border-subtle pt-2">{volume.locations.map((location) => <p key={location.id} className="break-words text-xs text-text-muted">Accessible area: {location.kind === 'internal' ? 'OFFGRID private storage' : location.kind === 'shared' ? 'Android internal shared storage' : 'External microSD storage'} · {accessLabel(location)}</p>)}</div>
            </article>
          })}
          {!grouped.length && <p className="text-sm text-text-muted">No storage volumes are currently detected.</p>}
        </div>
      </section>

      <section className="space-y-3 rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm">
        <h2 className="text-lg font-semibold">Initialize content folders</h2>
        <p className="text-sm text-text-muted">For a fresh installation, Android internal shared storage is recommended for user content. OFFGRID private storage and external microSD storage are also separate choices. No content is moved or overwritten.</p>
        {!state.locations.some((item) => item.id === 'android-shared' && item.status === 'writable') && <p className="rounded-control bg-surface-secondary p-3 text-sm">To use Android shared storage, open Termux and run <code>termux-setup-storage</code>, allow its Files and media prompt, then refresh this page. Termux permission is separate from Companion permission. Reconnect a missing microSD card before selecting it.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Storage location
            <select className="block w-full rounded-control border border-border-default bg-surface-secondary p-2" value={initLocation} onChange={(event) => { setInitLocation(event.target.value); setInitConfirmed(false) }}>
              <option value="">Choose a location</option>
              {state.locations.map((item) => <option key={item.id} value={item.id} disabled={item.status !== 'writable'}>{item.label}{item.id === 'android-shared' ? ' (recommended)' : ''} · {accessLabel(item)}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm">Content folders
            <select className="block w-full rounded-control border border-border-default bg-surface-secondary p-2" value={initCategory} onChange={(event) => { setInitCategory(event.target.value as Category | 'all'); setInitConfirmed(false) }}>
              <option value="all">All missing folders</option>
              {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        </div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={useInitialized} onChange={(event) => { setUseInitialized(event.target.checked); setInitConfirmed(false) }}/><span>Add these folders to the selected services’ existing assignments.</span></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={initConfirmed} onChange={(event) => setInitConfirmed(event.target.checked)}/><span>I authorize creating the selected folders and checking their write access at this location.</span></label>
        <StyledButton variant="primary" disabled={!initLocation || !initConfirmed || working} onClick={() => void initializeFolders()}>{initCategory === 'all' ? 'Initialize All Missing Folders' : 'Initialize Folder'}</StyledButton>
        <p className="text-xs text-text-muted">File Manager access is authorized separately below. Existing folders are reused.</p>
      </section>

      <section className="space-y-4 rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm">
        <div><h2 className="text-lg font-semibold">Service content folders</h2><p className="text-sm text-text-muted">Existing paths are shown explicitly. Removing an assignment stops that service from discovering the folder; it does not alter the folder or its files. Unavailable assignments stay saved and are never redirected to internal storage.</p><p className="mt-2 text-sm text-text-muted">For an existing book collection, use Add Folder to choose its actual location. Android Shared Storage / Books and OFFGRID Shared / Books are separate directories.</p></div>
        <div className="grid min-w-0 gap-3 md:grid-cols-2">
          {categories.map(({ id, name, Icon }) => {
            const assignedIds = state.assignments[id] ?? []
            const dirs = state.directories.filter((directory) => directory.category === id && assignedIds.includes(directory.locationId))
            const savedExplicit = id === 'roms' ? state.romDirectories.filter((directory) => directory.assigned === false) : []
            return <fieldset key={id} className="min-w-0 rounded-control border border-border-subtle p-3">
              <legend className="px-1"><span className="inline-flex items-center gap-2 font-semibold"><Icon size={18} className="text-brand-primary"/>{name}</span></legend>
              <div className="space-y-2">
                {dirs.map((directory) => {
                  const volume = state.volumes.find((item) => item.id === directory.physicalVolumeId || (!directory.physicalVolumeId && item.locationIds.includes(directory.volumeId ?? '')))
                  const removable = assignedIds.length > 1
                  return <article key={`${directory.category}:${directory.locationId}`} className="flex min-w-0 items-start gap-2 rounded-control bg-surface-secondary p-3">
                    <IconFolder size={18} className="mt-0.5 shrink-0 text-brand-primary"/>
                    <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{displayPath(directory, state.volumes, state.locations)}</p><p className="mt-1 text-xs text-text-muted">{accessLabel(directory)}{volume?.filesystem ? ` · ${volume.filesystem}` : ''}</p></div>
                    {removable && <button type="button" disabled={working || savingCategory === id} onClick={() => void removeAssignment(id, directory.locationId)} className="shrink-0 rounded-control px-2 py-1 text-xs font-semibold text-state-error hover:bg-surface-primary">Remove</button>}
                  </article>
                })}
                {!dirs.length && <p className="rounded-control bg-surface-secondary p-3 text-sm text-text-muted">No active folders assigned.</p>}
                {savedExplicit.map((directory) => <div key={directory.locationId} className="flex min-w-0 items-center justify-between gap-2 rounded-control bg-surface-secondary p-3"><div className="min-w-0"><p className="break-words text-xs text-text-muted">Saved folder not assigned: {displayPath(directory, state.volumes, state.locations)} · {directory.state}</p><p className="text-[11px] text-text-muted">Files remain in place.</p></div><button type="button" disabled={working || Boolean(savingCategory)} onClick={() => void reassignSavedRom(directory.locationId)} className="shrink-0 rounded-control px-2 py-1 text-xs font-semibold text-brand-primary hover:bg-surface-primary">Reassign</button></div>)}
              </div>
              <StyledButton className="mt-3" size="sm" variant="secondary" disabled={working || Boolean(savingCategory)} onClick={() => setPicker({ kind: 'assignment', category: id })}>Add Folder</StyledButton>
            </fieldset>
          })}
        </div>
      </section>

      <section className="space-y-3 rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Manage File Manager access</h2><p className="max-w-3xl text-sm text-text-muted">File Manager authorization is separate from service assignments. Only listed folders are browsable; assigning a folder to a service does not grant File Manager access.</p></div><StyledButton variant="secondary" disabled={working} onClick={() => setPicker({ kind: 'authorization' })}>Authorize another folder</StyledButton></div>
        <div className="space-y-2">{state.authorizedRoots.map((root) => <article key={root.fileManagerId} className="flex min-w-0 items-start gap-3 rounded-control border border-border-subtle p-3"><IconFolder size={19} className="mt-0.5 shrink-0 text-brand-primary"/><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{root.externalVolumeChild ? (root.relativePath || root.label) : root.label} · {displayPath(root, state.volumes, state.locations)}</p><p className="text-xs text-text-muted">{root.state}{root.readOnly ? ' · read-only' : ' · writable'} · {root.fileManagerId.startsWith('shared:') ? 'Additional authorization' : 'Existing OFFGRID access'}</p></div>{root.fileManagerId.startsWith('shared:') && <button type="button" disabled={working} onClick={() => void revoke(root)} className="shrink-0 rounded-control px-2 py-1 text-xs font-semibold text-state-error hover:bg-surface-secondary">Revoke</button>}</article>)}{!state.authorizedRoots.length && <p className="text-sm text-text-muted">No File Manager folders are authorized.</p>}</div>
        <p className="text-xs text-text-muted">Authorization grants access through OFFGRID's web interface. It never exposes the entire SD card or private app directories.</p>
      </section>

      <section className="rounded-card border border-border-subtle bg-surface-primary p-4 text-sm"><h2 className="font-semibold">Future archive storage</h2><p className="mt-1 text-text-muted">Kiwix archives, PMTiles maps, and AI models remain in their current locations. Moving those libraries to removable storage is deferred.</p></section>
      {error && <p role="alert" className="rounded-control border border-state-error p-3 text-sm">{error}</p>}{message && <p role="status" className="rounded-control border border-state-success p-3 text-sm">{message}</p>}
      {picker && <StorageDirectoryPicker title={picker.kind === 'assignment' ? `Choose ${categories.find((item) => item.id === picker.category)?.name} folder` : 'Choose a shared folder'} volumes={state.volumes} locations={state.locations} suggestedFolder={picker.kind === 'assignment' && picker.category === 'books' ? 'Books' : undefined} busy={working} onCancel={() => setPicker(null)} onSelect={(directory) => void chooseDirectory(directory)}/>}
      {pendingAuthorization && <div role="dialog" aria-modal="true" aria-labelledby="storage-authorization-title" className="fixed inset-0 z-[110] grid place-items-center bg-black/55 p-4"><section className="w-full max-w-xl space-y-4 rounded-card border border-border-default bg-surface-primary p-5 text-text-primary shadow-xl"><div><p className="text-xs font-bold uppercase tracking-wider text-state-warning">Access confirmation</p><h2 id="storage-authorization-title" className="text-xl font-semibold">Authorize {pendingAuthorization.label}?</h2></div><p className="text-sm">This folder will become browsable through OFFGRID File Manager by clients who can access this application. In particular, {props.lanEnabled && !props.authEnabled ? 'LAN access is enabled without authentication, so anyone on the reachable local network may browse and modify writable files in this folder.' : 'any reachable client will be able to use the existing authentication and network controls when browsing this folder.'} Only this selected folder is added; no files are moved.</p><label className="flex items-start gap-3 rounded-control border border-border-subtle p-3 text-sm"><input className="mt-1" type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)}/><span>I understand this folder may be accessible to other devices through the OFFGRID web interface.</span></label>{error && <p role="alert" className="text-sm text-state-error">{error}</p>}<div className="flex flex-wrap justify-end gap-2"><StyledButton variant="secondary" disabled={working} onClick={() => { setPendingAuthorization(null); setError('') }}>Cancel</StyledButton><StyledButton variant="primary" disabled={!confirmed || working} onClick={() => void authorize()}>{working ? 'Authorizing…' : 'Authorize Folder'}</StyledButton></div></section></div>}
    </main>
  </SettingsLayout>
}
