import axios from 'axios'
import { useEffect, useMemo, useState } from 'react'
import { IconChevronRight, IconFolder, IconLoader2 } from '@tabler/icons-react'
import StyledButton from '~/components/StyledButton'

export type PickerVolume = { id: string; label: string; locationIds: string[]; state: string }
export type PickerLocation = { id: string; label: string; kind: string; state: string; readOnly?: boolean }
export type PickedDirectory = { locationId: string; relativePath: string; label: string; area: 'volume' | 'managed' }
type Props = {
  title: string
  volumes: PickerVolume[]
  locations: PickerLocation[]
  onSelect: (directory: PickedDirectory) => void
  onCancel: () => void
  busy?: boolean
  suggestedFolder?: string
  volumeOnly?: boolean
}
type DirectoryListing = { location: PickerLocation; path: string; canSelect: boolean; directories: Array<{ name: string; relativePath: string }> }

export default function StorageDirectoryPicker({ title, volumes, locations, onSelect, onCancel, busy = false, suggestedFolder, volumeOnly = false }: Props) {
  const usableVolumes = useMemo(() => volumes, [volumes])
  const [volumeId, setVolumeId] = useState(usableVolumes.find((volume) => volume.state === 'available')?.id ?? usableVolumes[0]?.id ?? '')
  const selectedVolume = usableVolumes.find((volume) => volume.id === volumeId)
  const volumeLocations = locations.filter((location) => selectedVolume?.locationIds.includes(location.id))
  const [locationId, setLocationId] = useState(
    (suggestedFolder && volumeLocations.find((location) => location.kind === 'shared' && location.state === 'available')?.id) ||
    volumeLocations.find((location) => location.state === 'available')?.id || volumeLocations[0]?.id || ''
  )
  const [listing, setListing] = useState<DirectoryListing | null>(null)
  const [area, setArea] = useState<'volume' | 'managed'>('volume')
  const [path, setPath] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!volumeLocations.some((location) => location.id === locationId)) setLocationId(volumeLocations.find((location) => location.state === 'available')?.id ?? volumeLocations[0]?.id ?? '')
  }, [volumeId, volumeLocations.map((location) => location.id).join(','), locationId])

  const load = async (nextPath = '') => {
    if (!locationId) return
    setError('')
    setListing(null)
    try {
      const response = await axios.get<DirectoryListing>('/api/storage/directories', { params: { locationId, path: nextPath, area } })
      setListing(response.data)
      setPath(response.data.path)
    } catch (cause) {
      setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'This storage folder could not be browsed.' : 'This storage folder could not be browsed.')
    }
  }

  useEffect(() => { if (locationId) { setPath(''); setListing(null); void load('') } }, [locationId, area])
  const crumbs = path ? path.split('/').map((name, index, parts) => ({ name, path: parts.slice(0, index + 1).join('/') })) : []
  const suggested = !path && suggestedFolder ? listing?.directories.find((directory) => directory.name.toLocaleLowerCase() === suggestedFolder.toLocaleLowerCase()) : undefined
  const choose = () => {
    if (!listing?.canSelect) return
    const tail = path.split('/').at(-1) ?? path
    onSelect({ locationId, relativePath: path, label: tail.replace(/[-_]+/g, ' '), area })
  }

  return <section role="dialog" aria-modal="true" aria-labelledby="storage-picker-title" className="fixed inset-0 z-[100] grid place-items-center bg-black/55 p-3 sm:p-6">
    <div className="max-h-[92dvh] w-full min-w-0 max-w-2xl overflow-y-auto rounded-card border border-border-default bg-surface-primary text-text-primary shadow-xl">
      <header className="flex items-center justify-between gap-3 border-b border-border-subtle p-4">
        <div><p className="text-xs font-semibold uppercase tracking-wider text-brand-primary">Storage</p><h2 id="storage-picker-title" className="text-lg font-semibold">{title}</h2></div>
        <button type="button" onClick={onCancel} className="min-h-10 rounded-control px-3 text-sm font-semibold hover:bg-surface-secondary">Cancel</button>
      </header>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm font-medium">Physical storage
          <select value={volumeId} onChange={(event) => { setArea('volume'); setVolumeId(event.target.value) }} className="min-h-11 w-full min-w-0 rounded-control border border-border-default bg-surface-primary px-3" disabled={!usableVolumes.length}>
            {usableVolumes.map((volume) => <option key={volume.id} value={volume.id}>{volume.label} · {volume.state}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm font-medium">Accessible area
          <select value={locationId} onChange={(event) => { setArea('volume'); setLocationId(event.target.value) }} className="min-h-11 w-full min-w-0 rounded-control border border-border-default bg-surface-primary px-3" disabled={!volumeLocations.length}>
            {volumeLocations.map((location) => <option key={location.id} value={location.id}>{location.label} · {location.state}{location.readOnly ? ' · read-only' : ''}</option>)}
          </select>
        </label>
      </div>
      {!volumeOnly && locations.find((location) => location.id === locationId)?.kind === 'removable' && <label className="mx-4 mb-3 grid gap-1 text-sm font-medium">Browse location
        <select value={area} onChange={(event) => setArea(event.target.value as typeof area)} className="min-h-11 rounded-control border border-border-default bg-surface-primary px-3">
          <option value="volume">microSD Card shared folders</option><option value="managed">OFFGRID managed folders</option>
        </select>
      </label>}
      <div className="mx-4 flex min-w-0 flex-wrap items-center gap-1 rounded-control bg-surface-secondary p-2 text-sm" aria-label="Folder location">
        <button type="button" className="rounded px-2 py-1 font-semibold text-brand-primary hover:bg-surface-primary" onClick={() => void load('')}>{listing?.location.label ?? 'Storage'}</button>
        {crumbs.map((crumb) => <span key={crumb.path} className="flex min-w-0 items-center gap-1"><IconChevronRight size={14} aria-hidden="true"/><button type="button" className="max-w-40 truncate rounded px-1 py-1 hover:bg-surface-primary" onClick={() => void load(crumb.path)}>{crumb.name}</button></span>)}
      </div>
      {suggested && <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-control border border-border-subtle p-3 text-sm">
        <p className="min-w-0 flex-1 text-text-muted">Existing folder in this accessible area</p>
        <button type="button" className="rounded-control px-3 py-2 font-semibold text-brand-primary hover:bg-surface-secondary" onClick={() => void load(suggested.relativePath)}>Browse {suggested.name}</button>
      </div>}
      <div className="m-4 max-h-[42dvh] min-h-36 overflow-y-auto rounded-control border border-border-subtle">
        {!locationId ? <p role="status" className="p-4 text-sm text-text-muted">No accessible storage was detected. Check Termux file access in Android Settings and use Termux storage setup if shared-storage aliases are missing. Reconnect removable storage and reopen this picker.</p> : error ? <p role="alert" className="p-4 text-sm text-state-error">{error}</p> : !listing ? <p className="flex items-center gap-2 p-4 text-sm text-text-muted"><IconLoader2 className="animate-spin" size={16}/> Loading accessible folders…</p> : listing.directories.length ? listing.directories.map((directory) => <button key={directory.relativePath} type="button" onClick={() => void load(directory.relativePath)} className="flex min-h-12 w-full items-center gap-3 border-b border-border-subtle px-4 py-2 text-left last:border-b-0 hover:bg-surface-secondary"><IconFolder size={18} className="shrink-0 text-brand-primary"/><span className="min-w-0 flex-1 break-words">{directory.name}</span><IconChevronRight size={16} className="shrink-0 text-text-muted"/></button>) : <p className="p-4 text-sm text-text-muted">No accessible subfolders here. This does not mean the storage volume is empty.</p>}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle p-4">
        <p className="min-w-0 flex-1 text-xs text-text-muted">Only directories within supported shared-storage areas are selectable. Private app and system directories are excluded.</p>
        <StyledButton variant="primary" disabled={busy || !listing?.canSelect} onClick={choose}>Select This Folder</StyledButton>
      </footer>
    </div>
  </section>
}
