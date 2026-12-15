import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import {
  IconArrowDown,
  IconArrowLeft,
  IconArrowRight,
  IconArrowUp,
  IconArrowsExchange,
  IconBook2,
  IconCloudDownload,
  IconCopy,
  IconChevronDown,
  IconDeviceDesktop,
  IconDeviceGamepad2,
  IconDeviceSdCard,
  IconDownload,
  IconFile,
  IconFileText,
  IconFolder,
  IconLayoutGrid,
  IconList,
  IconMusic,
  IconPhoto,
  IconPencil,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconUpload,
  IconVideo,
  IconX,
} from '@tabler/icons-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ChangeEvent,
} from 'react'
import AppLayout from '~/layouts/AppLayout'
import ServicePageHeader from '~/components/ServicePageHeader'
import ServiceToolbar from '~/components/ServiceToolbar'
import StyledButton from '~/components/StyledButton'

type Root = {
  id: string
  category: string
  categories: string[]
  locationId: string
  label: string
  folderLabel: string
  volumeKey: string
  physicalVolumeKey: string
  volumeLabel: string
  locationLabel: string
  locationKind: 'internal' | 'shared' | 'removable'
  relativePath: string
  state: string
  readOnly: boolean
  problem?: 'missing' | 'permission-denied' | 'unavailable' | 'invalid-assignment'
  availableBytes: number | null
  totalBytes: number | null
  usedBytes: number | null
}
type Entry = {
  name: string
  path: string
  type: 'directory' | 'file' | 'link' | 'other'
  size: number | null
  modifiedAt: string | null
  extension: string
}
type Listing = {
  root: Root
  path: string
  entries: Entry[]
  total: number
  page: number
  pageSize: number
  truncated: boolean
}
type PhysicalVolume = { id: string; label: string; kind: string; locationIds: string[]; state: string; readOnly: boolean; totalBytes: number | null; usedBytes: number | null; availableBytes: number | null; filesystem: string | null }
type Props = { roots: Root[]; volumes: PhysicalVolume[]; locations: Array<{ id: string; label: string; kind: string; state: string; readOnly: boolean }> }
type UploadItem = {
  file: File
  relativePath: string
  progress: number
  state: 'queued' | 'uploading' | 'done' | 'failed' | 'cancelled'
  error?: string
}
const capacityValue = (value: number | null) => value === null ? 'Unavailable' : value >= 1024 ** 3 ? `${(value / 1024 ** 3).toFixed(1)} GB` : value >= 1024 ** 2 ? `${(value / 1024 ** 2).toFixed(0)} MB` : `${(value / 1024).toFixed(0)} KB`
const sizeLabel = (value: number | null) =>
  value === null
    ? '—'
    : value < 1024 ** 2
      ? `${(value / 1024).toFixed(0)} KB`
      : `${(value / 1024 ** 2).toFixed(1)} MB`
const dateLabel = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(value)
      )
    : '—'
const csrf = () =>
  decodeURIComponent(
    document.cookie
      .split('; ')
      .find((value) => value.startsWith('XSRF-TOKEN='))
      ?.slice(11) ?? ''
  )
function errorText(cause: unknown, fallback: string) {
  return axios.isAxiosError(cause) && typeof cause.response?.data?.error === 'string'
    ? cause.response.data.error
    : cause instanceof Error
      ? cause.message
      : fallback
}
function parentPath(path: string) {
  const index = path.lastIndexOf('/')
  return index < 0 ? '' : path.slice(0, index)
}
function storageProblemLabel(root: Root) {
  switch (root.problem) {
    case 'missing': return 'Configured folder is missing'
    case 'permission-denied': return 'Permission denied'
    case 'invalid-assignment': return 'Invalid storage assignment'
    case 'unavailable': return 'Storage is unavailable'
    default: return `Storage ${root.state}`
  }
}
const quickAccessIcons: Record<string, typeof IconFolder> = {
  books: IconBook2, documents: IconFileText, downloads: IconCloudDownload, music: IconMusic,
  photos: IconPhoto, roms: IconDeviceGamepad2, software: IconFolder, videos: IconVideo,
}
const quickCategories: Array<[string, string]> = [
  ['books', 'Books'], ['documents', 'Documents'], ['downloads', 'Downloads'],
  ['music', 'Music'], ['photos', 'Photos'], ['roms', 'ROMs'],
  ['software', 'Software'], ['videos', 'Videos'],
]
const displayRelativePath = (path: string) => path.replace(/^NOMAD-Shared(?=\/|$)/, 'OFFGRID Shared')
type FileSort = 'name' | 'size' | 'type' | 'modifiedAt'
function readSessionSort(): { sort: FileSort; direction: 'asc' | 'desc' } {
  try {
    const saved = JSON.parse(sessionStorage.getItem('offgrid-file-manager-sort') ?? '{}')
    return {
      sort: ['name', 'size', 'type', 'modifiedAt'].includes(saved.sort) ? saved.sort : 'name',
      direction: saved.direction === 'desc' ? 'desc' : 'asc',
    }
  } catch {
    return { sort: 'name', direction: 'asc' }
  }
}

export default function FileManagerPage({ roots: initialRoots, volumes: initialVolumes }: Props) {
  const [initialNavigation] = useState(() => {
    const query = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search)
    const requested = query?.get('root')
    const rootId = initialRoots.find((root) => root.id === requested)?.id ??
      initialRoots.find((root) => root.state === 'available')?.id ?? initialRoots[0]?.id ?? ''
    const folder = requested === rootId ? (query?.get('folder') ?? '') : ''
    return { rootId, folder }
  })
  const [roots, setRoots] = useState(initialRoots)
  const [volumes] = useState(initialVolumes)
  const [activeId, setActiveId] = useState(initialNavigation.rootId)
  const [showStorageNav, setShowStorageNav] = useState(false)
  const [expandedVolumes, setExpandedVolumes] = useState<Record<string, boolean>>({})
  const [expandedQuick, setExpandedQuick] = useState<Record<string, boolean>>({})
  const [listing, setListing] = useState<Listing | null>(null)
  const [path, setPath] = useState(initialNavigation.folder)
  const [pathHistory, setPathHistory] = useState<string[]>(initialNavigation.folder ? ['', initialNavigation.folder] : [''])
  const [historyIndex, setHistoryIndex] = useState(initialNavigation.folder ? 1 : 0)
  const [search, setSearch] = useState('')
  const [initialSort] = useState(readSessionSort)
  const [sort, setSort] = useState<FileSort>(initialSort.sort)
  const [direction, setDirection] = useState<'asc' | 'desc'>(initialSort.direction)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string[]>([])
  const [view, setView] = useState<'list' | 'grid'>(() => {
    try {
      return localStorage.getItem('nomad-file-manager-view') === 'grid' ? 'grid' : 'list'
    } catch {
      return 'list'
    }
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [uploads, setUploads] = useState<UploadItem[]>([])
  const [transferProgress, setTransferProgress] = useState<{
    current: number
    total: number
    name: string
    mode: 'copy' | 'move'
  } | null>(null)
  const [copyDialog, setCopyDialog] = useState<{ mode: 'copy' | 'move'; entries: Entry[] } | null>(
    null
  )
  const [destinationId, setDestinationId] = useState('')
  const [destinationPath, setDestinationPath] = useState('')
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)
  const xhrRef = useRef<XMLHttpRequest | null>(null)
  const cancelQueueRef = useRef(false)
  const listingRequest = useRef(0)
  const activeRoot = roots.find((root) => root.id === activeId)

  const selectRoot = (rootId: string) => {
    listingRequest.current++
    setListing(null)
    setActiveId(rootId)
    const selectedRoot = roots.find((root) => root.id === rootId)
    if (selectedRoot) setExpandedVolumes((current) => ({ ...current, [selectedRoot.volumeKey]: true }))
    setShowStorageNav(false)
    setPath('')
    setPage(1)
    setSearch('')
    setSelected([])
    setPathHistory([''])
    setHistoryIndex(0)
    if (rootId === activeId) void load({ rootId, path: '', page: 1, search: '' })
  }

  const navigateTo = (nextPath: string) => {
    setPath(nextPath)
    setPage(1)
    setPathHistory((items) => [...items.slice(0, historyIndex + 1), nextPath])
    setHistoryIndex(historyIndex + 1)
    void load({ path: nextPath, page: 1 })
  }
  const navigateHistory = (nextIndex: number) => {
    const nextPath = pathHistory[nextIndex]
    if (nextPath === undefined) return
    setHistoryIndex(nextIndex)
    setPath(nextPath)
    setPage(1)
    void load({ path: nextPath, page: 1 })
  }

  const load = useCallback(
    async (opts: { rootId?: string; path?: string; page?: number; search?: string } = {}) => {
      const targetRoot = opts.rootId ?? activeId
      const targetPath = opts.path ?? path
      const targetPage = opts.page ?? page
      const targetSearch = opts.search ?? search
      if (!targetRoot) {
        setListing(null)
        return
      }
      const requestId = ++listingRequest.current
      setBusy(true)
      setError('')
      try {
        const response = await axios.get<Listing>('/api/file-manager/list', {
          // URLSearchParams escapes commas in folder names. The server's query
          // parser otherwise interprets an unescaped comma as an array.
          params: new URLSearchParams({
            rootId: targetRoot,
            path: targetPath,
            search: targetSearch,
            sort,
            direction,
            page: String(targetPage),
          }),
        })
        if (requestId !== listingRequest.current) return
        setListing(response.data)
        setPath(response.data.path)
        setPage(response.data.page)
        setSelected([])
      } catch (cause) {
        if (requestId !== listingRequest.current) return
        setListing(null)
        setError(
          errorText(
            cause,
            'This storage folder could not be opened. Check its availability in Storage settings.'
          )
        )
      } finally {
        if (requestId === listingRequest.current) setBusy(false)
      }
    },
    [activeId, direction, page, path, search, sort]
  )

  useEffect(() => {
    if (activeId) void load({ rootId: activeId, path, page: 1 })
  }, [activeId]) // selecting a different root resets path in selectRoot
  useEffect(() => {
    if (!activeId) return
    const url = new URL(window.location.href)
    url.searchParams.set('root', activeId)
    if (path) url.searchParams.set('folder', path)
    else url.searchParams.delete('folder')
    window.history.replaceState(window.history.state, '', url)
  }, [activeId, path])
  useEffect(() => {
    if (activeId) void load({ page: 1 })
  }, [sort, direction])
  useEffect(() => {
    try {
      sessionStorage.setItem('offgrid-file-manager-sort', JSON.stringify({ sort, direction }))
    } catch {
      /* Sorting still works when session storage is unavailable. */
    }
  }, [sort, direction])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (activeId) void load({ search, page: 1 })
    }, 220)
    return () => window.clearTimeout(timer)
  }, [search])
  useEffect(() => {
    try {
      localStorage.setItem('nomad-file-manager-view', view)
    } catch {
      /* storage may be disabled */
    }
  }, [view])

  const volumeGroups = useMemo(
    () => volumes.map((volume) => ({
      key: volume.id,
      label: volume.kind === 'removable' ? 'microSD Card' : 'Internal Storage',
      physicalVolumeKey: volume.id,
      totalBytes: volume.totalBytes,
      usedBytes: volume.usedBytes,
      availableBytes: volume.availableBytes,
      state: volume.state,
      readOnly: volume.readOnly,
      filesystem: volume.filesystem,
      roots: roots.filter((root) => volume.locationIds.includes(root.locationId)),
    })),
    [roots, volumes]
  )
  const quickGroups = useMemo(() => quickCategories.map(([category, label]) => ({
    category, label, roots: roots.filter((root) => (root.categories ?? [root.category]).includes(category)),
  })).filter((group) => group.roots.length > 0), [roots])
  useEffect(() => {
    if (activeRoot) setExpandedVolumes((current) => ({ ...current, [activeRoot.volumeKey]: true }))
  }, [activeRoot?.volumeKey])
  const breadcrumbs = useMemo(
    () =>
      path
        ? path
            .split('/')
            .map((name, index, parts) => ({ name, path: parts.slice(0, index + 1).join('/') }))
        : [],
    [path]
  )
  const refresh = () => {
    setNotice('')
    void load()
  }

  const createFolder = async () => {
    const name = window.prompt('New folder name')?.trim()
    if (!name || !activeId) return
    setError('')
    setNotice('')
    try {
      await axios.post('/api/file-manager/folders', { rootId: activeId, path, name })
      setNotice(`Created “${name}”.`)
      await load()
    } catch (cause) {
      setError(errorText(cause, 'The folder could not be created.'))
    }
  }
  const rename = async (entry: Entry) => {
    const name = window.prompt('Rename item', entry.name)?.trim()
    if (!name || name === entry.name || !activeId) return
    try {
      await axios.patch('/api/file-manager/rename', { rootId: activeId, path: entry.path, name })
      setNotice(`Renamed to “${name}”.`)
      await load()
    } catch (cause) {
      setError(errorText(cause, 'The item could not be renamed.'))
    }
  }
  const remove = async (entry: Entry) => {
    if (
      !activeId ||
      !window.confirm(
        `Permanently delete “${entry.name}”${entry.type === 'directory' ? ' and everything inside it' : ''}? This cannot be undone.`
      )
    )
      return
    try {
      await axios.delete('/api/file-manager/remove', {
        data: { rootId: activeId, path: entry.path, confirmed: true },
      })
      setNotice(`Deleted “${entry.name}”.`)
      await load()
    } catch (cause) {
      setError(errorText(cause, 'The item could not be deleted.'))
    }
  }
  const beginTransfer = (mode: 'copy' | 'move', entries: Entry[]) => {
    setCopyDialog({ mode, entries })
    setDestinationId(activeId)
    setDestinationPath(path)
  }
  const transfer = async () => {
    if (!copyDialog || !activeId) return
    setBusy(true)
    setError('')
    try {
      for (const [index, entry] of copyDialog.entries.entries()) {
        setTransferProgress({
          current: index + 1,
          total: copyDialog.entries.length,
          name: entry.name,
          mode: copyDialog.mode,
        })
        await axios.post('/api/file-manager/transfer', {
          rootId: activeId,
          sourcePath: entry.path,
          destinationRootId: destinationId,
          destinationPath,
          mode: copyDialog.mode,
        })
      }
      setNotice(
        `${copyDialog.mode === 'copy' ? 'Copied' : 'Moved'} ${copyDialog.entries.length} item${copyDialog.entries.length === 1 ? '' : 's'}.`
      )
      setCopyDialog(null)
      await load()
    } catch (cause) {
      setError(errorText(cause, 'The item could not be transferred.'))
    } finally {
      setBusy(false)
      setTransferProgress(null)
    }
  }
  const transferSelected = (mode: 'copy' | 'move') => {
    const entries =
      listing?.entries.filter((entry) => selected.includes(entry.path) && entry.type !== 'link') ??
      []
    if (entries.length) beginTransfer(mode, entries)
  }
  const removeSelected = async () => {
    const entries =
      listing?.entries.filter((entry) => selected.includes(entry.path) && entry.type !== 'link') ??
      []
    if (
      !activeId ||
      !entries.length ||
      !window.confirm(
        `Permanently delete ${entries.length} selected item${entries.length === 1 ? '' : 's'}${entries.some((entry) => entry.type === 'directory') ? ' and all contents of selected folders' : ''}? This cannot be undone.`
      )
    )
      return
    setBusy(true)
    setError('')
    try {
      for (const entry of entries)
        await axios.delete('/api/file-manager/remove', {
          data: { rootId: activeId, path: entry.path, confirmed: true },
        })
      setNotice(`Deleted ${entries.length} item${entries.length === 1 ? '' : 's'}.`)
      await load()
    } catch (cause) {
      setError(
        errorText(
          cause,
          'Some selected items could not be deleted. Refresh the folder to see which remain.'
        )
      )
    } finally {
      setBusy(false)
    }
  }

  const ensureFolder = async (rootId: string, relativeFolder: string) => {
    let current = ''
    for (const part of relativeFolder.split('/').filter(Boolean)) {
      current = current ? `${current}/${part}` : part
      try {
        await axios.post('/api/file-manager/folders', {
          rootId,
          path: parentPath(current),
          name: part,
        })
      } catch (cause) {
        if (!axios.isAxiosError(cause) || cause.response?.status !== 409) throw cause
      }
    }
  }
  const startUploads = async (files: File[]) => {
    if (!activeId || activeRoot?.readOnly) return
    cancelQueueRef.current = false
    const entries = files.map((file) => ({
      file,
      relativePath:
        (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
      progress: 0,
      state: 'queued' as const,
    }))
    setUploads(entries)
    setError('')
    for (let index = 0; index < entries.length; index++) {
      if (cancelQueueRef.current) {
        setUploads((items) =>
          items.map((item, i) => (i >= index ? { ...item, state: 'cancelled' } : item))
        )
        break
      }
      const item = entries[index]
      const subPath = parentPath(item.relativePath)
      const destinationPath = path ? `${path}/${subPath}`.replace(/\/$/, '') : subPath
      try {
        if (subPath) await ensureFolder(activeId, destinationPath)
        await new Promise<void>((resolveUpload, rejectUpload) => {
          const xhr = new XMLHttpRequest()
          xhrRef.current = xhr
          xhr.open(
            'PUT',
            `/api/file-manager/upload?rootId=${encodeURIComponent(activeId)}&path=${encodeURIComponent(destinationPath)}&name=${encodeURIComponent(item.file.name)}`
          )
          xhr.setRequestHeader('Content-Type', 'application/octet-stream')
          xhr.setRequestHeader('X-XSRF-TOKEN', csrf())
          xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest')
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable)
              setUploads((items) =>
                items.map((candidate, i) =>
                  i === index
                    ? {
                        ...candidate,
                        progress: Math.round((event.loaded / event.total) * 100),
                        state: 'uploading',
                      }
                    : candidate
                )
              )
          }
          xhr.onload = () =>
            xhr.status >= 200 && xhr.status < 300
              ? resolveUpload()
              : rejectUpload(
                  new Error(
                    (() => {
                      try {
                        return JSON.parse(xhr.responseText).error
                      } catch {
                        return `Upload failed (HTTP ${xhr.status}).`
                      }
                    })()
                  )
                )
          xhr.onerror = () =>
            rejectUpload(
              new Error('Network error during upload. Retry starts the file from the beginning.')
            )
          xhr.onabort = () => rejectUpload(new DOMException('Upload cancelled', 'AbortError'))
          setUploads((items) =>
            items.map((candidate, i) =>
              i === index ? { ...candidate, state: 'uploading' } : candidate
            )
          )
          xhr.send(item.file)
        })
        setUploads((items) =>
          items.map((candidate, i) =>
            i === index ? { ...candidate, progress: 100, state: 'done' } : candidate
          )
        )
      } catch (cause) {
        const state =
          cause instanceof DOMException && cause.name === 'AbortError' ? 'cancelled' : 'failed'
        setUploads((items) =>
          items.map((candidate, i) =>
            i === index
              ? { ...candidate, state, error: errorText(cause, 'Upload failed.') }
              : candidate
          )
        )
        if (state === 'failed') setError(errorText(cause, 'Upload failed.'))
      } finally {
        xhrRef.current = null
      }
    }
    await load()
  }
  const cancelUploads = () => {
    cancelQueueRef.current = true
    xhrRef.current?.abort()
  }
  const retryFailed = () => {
    const files = uploads
      .filter((item) => item.state === 'failed' || item.state === 'cancelled')
      .map((item) => item.file)
    if (files.length) void startUploads(files)
  }
  const acceptFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (files.length) void startUploads(files)
  }
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length) void startUploads(files)
  }
  const toggleSort = (column: typeof sort) => {
    if (sort === column) setDirection((current) => (current === 'asc' ? 'desc' : 'asc'))
    else {
      setSort(column)
      setDirection('asc')
    }
  }
  const clickDownload = (entry: Entry) => {
    if (!activeId) return
    const anchor = document.createElement('a')
    anchor.href = `/api/file-manager/download?rootId=${encodeURIComponent(activeId)}&path=${encodeURIComponent(entry.path)}`
    anchor.rel = 'noreferrer'
    anchor.download = entry.name
    anchor.click()
  }
  const toggleSelection = (entry: Entry) =>
    setSelected((items) =>
      items.includes(entry.path)
        ? items.filter((item) => item !== entry.path)
        : [...items, entry.path]
    )

  return (
    <AppLayout>
      <Head title="Files" />
      <main className="mx-auto w-full max-w-[1600px] min-w-0 space-y-5 p-3 text-text-primary sm:p-5 lg:p-7">
        <ServicePageHeader
          title="File Manager"
          description="Browse and manage files in your configured OFFGRID storage locations."
          icon={<IconFolder size={22} />}
          actions={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/settings/storage"
                className="inline-flex min-h-10 items-center rounded-control border border-border-default px-3 text-sm font-semibold text-text-primary hover:bg-surface-secondary"
              >
                Storage settings
              </Link>
            </div>
          }
        />
        <div className="grid min-w-0 gap-4 lg:grid-cols-[calc(250px*1.25)_minmax(0,1fr)]">
          <aside className="min-w-0 rounded-card border border-border-subtle bg-surface-primary p-3 shadow-sm sm:p-4">
            <div className="flex items-center justify-between gap-2 px-2 pb-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-text-muted">
                Physical Storage
              </h2>
              <button
                type="button"
                aria-expanded={showStorageNav}
                onClick={() => setShowStorageNav((visible) => !visible)}
                className="rounded-control px-2 py-1 text-xs font-semibold text-brand-primary hover:bg-surface-secondary lg:hidden"
              >
                {showStorageNav ? 'Hide folders' : 'Show folders'}
              </button>
            </div>
            <div className={`${showStorageNav ? 'block' : 'hidden'} lg:block`}>
              <nav
                aria-label="Physical storage volumes"
                className="max-h-[65vh] space-y-2 overflow-y-auto"
              >
                {volumeGroups.map((volume) => {
                  const expanded = expandedVolumes[volume.key] ?? volume.roots.some((root) => root.id === activeId)
                  const usedPercent = volume.totalBytes && volume.usedBytes !== null
                    ? Math.max(0, Math.min(100, (volume.usedBytes / volume.totalBytes) * 100))
                    : null
                  return (
                    <section key={volume.key} className="overflow-hidden rounded-control border border-border-subtle bg-surface-secondary">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() => setExpandedVolumes((current) => ({ ...current, [volume.key]: !expanded }))}
                        className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold text-text-primary hover:bg-surface-primary"
                      >
                        {volume.label === 'microSD Card' ? <IconDeviceSdCard size={18} className="shrink-0 text-brand-primary" /> : <IconDeviceDesktop size={18} className="shrink-0 text-brand-primary" />}
                        <IconChevronDown size={14} className={`shrink-0 transition-transform ${expanded ? '' : '-rotate-90'}`} />
                        <span className="min-w-0 flex-1 truncate">{volume.label}</span>
                        {volume.roots.some((root) => root.id === activeId) && <span className="text-xs text-brand-primary">Active</span>}
                      </button>
                      <div className="px-3 pb-2">
                        {volume.totalBytes !== null || volume.availableBytes !== null ? (
                          <>
                            <p className="text-xs text-text-muted">
                              {volume.state === 'available' ? `${capacityValue(volume.availableBytes)} available · ${capacityValue(volume.usedBytes)} used of ${capacityValue(volume.totalBytes)}` : `${volume.state} · capacity unavailable`}
                              {volume.readOnly ? ' · read-only' : ' · read/write'}
                              {volume.filesystem ? ` · ${volume.filesystem}` : ''}
                            </p>
                            {usedPercent !== null && (
                              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-primary" role="img" aria-label={`${Math.round(usedPercent)} percent of ${volume.label} capacity used`}>
                                <div className="h-full rounded-full bg-brand-primary" style={{ width: `${usedPercent}%` }} />
                              </div>
                            )}
                          </>
                        ) : <p className="text-xs text-text-muted">{volume.state} · capacity unavailable</p>}
                      </div>
                      {expanded && (
                        <div className="space-y-1 border-t border-border-subtle p-2" aria-label={`${volume.label} folders`}>
                          {volume.roots.map((root) => (
                            <button
                              key={root.id}
                              type="button"
                              aria-current={activeId === root.id ? 'page' : undefined}
                              title={`${root.locationLabel} · ${root.folderLabel}${root.readOnly ? ' · read-only' : ''}`}
                              onClick={() => selectRoot(root.id)}
                              className={`flex min-h-11 w-full min-w-0 items-center gap-2 rounded-control px-3 py-2 text-left text-sm ${activeId === root.id ? 'bg-brand-primary text-on-primary' : 'text-text-primary hover:bg-surface-primary'}`}
                            >
                              <IconFolder size={17} className="shrink-0" />
                              <span className="min-w-0 flex-1 truncate">{root.folderLabel}</span>
                              {root.state !== 'available' ? <span className="shrink-0 text-xs">{root.state}</span> : root.readOnly ? <span className="shrink-0 text-xs">Read only</span> : null}
                            </button>
                          ))}
                          {!volume.roots.length && <p className="px-3 py-2 text-sm text-text-muted">No authorized folders on this volume.</p>}
                        </div>
                      )}
                    </section>
                  )
                })}
                <section className="pt-3" aria-label="Quick Access">
                  <h3 className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">Quick Access</h3>
                  <div className="space-y-1">
                    {quickGroups.map(({ category, label, roots: members }) => {
                      const Icon = quickAccessIcons[category] ?? IconFolder
                      const multiple = members.length > 1
                      const expanded = !!expandedQuick[category]
                      const selected = members.some((root) => root.id === activeId)
                      return <div key={category}>
                        <button type="button" aria-expanded={multiple ? expanded : undefined}
                          aria-current={!multiple && selected ? 'page' : undefined}
                          onClick={() => multiple
                            ? setExpandedQuick((current) => ({ ...current, [category]: !expanded }))
                            : selectRoot(members[0].id)}
                          className={`flex min-h-10 w-full min-w-0 items-center gap-2 rounded-control px-3 py-2 text-left text-sm ${selected && !multiple ? 'bg-brand-primary text-on-primary' : 'text-text-primary hover:bg-surface-secondary'}`}>
                          <Icon size={17} className="shrink-0 text-current"/>
                          <span className="min-w-0 flex-1 font-medium">{label}</span>
                          {multiple && <IconChevronDown size={15} className={`shrink-0 ${expanded ? '' : '-rotate-90'}`}/>}
                        </button>
                        {multiple && expanded && <div className="ml-4 space-y-1 border-l border-border-subtle pl-2">
                          {members.map((root) => {
                            const sameVolume = members.filter((item) => item.physicalVolumeKey === root.physicalVolumeKey).length > 1
                            return <button key={root.id} type="button" aria-current={activeId === root.id ? 'page' : undefined}
                              onClick={() => selectRoot(root.id)}
                              className={`flex min-h-10 w-full min-w-0 items-start gap-2 rounded-control px-2 py-2 text-left text-sm ${activeId === root.id ? 'bg-brand-primary text-on-primary' : 'text-text-primary hover:bg-surface-secondary'}`}>
                              {root.physicalVolumeKey.startsWith('removable-') ? <IconDeviceSdCard size={16} className="mt-0.5 shrink-0"/> : <IconDeviceDesktop size={16} className="mt-0.5 shrink-0"/>}
                              <span className="min-w-0 break-words">{root.volumeLabel}
                                {sameVolume && <span className="block break-words text-xs opacity-80">
                                  {root.locationKind === 'removable' ? '' : `${root.locationLabel} / `}{displayRelativePath(root.relativePath)}
                                </span>}
                                {root.state !== 'available' && <span className="block text-xs">{root.state}</span>}
                              </span>
                            </button>
                          })}
                        </div>}
                      </div>
                    })}
                    {!roots.length && <p className="px-3 py-2 text-sm text-text-muted">Authorize a shared folder to add File Manager access.</p>}
                  </div>
                </section>
              </nav>
              {!roots.length && (
                <p className="p-2 text-sm text-text-muted">
                  No authorized shared directories are available. Review Storage access in Settings; unavailable storage is not treated as empty.
                </p>
              )}
            </div>
          </aside>

          <section className="min-w-0 space-y-3">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-card border border-border-subtle bg-surface-primary p-3 shadow-sm sm:p-4">
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                  <button
                    type="button"
                    aria-label="Go back"
                    disabled={historyIndex <= 0}
                    className="rounded-control p-2 hover:bg-surface-secondary disabled:opacity-40"
                    onClick={() => navigateHistory(historyIndex - 1)}
                  >
                    <IconArrowLeft size={17} />
                  </button>
                  <button
                    type="button"
                    aria-label="Go forward"
                    disabled={historyIndex >= pathHistory.length - 1}
                    className="rounded-control p-2 hover:bg-surface-secondary disabled:opacity-40"
                    onClick={() => navigateHistory(historyIndex + 1)}
                  >
                    <IconArrowRight size={17} />
                  </button>
                  <button
                    type="button"
                    className="font-semibold text-brand-primary hover:underline"
                    onClick={() => navigateTo('')}
                  >
                    {activeRoot?.volumeLabel ?? 'Storage'}
                  </button>
                  {activeRoot && (
                    <>
                      <span aria-hidden="true" className="text-text-muted">/</span>
                      {activeRoot.locationKind !== 'removable' && (
                        <>
                          <span className="min-w-0 break-words text-text-secondary">{activeRoot.locationLabel}</span>
                          <span aria-hidden="true" className="text-text-muted">/</span>
                        </>
                      )}
                      <button
                        type="button"
                        className="min-w-0 break-words text-left font-semibold text-brand-primary hover:underline"
                        onClick={() => navigateTo('')}
                        title={activeRoot.locationLabel}
                      >
                        {activeRoot.relativePath.replace(/^NOMAD-Shared(?=\/|$)/, 'OFFGRID Shared') || activeRoot.folderLabel}
                      </button>
                    </>
                  )}
                  {breadcrumbs.map((crumb) => (
                    <span key={crumb.path} className="flex min-w-0 items-center gap-2">
                      <span aria-hidden="true" className="text-text-muted">
                        /
                      </span>
                      <button
                        type="button"
                        className="max-w-48 truncate text-brand-primary hover:underline"
                        onClick={() => navigateTo(crumb.path)}
                      >
                        {crumb.name}
                      </button>
                    </span>
                  ))}
                </div>
                {activeRoot && (
                  <p className="mt-1 text-xs text-text-muted">
                    {activeRoot.state === 'available' ? 'Authorized folder' : `Storage ${activeRoot.state}`}
                    {activeRoot.readOnly ? ' · read-only' : ''}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <StyledButton
                  size="sm"
                  variant="secondary"
                  icon="IconFolderShare"
                  onClick={createFolder}
                  disabled={!activeRoot || activeRoot.readOnly || activeRoot.state !== 'available'}
                >
                  New folder
                </StyledButton>
                <StyledButton
                  size="sm"
                  icon="IconUpload"
                  onClick={() => inputRef.current?.click()}
                  disabled={!activeRoot || activeRoot.readOnly || activeRoot.state !== 'available'}
                >
                  Upload files
                </StyledButton>
                <StyledButton
                  size="sm"
                  variant="outline"
                  onClick={() => folderInputRef.current?.click()}
                  disabled={!activeRoot || activeRoot.readOnly || activeRoot.state !== 'available'}
                >
                  Upload folder
                </StyledButton>
                <StyledButton size="sm" variant="ghost" icon="IconRefresh" onClick={refresh}>
                  Refresh
                </StyledButton>
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={acceptFiles}
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={acceptFiles}
                  {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                />
              </div>
            </div>

            <ServiceToolbar
              label="File listing controls"
              className="grid-cols-1 md:grid-cols-[minmax(180px,1fr)_auto_auto]"
            >
              <label className="relative block min-w-0">
                <IconSearch
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.currentTarget.value)}
                  placeholder="Search this folder"
                  className="min-h-10 w-full rounded-control border border-border-default bg-surface-primary pl-9 pr-3 text-sm text-text-primary outline-none focus:ring-2 focus:ring-focus-ring"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-text-secondary">
                Sort by
                <select
                  value={sort}
                  onChange={(event) => setSort(event.currentTarget.value as typeof sort)}
                  className="min-h-10 rounded-control border border-border-default bg-surface-primary px-2 text-sm text-text-primary"
                >
                  <option value="name">Name</option>
                  <option value="size">Size</option>
                  <option value="type">Type</option>
                  <option value="modifiedAt">Modified</option>
                </select>
                <button
                  type="button"
                  title={direction === 'asc' ? 'Ascending' : 'Descending'}
                  aria-label={direction === 'asc' ? 'Sort direction: Ascending' : 'Sort direction: Descending'}
                  onClick={() => setDirection((current) => (current === 'asc' ? 'desc' : 'asc'))}
                  className="rounded-control p-2 hover:bg-surface-secondary"
                >
                  {direction === 'asc' ? <IconArrowUp size={18} /> : <IconArrowDown size={18} />}
                </button>
              </label>
              <div className="flex justify-end gap-1" aria-label="View mode">
                <button
                  type="button"
                  aria-label="List view"
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                  className={`rounded-control p-2 ${view === 'list' ? 'bg-brand-primary text-on-primary' : 'hover:bg-surface-secondary'}`}
                >
                  <IconList size={19} />
                </button>
                <button
                  type="button"
                  aria-label="Grid view"
                  aria-pressed={view === 'grid'}
                  onClick={() => setView('grid')}
                  className={`rounded-control p-2 ${view === 'grid' ? 'bg-brand-primary text-on-primary' : 'hover:bg-surface-secondary'}`}
                >
                  <IconLayoutGrid size={19} />
                </button>
              </div>
            </ServiceToolbar>

            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-3 rounded-card border border-state-error/50 bg-state-error/10 p-3 text-sm text-state-error"
              >
                <span className="min-w-0 flex-1">{error}</span>
                <button type="button" onClick={refresh} className="rounded-control border border-state-error/40 px-3 py-1.5 font-semibold hover:bg-state-error/10">Retry</button>
              </div>
            )}
            {notice && (
              <div
                role="status"
                className="rounded-card border border-state-success/50 bg-state-success/10 p-3 text-sm text-text-primary"
              >
                {notice}
              </div>
            )}
            {activeRoot && activeRoot.state !== 'available' && (
              <div
                role="status"
                className="rounded-card border border-state-warning/50 bg-state-warning/10 p-4 text-sm"
              >
                {storageProblemLabel(activeRoot)}. Its saved assignment is
                preserved. Reconnect or restore access to browse it; writes will not be redirected
                to another volume.
              </div>
            )}

            {selected.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-card border border-border-subtle bg-surface-primary p-3">
                <span className="mr-auto text-sm font-medium">{selected.length} selected</span>
                <button
                  className="rounded-control px-3 py-2 text-sm hover:bg-surface-secondary"
                  onClick={() => transferSelected('copy')}
                >
                  <IconCopy size={16} className="mr-1 inline" />
                  Copy to…
                </button>
                <button
                  className="rounded-control px-3 py-2 text-sm hover:bg-surface-secondary"
                  onClick={() => transferSelected('move')}
                >
                  <IconArrowsExchange size={16} className="mr-1 inline" />
                  Move to…
                </button>
                <button
                  className="rounded-control px-3 py-2 text-sm text-state-error hover:bg-state-error/10"
                  onClick={() => void removeSelected()}
                >
                  <IconTrash size={16} className="mr-1 inline" />
                  Delete selected
                </button>
              </div>
            )}

            <div
              onDragEnter={(event) => {
                event.preventDefault()
                setDragging(true)
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false)
              }}
              onDrop={onDrop}
              className={`min-h-[340px] min-w-0 overflow-hidden rounded-card border bg-surface-primary shadow-sm ${dragging ? 'border-brand-primary ring-2 ring-brand-primary' : 'border-border-subtle'}`}
            >
              {dragging && (
                <p className="m-3 rounded-control bg-brand-primary p-3 text-center text-sm font-semibold text-on-primary">
                  Drop files to upload into this folder
                </p>
              )}
              {listing?.truncated && (
                <p
                  role="status"
                  className="m-3 rounded-control border border-state-warning/50 p-3 text-sm"
                >
                  This folder has more than {listing.entries.length.toLocaleString()} entries.
                  Search within this folder to narrow the list.
                </p>
              )}
              {!listing && busy ? (
                <p className="p-8 text-center text-sm text-text-muted">Opening storage…</p>
              ) : listing?.entries.length ? (
                view === 'list' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                      <thead className="border-b border-border-subtle bg-surface-secondary text-text-secondary">
                        <tr>
                          <th className="w-11 p-3">
                            <span className="sr-only">Select</span>
                          </th>
                          <th className="p-3" aria-sort={sort === 'name' ? direction === 'asc' ? 'ascending' : 'descending' : 'none'}>
                            <button onClick={() => toggleSort('name')} className="font-semibold">
                              Name
                            </button>
                          </th>
                          <th className="p-3" aria-sort={sort === 'type' ? direction === 'asc' ? 'ascending' : 'descending' : 'none'}>
                            <button onClick={() => toggleSort('type')} className="font-semibold">
                              Type
                            </button>
                          </th>
                          <th className="p-3 text-right" aria-sort={sort === 'size' ? direction === 'asc' ? 'ascending' : 'descending' : 'none'}>
                            <button onClick={() => toggleSort('size')} className="font-semibold">
                              Size
                            </button>
                          </th>
                          <th className="p-3" aria-sort={sort === 'modifiedAt' ? direction === 'asc' ? 'ascending' : 'descending' : 'none'}>
                            <button
                              onClick={() => toggleSort('modifiedAt')}
                              className="font-semibold"
                            >
                              Modified
                            </button>
                          </th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle">
                        {listing.entries.map((entry) => (
                          <tr key={entry.path} className="hover:bg-surface-secondary/60">
                            <td className="p-3">
                              <input
                                aria-label={`Select ${entry.name}`}
                                type="checkbox"
                                checked={selected.includes(entry.path)}
                                onChange={() => toggleSelection(entry)}
                              />
                            </td>
                            <td className="max-w-[400px] p-3">
                              <button
                                disabled={entry.type === 'link'}
                                onClick={() => entry.type === 'directory' && navigateTo(entry.path)}
                                className="flex max-w-full items-center gap-2 text-left font-medium text-brand-primary disabled:text-text-muted"
                              >
                                <span className="shrink-0">
                                  {entry.type === 'directory' ? (
                                    <IconFolder size={18} />
                                  ) : (
                                    <IconFile size={18} />
                                  )}
                                </span>
                                <span className="truncate">{entry.name}</span>
                                {entry.type === 'link' && (
                                  <span className="text-xs text-text-muted">link blocked</span>
                                )}
                              </button>
                            </td>
                            <td className="p-3 text-text-secondary">
                              {entry.type === 'file'
                                ? entry.extension.toUpperCase() || 'File'
                                : entry.type}
                            </td>
                            <td className="p-3 text-right tabular-nums text-text-secondary">
                              {sizeLabel(entry.size)}
                            </td>
                            <td className="p-3 whitespace-nowrap text-text-secondary">
                              {dateLabel(entry.modifiedAt)}
                            </td>
                            <td className="p-3">
                              <div className="flex justify-end gap-1">
                                <button
                                  title="Download"
                                  disabled={entry.type !== 'file'}
                                  onClick={() => clickDownload(entry)}
                                  className="rounded-control p-2 hover:bg-surface-secondary disabled:opacity-40"
                                >
                                  <IconDownload size={17} />
                                </button>
                                <button
                                  title="Rename"
                                  disabled={entry.type === 'link'}
                                  onClick={() => void rename(entry)}
                                  className="rounded-control p-2 hover:bg-surface-secondary"
                                >
                                  <IconPencil size={17} />
                                </button>
                                <button
                                  title="Copy"
                                  disabled={entry.type === 'link'}
                                  onClick={() => beginTransfer('copy', [entry])}
                                  className="rounded-control p-2 hover:bg-surface-secondary"
                                >
                                  <IconCopy size={17} />
                                </button>
                                <button
                                  title="Move"
                                  disabled={entry.type === 'link'}
                                  onClick={() => beginTransfer('move', [entry])}
                                  className="rounded-control p-2 hover:bg-surface-secondary"
                                >
                                  <IconArrowsExchange size={17} />
                                </button>
                                <button
                                  title="Delete permanently"
                                  disabled={entry.type === 'link'}
                                  onClick={() => void remove(entry)}
                                  className="rounded-control p-2 text-state-error hover:bg-state-error/10"
                                >
                                  <IconTrash size={17} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="grid min-w-0 grid-cols-2 gap-3 p-3 sm:grid-cols-3 xl:grid-cols-4">
                    {listing.entries.map((entry) => (
                      <article
                        key={entry.path}
                        className={`min-w-0 rounded-card border border-border-subtle p-3 ${selected.includes(entry.path) ? 'ring-2 ring-brand-primary' : ''}`}
                      >
                        <label className="flex min-w-0 items-center gap-2">
                          <input
                            aria-label={`Select ${entry.name}`}
                            type="checkbox"
                            checked={selected.includes(entry.path)}
                            onChange={() => toggleSelection(entry)}
                          />
                          <span className="truncate text-xs text-text-muted">{entry.type}</span>
                        </label>
                        <button
                          disabled={entry.type === 'link'}
                          onClick={() => entry.type === 'directory' && navigateTo(entry.path)}
                          className="mt-3 flex min-h-20 w-full min-w-0 flex-col items-center justify-center gap-2 rounded-control bg-surface-secondary p-3 text-center text-sm font-semibold text-brand-primary"
                        >
                          <span>
                            {entry.type === 'directory' ? (
                              <IconFolder size={30} />
                            ) : (
                              <IconFile size={30} />
                            )}
                          </span>
                          <span className="line-clamp-2 break-all">{entry.name}</span>
                        </button>
                        <div className="mt-2 flex justify-between gap-1 text-xs text-text-muted">
                          <span>{sizeLabel(entry.size)}</span>
                          <button
                            onClick={() => void rename(entry)}
                            aria-label={`Rename ${entry.name}`}
                          >
                            <IconPencil size={15} />
                          </button>
                          <button
                            onClick={() => clickDownload(entry)}
                            disabled={entry.type !== 'file'}
                            aria-label={`Download ${entry.name}`}
                          >
                            <IconDownload size={15} />
                          </button>
                          <button
                            onClick={() => void remove(entry)}
                            aria-label={`Delete ${entry.name}`}
                          >
                            <IconTrash size={15} />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )
              ) : (
                listing && (
                  <div className="flex min-h-[330px] flex-col items-center justify-center p-8 text-center">
                    <IconFolder size={44} className="text-text-muted" />
                    <h2 className="mt-3 text-lg font-semibold">
                      {search ? 'No matching files' : 'This folder is empty'}
                    </h2>
                    <p className="mt-1 max-w-md text-sm text-text-muted">
                      {search
                        ? 'Try a different search in this folder.'
                        : 'Upload files, drag them here, or create a folder to get started.'}
                    </p>
                  </div>
                )
              )}
              {listing && listing.total > listing.pageSize && (
                <div className="flex items-center justify-between border-t border-border-subtle p-3 text-sm">
                  <span>
                    {listing.total.toLocaleString()} items · Page {listing.page} of{' '}
                    {Math.ceil(listing.total / listing.pageSize)}
                  </span>
                  <div className="flex gap-2">
                    <StyledButton
                      size="sm"
                      variant="outline"
                      disabled={listing.page <= 1 || busy}
                      onClick={() => void load({ page: page - 1 })}
                    >
                      Previous
                    </StyledButton>
                    <StyledButton
                      size="sm"
                      variant="outline"
                      disabled={listing.page >= Math.ceil(listing.total / listing.pageSize) || busy}
                      onClick={() => void load({ page: page + 1 })}
                    >
                      Next
                    </StyledButton>
                  </div>
                </div>
              )}
            </div>

            {uploads.length > 0 && (
              <section
                aria-label="Upload queue"
                className="space-y-3 rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="mr-auto font-semibold">Upload queue</h2>
                  {uploads.some(
                    (item) => item.state === 'uploading' || item.state === 'queued'
                  ) && (
                    <StyledButton size="sm" variant="outline" icon="IconX" onClick={cancelUploads}>
                      Cancel uploads
                    </StyledButton>
                  )}
                  {uploads.some(
                    (item) => item.state === 'failed' || item.state === 'cancelled'
                  ) && (
                    <StyledButton size="sm" icon="IconRefresh" onClick={retryFailed}>
                      Retry from beginning
                    </StyledButton>
                  )}
                  <button
                    aria-label="Dismiss upload queue"
                    onClick={() => setUploads([])}
                    className="rounded-control p-2 hover:bg-surface-secondary"
                  >
                    <IconX size={18} />
                  </button>
                </div>
                <ul className="max-h-52 space-y-2 overflow-y-auto">
                  {uploads.map((item, index) => (
                    <li
                      key={`${item.relativePath}:${index}`}
                      className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-sm"
                    >
                      <span className="truncate">{item.relativePath}</span>
                      <span className="text-text-muted">
                        {item.state === 'uploading' ? `${item.progress}%` : item.state}
                      </span>
                      {item.state === 'uploading' && (
                        <progress
                          className="col-span-2 h-2 w-full"
                          max={100}
                          value={item.progress}
                        />
                      )}
                      {item.error && (
                        <span className="col-span-2 text-xs text-state-error">{item.error}</span>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-text-muted">
                  Uploads stream to the selected storage location. A retry starts the affected file
                  from the beginning.
                </p>
              </section>
            )}
            {transferProgress && (
              <section
                role="status"
                aria-live="polite"
                className="space-y-2 rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm"
              >
                <div className="flex items-center gap-2 text-sm font-medium">
                  <IconArrowsExchange size={17} />
                  <span>
                    {transferProgress.mode === 'copy' ? 'Copying' : 'Moving'}{' '}
                    {transferProgress.current} of {transferProgress.total}: {transferProgress.name}
                  </span>
                </div>
                <progress className="h-2 w-full" />
                <p className="text-xs text-text-muted">
                  The transfer is running on this device. Large cross-volume copies are
                  integrity-checked before a move removes the source.
                </p>
              </section>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
              <span>{listing ? `${listing.total.toLocaleString()} items in this folder` : ''}</span>
              <span>
                Deletes are permanent. Storage locations remain independent; unavailable storage is
                never replaced automatically.
              </span>
            </div>
            {copyDialog && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="transfer-title"
                className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3"
              >
                <section className="w-full max-w-lg space-y-4 rounded-card border border-border-subtle bg-surface-primary p-5 text-text-primary shadow-xl">
                  <h2 id="transfer-title" className="text-lg font-semibold">
                    {copyDialog.mode === 'copy' ? 'Copy' : 'Move'}{' '}
                    {copyDialog.entries.length === 1
                      ? `“${copyDialog.entries[0].name}”`
                      : `${copyDialog.entries.length} selected items`}
                  </h2>
                  <p className="text-sm text-text-secondary">
                    Choose the configured destination. Cross-volume copies are verified before
                    originals are deleted.
                  </p>
                  <label className="block text-sm font-medium">
                    Destination storage
                    <select
                      value={destinationId}
                      onChange={(event) => setDestinationId(event.currentTarget.value)}
                      className="mt-1 min-h-11 w-full rounded-control border border-border-default bg-surface-primary px-3"
                    >
                      {roots
                        .filter((root) => root.state === 'available' && !root.readOnly)
                        .map((root) => (
                          <option key={root.id} value={root.id}>
                            {root.label}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="block text-sm font-medium">
                    Destination folder path
                    <input
                      value={destinationPath}
                      onChange={(event) => setDestinationPath(event.currentTarget.value)}
                      placeholder="Leave blank for the category root"
                      className="mt-1 min-h-11 w-full rounded-control border border-border-default bg-surface-primary px-3"
                    />
                    <span className="mt-1 block text-xs text-text-muted">
                      Use an existing folder path relative to the selected category root.
                    </span>
                  </label>
                  <div className="flex justify-end gap-2">
                    <StyledButton variant="ghost" onClick={() => setCopyDialog(null)}>
                      Cancel
                    </StyledButton>
                    <StyledButton loading={busy} onClick={() => void transfer()}>
                      {copyDialog.mode === 'copy' ? 'Copy items' : 'Move items'}
                    </StyledButton>
                  </div>
                </section>
              </div>
            )}
          </section>
        </div>
        <p className="text-xs text-text-muted">
          For advanced sharing and file tools,{' '}
          <Link className="underline" href="/file-manager/open">
            open Copyparty
          </Link>
          . Active web content is downloaded as a file and never executed by this same-origin
          manager.
        </p>
      </main>
    </AppLayout>
  )
}
