import { Head, router } from '@inertiajs/react'
import axios from 'axios'
import { IconArrowLeft, IconLink, IconRefresh, IconSearch, IconTrash } from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { MDXEditor, BlockTypeSelect, BoldItalicUnderlineToggles, CreateLink, ListsToggle, StrikeThroughSupSubToggles, UndoRedo, Separator, headingsPlugin, linkPlugin, linkDialogPlugin, listsPlugin, quotePlugin, toolbarPlugin, type MDXEditorMethods } from '@mdxeditor/editor'
import '@mdxeditor/editor/style.css'
import './notes.css'
import AppLayout from '~/layouts/AppLayout'
import ServicePageHeader from '~/components/ServicePageHeader'
import ServiceToolbar from '~/components/ServiceToolbar'
import ServiceStatusBadge from '~/components/ServiceStatusBadge'
import StyledButton from '~/components/StyledButton'
import { useThemeContext } from '~/providers/ThemeProvider'
import { safeNotesLink as safeLink } from '~/lib/notes-links'

type NoteSummary = { id: string; title: string; tags: string[]; createdAt: number; updatedAt: number; revision: string; locationId: string; locationLabel: string; available: boolean; readOnly: boolean }
type Note = NoteSummary & { content: string }
type StorageDirectory = { locationId: string; label: string; state: string; readOnly: boolean; path: string }
type StorageState = { available: boolean; writable: boolean; total: number; accessible: number; directories: StorageDirectory[]; unavailable: Array<{ locationId: string; label: string; reason: string }> }
type ScanState = { discovered: number; added: number; updated: number; unchanged: number; skipped: number; inaccessible: Array<{ label: string; reason: string }> }
type Props = { items: NoteSummary[]; total: number; offset: number; limit: number; tags: Array<{ tag: string; count: number }>; storage: StorageState; initialError?: string; lastScan?: ScanState | null }
type Draft = { title: string; content: string; tags: string[] }
type Conflict = { revision: string; title: string; tags: string[]; content: string }
const UUID = /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
const linkPluginWithSafety = linkPlugin({ validateUrl: safeLink })
const editorPlugins = [headingsPlugin(), listsPlugin(), quotePlugin(), linkPluginWithSafety, linkDialogPlugin(), toolbarPlugin({
  toolbarContents: () => <><UndoRedo/><Separator/><BlockTypeSelect/><Separator/><BoldItalicUnderlineToggles options={['Bold','Italic']}/><StrikeThroughSupSubToggles options={['Strikethrough']}/><Separator/><ListsToggle options={['bullet','number','check']}/><CreateLink/></>,
})]

function errorText(cause: unknown, fallback: string) {
  return axios.isAxiosError(cause) && typeof cause.response?.data?.error === 'string' ? cause.response.data.error : fallback
}
function tagsText(tags: string[]) { return tags.join(', ') }
function parseTags(value: string) { return [...new Set(value.split(',').map((tag) => tag.trim()).filter(Boolean))] }
function sortDate(value: number) { return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(value) : '' }

export default function NotesPage(props: Props) {
  const { theme } = useThemeContext()
  const [items, setItems] = useState(props.items)
  const [total, setTotal] = useState(props.total)
  const [tagOptions, setTagOptions] = useState(props.tags)
  const [storage, setStorage] = useState(props.storage)
  const [scanSummary, setScanSummary] = useState<ScanState | null>(props.lastScan ?? null)
  const [active, setActive] = useState<Note | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [selectedTag, setSelectedTag] = useState('')
  const [sort, setSort] = useState<'title'|'updated'>('updated')
  const [search, setSearch] = useState('')
  const [error, setError] = useState(props.initialError ?? '')
  const [notice, setNotice] = useState('')
  const [saveState, setSaveState] = useState<'Saved'|'Unsaved changes'|'Saving'|'Save failed'|'Storage unavailable'|'Editing conflict'>('Saved')
  const [loading, setLoading] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [view, setView] = useState<'list'|'editor'>('list')
  const [conflict, setConflict] = useState<Conflict | null>(null)
  const [linkPicker, setLinkPicker] = useState(false)
  const [linkTarget, setLinkTarget] = useState('')
  const [linkSearch, setLinkSearch] = useState('')
  const [linkItems, setLinkItems] = useState<NoteSummary[]>([])
  const [newLocation, setNewLocation] = useState(storage.directories.find((directory) => directory.state === 'available' && !directory.readOnly)?.locationId ?? '')
  const [offset, setOffset] = useState(props.items.length)
  const editorRef = useRef<MDXEditorMethods>(null)
  const activeRef = useRef<Note|null>(null)
  const draftRef = useRef<Draft|null>(null)
  const savingRef = useRef(false)
  const saveTimer = useRef<number|null>(null)
  const queryTimer = useRef<number|null>(null)
  const linkQuerySequence = useRef(0)
  const loadListRef = useRef<(append?: boolean) => Promise<void>>(() => Promise.resolve())

  const setCurrentDraft = useCallback((next: Draft | null | ((current: Draft | null) => Draft | null)) => {
    const resolved = typeof next === 'function' ? next(draftRef.current) : next
    draftRef.current = resolved; setDraft(resolved)
  }, [])
  const setCurrentNote = useCallback((next: Note | null) => { activeRef.current = next; setActive(next) }, [])
  const updateSummary = useCallback((note: NoteSummary) => setItems((current) => {
    const found = current.some((item) => item.id === note.id)
    return found ? current.map((item) => item.id === note.id ? note : item).sort((a,b) => sort === 'title' ? a.title.localeCompare(b.title) : b.updatedAt-a.updatedAt) : [note, ...current]
  }), [sort])

  const loadList = useCallback(async (append = false) => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ search, sort, offset: String(append ? offset : 0), limit: '100' })
      if (selectedTag) params.set('tag', selectedTag)
      const response = await axios.get(`/api/notes?${params}`)
      setItems((current) => append ? [...current, ...response.data.items.filter((item: NoteSummary) => !current.some((existing) => existing.id === item.id))] : response.data.items)
      setTotal(response.data.total)
      setTagOptions(response.data.tags)
      setOffset(append ? offset + response.data.items.length : response.data.items.length)
    } catch (cause) { setError(errorText(cause, 'Notes could not be loaded. Check the configured Notes storage and retry.')) }
    finally { setLoading(false) }
  }, [offset, search, selectedTag, sort])
  loadListRef.current = loadList

  useEffect(() => {
    if (queryTimer.current) window.clearTimeout(queryTimer.current)
    queryTimer.current = window.setTimeout(() => { void loadListRef.current(false) }, 180)
    return () => { if (queryTimer.current) window.clearTimeout(queryTimer.current) }
  }, [search, selectedTag, sort]) // list refresh intentionally debounced

  const openNote = useCallback(async (id: string) => {
    setLoading(true); setError(''); setNotice(''); setConflict(null)
    try {
      const response = await axios.get<Note>(`/api/notes/${encodeURIComponent(id)}`)
      const note = response.data
      setCurrentNote(note); setCurrentDraft({ title: note.title, content: note.content, tags: note.tags }); setSaveState('Saved'); setView('editor')
    } catch (cause) {
      setSaveState(axios.isAxiosError(cause) && cause.response?.status === 410 ? 'Storage unavailable' : 'Saved')
      setError(errorText(cause, 'This note could not be opened. Check its configured storage location.'))
    } finally { setLoading(false) }
  }, [setCurrentDraft, setCurrentNote])

  const saveNow = useCallback(async () => {
    const note = activeRef.current
    const currentDraft = draftRef.current
    if (!note || !currentDraft || savingRef.current || conflict) return false
    const unchanged = note.title === currentDraft.title && note.content === currentDraft.content && JSON.stringify(note.tags) === JSON.stringify(currentDraft.tags)
    if (unchanged) { setSaveState('Saved'); return true }
    savingRef.current = true; setSaveState('Saving'); setError('')
    try {
      const response = await axios.put<Note>(`/api/notes/${encodeURIComponent(note.id)}`, { ...currentDraft, expectedRevision: note.revision })
      const saved = response.data
      setCurrentNote(saved); updateSummary(saved)
      if (draftRef.current && draftRef.current.title === currentDraft.title && draftRef.current.content === currentDraft.content && JSON.stringify(draftRef.current.tags) === JSON.stringify(currentDraft.tags)) {
        setCurrentDraft({ title: saved.title, content: saved.content, tags: saved.tags })
        setSaveState('Saved')
      } else setSaveState('Unsaved changes')
      return true
    } catch (cause) {
      if (axios.isAxiosError(cause) && cause.response?.status === 409 && cause.response.data?.conflict && cause.response.data.current) {
        setConflict(cause.response.data.current as Conflict)
        setSaveState('Editing conflict')
      } else {
        setSaveState(axios.isAxiosError(cause) && cause.response?.status === 410 ? 'Storage unavailable' : 'Save failed')
        setError(errorText(cause, 'The note could not be saved. Your text remains in the editor.'))
      }
      return false
    } finally { savingRef.current = false }
  }, [conflict, setCurrentDraft, setCurrentNote, updateSummary])

  useEffect(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    if (!active || !draft || conflict) return
    const isDirty = active.title !== draft.title || active.content !== draft.content || JSON.stringify(active.tags) !== JSON.stringify(draft.tags)
    if (!isDirty) return
    setSaveState('Unsaved changes')
    saveTimer.current = window.setTimeout(() => { void saveNow() }, 700)
    return () => { if (saveTimer.current) window.clearTimeout(saveTimer.current) }
  }, [active, draft, conflict, saveNow])

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      const note = activeRef.current; const value = draftRef.current
      if (note && value && (note.title !== value.title || note.content !== value.content || JSON.stringify(note.tags) !== JSON.stringify(value.tags))) { event.preventDefault(); event.returnValue = '' }
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [])

  useEffect(() => router.on('before', (event) => {
    const note = activeRef.current; const value = draftRef.current
    if (!note || !value || (note.title === value.title && note.content === value.content && JSON.stringify(note.tags) === JSON.stringify(value.tags))) return
    event.preventDefault()
    void saveNow().then((saved) => { if (saved) window.location.assign(event.detail.visit.url.toString()) })
  }), [saveNow])

  useEffect(() => {
    if (!linkPicker) return
    const sequence = ++linkQuerySequence.current
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ search: linkSearch, sort: 'title', limit: '100' })
      void axios.get(`/api/notes?${params}`).then((response) => {
        if (sequence !== linkQuerySequence.current) return
        const available = response.data.items.filter((item: NoteSummary) => item.id !== activeRef.current?.id)
        setLinkItems(available)
        setLinkTarget((current) => available.some((item: NoteSummary) => item.id === current) ? current : available[0]?.id ?? '')
      }).catch(() => { if (sequence === linkQuerySequence.current) setLinkItems([]) })
    }, 160)
    return () => { window.clearTimeout(timer); linkQuerySequence.current++ }
  }, [linkPicker, linkSearch])

  async function createNote(event?: FormEvent) {
    event?.preventDefault()
    const location = storage.directories.find((item) => item.locationId === newLocation && item.state === 'available' && !item.readOnly)
    if (!location) { setError('Choose an available writable Notes storage location in Settings → Storage. No other location will be used.'); return }
    setError(''); setNotice('')
    try {
      const response = await axios.post<Note>('/api/notes', { title: 'Untitled', content: '', tags: [], locationId: location.locationId })
      setCurrentNote(response.data); setCurrentDraft({ title: response.data.title, content: response.data.content, tags: response.data.tags }); setSaveState('Saved'); setView('editor')
      setItems((current) => [response.data, ...current]); setTotal((current) => current + 1); setNotice('Note created.')
    } catch (cause) { setError(errorText(cause, 'The note could not be created. Check storage availability and permissions.')) }
  }

  async function deleteNote() {
    let note = activeRef.current
    if (!note || !window.confirm(`Delete “${note.title}”? This removes its Markdown file.`)) return
    const value = draftRef.current
    if (value && (note.title !== value.title || note.content !== value.content || JSON.stringify(note.tags) !== JSON.stringify(value.tags))) {
      if (!await saveNow()) return
      note = activeRef.current
      if (!note) return
    }
    try {
      await axios.delete(`/api/notes/${encodeURIComponent(note.id)}`, { data: { expectedRevision: note.revision } })
      setItems((current) => current.filter((item) => item.id !== note.id)); setTotal((current) => Math.max(0,current-1))
      setCurrentNote(null); setCurrentDraft(null); setView('list'); setConflict(null); setSaveState('Saved'); setNotice('Note deleted.')
    } catch (cause) { setError(errorText(cause, 'The note could not be deleted. Reload it and try again.')) }
  }

  async function selectNote(id: string) {
    const note = activeRef.current
    const value = draftRef.current
    if (note && value && (note.title !== value.title || note.content !== value.content || JSON.stringify(note.tags) !== JSON.stringify(value.tags))) {
      if (!await saveNow()) return
    }
    await openNote(id)
  }

  async function rescan(rebuild = false) {
    setScanning(true); setError(''); setNotice('')
    try {
      const scan = await axios.post<ScanState>(rebuild ? '/api/notes/reindex' : '/api/notes/rescan')
      setScanSummary(scan.data)
      await loadList(false)
      const status = await axios.get('/api/notes/status')
      setStorage(status.data)
      setNotice(`${rebuild ? 'Search index rebuilt' : 'Notes scan complete'}: ${scan.data.discovered} discovered, ${scan.data.added + scan.data.updated} indexed, ${scan.data.skipped} skipped${scan.data.inaccessible.length ? `, ${scan.data.inaccessible.length} unavailable storage locations` : ''}.`)
    } catch (cause) { setError(errorText(cause, 'Notes could not be rescanned. Check storage access and retry.')) }
    finally { setScanning(false) }
  }

  function insertInternalLink() {
    const target = linkItems.find((item) => item.id === linkTarget)
    if (!target) return
    const label = target.title.replace(/\\/g, '\\\\').replace(/\]/g, '\\]')
    // Lexical LinkNode deliberately renders unknown schemes as about:blank.
    // Use a reserved, syntactically valid HTTPS host so the link survives the
    // editor serializer; the click handler below routes this host internally.
    editorRef.current?.insertMarkdown(`[${label}](https://nomad-note.invalid/${target.id})`)
    setLinkPicker(false); setLinkTarget('')
  }

  async function handleEditorClick(event: React.MouseEvent<HTMLDivElement>) {
    const element = event.target as HTMLElement
    const anchor = element.closest('a')
    if (!anchor) return
    const href = anchor.getAttribute('href') ?? ''
    const internal = /^https:\/\/nomad-note\.invalid\/([\da-f-]{36})$/i.exec(href)
    if (internal) {
      event.preventDefault(); event.stopPropagation()
      const id = internal[1]
      if (!UUID.test(id)) { setError('That note link is malformed. Rescan Notes or check its storage volume.'); return }
      if (active && draft && (active.title !== draft.title || active.content !== draft.content || JSON.stringify(active.tags) !== JSON.stringify(draft.tags))) {
        const saved = await saveNow(); if (!saved) return
      }
      await openNote(id); return
    }
    if (!safeLink(href)) { event.preventDefault(); event.stopPropagation(); setError('This link uses a blocked address. Notes links must be internal or use HTTP, HTTPS or mailto.'); return }
    // Let MDXEditor place the caret in an existing link and show its edit
    // controls. The dialog's preview link remains the explicit open action.
    if (anchor.closest('.notes-editor-content')) {
      event.preventDefault()
      return
    }
    if (/^https?:/i.test(href)) { event.preventDefault(); event.stopPropagation(); window.open(href, '_blank', 'noopener,noreferrer') }
  }

  function validateLinkSubmission(event: React.FormEvent<HTMLDivElement>) {
    const form = event.target
    if (!(form instanceof HTMLFormElement)) return
    const input = form.querySelector<HTMLInputElement>('input[name="url"]')
    if (!input) return
    const value = input.value.trim()
    // An empty URL also removes an existing link in the editor.
    if (value && !safeLink(value)) {
      event.preventDefault()
      event.stopPropagation()
      input.setCustomValidity('Use an HTTP, HTTPS, mailto or internal note address.')
      input.reportValidity()
    }
  }

  const currentTags = useMemo(() => tagsText(draft?.tags ?? []), [draft?.tags])

  return <AppLayout>
    <Head title="Notes" />
    <main className="service-page mx-auto flex min-h-[70vh] w-full min-w-0 max-w-7xl flex-1 flex-col gap-4 p-3 text-text-primary sm:p-5">
      <ServicePageHeader title="Notes" eyebrow="Workspace" icon={<IconLink />} description="Stored locally as Markdown. Anyone who can access this Command Center can read and edit these notes." actions={<>
          <ServiceStatusBadge tone={storage.available ? storage.writable ? 'success' : 'warning' : 'error'}>
            {storage.available ? storage.writable ? 'Notes storage ready' : 'Read-only Notes storage' : 'Notes storage unavailable'}
          </ServiceStatusBadge>
          <button type="button" onClick={() => void rescan(false)} disabled={scanning} className="inline-flex items-center gap-1 rounded border border-border-primary px-3 py-2 text-sm hover:bg-surface-secondary disabled:opacity-50"><IconRefresh size={16}/>{scanning ? 'Scanning…' : 'Rescan'}</button>
          <button type="button" onClick={() => void rescan(true)} disabled={scanning} className="rounded border border-border-primary px-3 py-2 text-sm hover:bg-surface-secondary disabled:opacity-50">Rebuild search</button>
      </>} />
      {(error || storage.unavailable.length > 0) && <div role="alert" className="mb-3 space-y-1 rounded-card border border-state-warning bg-state-warning-light p-3 text-sm text-text-primary">
        {error && <p>{error}</p>}{storage.unavailable.map((item) => <p key={item.locationId}>{item.label}: {item.reason}</p>)}
      </div>}
      {notice && <p role="status" className="mb-3 text-sm text-text-muted">{notice}</p>}
      {scanSummary && <p className="mb-3 text-xs text-text-muted" role="status">Last scan: {scanSummary.discovered} discovered · {scanSummary.skipped} skipped{scanSummary.inaccessible.length ? ` · ${scanSummary.inaccessible.length} unavailable locations` : ''}</p>}
      <div className="grid min-h-[62vh] min-w-0 flex-1 grid-cols-1 gap-3 md:grid-cols-[minmax(220px,280px)_minmax(0,1fr)]">
        <aside className={`min-w-0 rounded-lg border border-border-primary bg-surface-primary p-3 ${view === 'editor' ? 'hidden md:block' : 'block'}`} aria-label="Notes list">
          <ServiceToolbar label="Search and create notes" className="mb-3 !grid-cols-[minmax(0,1fr)_auto] !gap-2 !p-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded border border-border-primary px-2"><IconSearch size={16}/><input aria-label="Search notes" value={search} onChange={(event) => { setSearch(event.target.value); setOffset(0) }} className="min-w-0 w-full bg-transparent py-2 text-sm outline-none" placeholder="Search notes" /></label>
            <StyledButton variant="primary" size="sm" icon="IconPlus" onClick={() => void createNote()} aria-label="New note">New</StyledButton>
          </ServiceToolbar>
          <label className="mb-3 flex items-center gap-2 text-sm">Create in
            <select aria-label="New note storage location" value={newLocation} onChange={(event) => setNewLocation(event.target.value)} className="min-w-0 flex-1 rounded border border-border-primary bg-surface-primary p-2">
              {storage.directories.map((directory) => <option key={directory.locationId} value={directory.locationId} disabled={directory.state !== 'available' || directory.readOnly}>{directory.label}{directory.readOnly ? ' · read-only' : directory.state !== 'available' ? ' · unavailable' : ''}</option>)}
            </select>
          </label>
          {tagOptions.length > 0 && <div className="mb-3 flex flex-wrap gap-1.5" aria-label="Filter by tag">
              <button type="button" onClick={() => setSelectedTag('')} aria-pressed={!selectedTag} className={`rounded-full border px-2 py-1 text-xs ${selectedTag ? 'border-border-primary' : 'border-brand-primary bg-interactive-selected text-text-primary'}`}>All tags</button>
            {tagOptions.map(({tag,count}) => <button type="button" key={tag} aria-pressed={selectedTag === tag} onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)} className={`rounded-full border px-2 py-1 text-xs ${selectedTag === tag ? 'border-brand-primary bg-interactive-selected text-text-primary' : 'border-border-primary'}`}>{tag} · {count}</button>)}
          </div>}
          <label className="mb-2 flex items-center justify-between gap-2 text-xs text-text-muted">Sort
            <select aria-label="Sort notes" value={sort} onChange={(event) => setSort(event.target.value as 'title'|'updated')} className="rounded border border-border-primary bg-surface-primary p-1.5 text-text-primary"><option value="updated">Last modified</option><option value="title">Title</option></select>
          </label>
          <div className="max-h-[58vh] min-w-0 space-y-1 overflow-y-auto">
            {loading && <p role="status" className="px-3 py-2 text-sm text-text-muted">Loading notes…</p>}
            {items.map((item) => <button type="button" key={item.id} onClick={() => void selectNote(item.id)} className={`block w-full min-w-0 rounded-md p-3 text-left hover:bg-surface-secondary ${active?.id === item.id ? 'border-l-2 border-desert-green bg-surface-secondary' : ''}`}>
              <span className="block truncate font-medium">{item.title}</span><span className="mt-1 block text-xs text-text-muted">{sortDate(item.updatedAt)} · {item.locationLabel}</span>
              {!item.available && <span className="text-xs text-state-warning">Storage unavailable</span>}
              <span className="mt-1 flex flex-wrap gap-1">{item.tags.map((tag) => <span key={tag} className="rounded bg-surface-secondary px-1.5 py-0.5 text-xs">{tag}</span>)}</span>
            </button>)}
            {!items.length && <div className="service-empty-state rounded-control border border-dashed border-border-default p-4 text-center text-sm text-text-secondary">{search || selectedTag ? 'No matching notes.' : 'No notes yet. Create your first note.'}</div>}
          </div>
          {items.length < total && <button type="button" disabled={loading} onClick={() => void loadList(true)} className="mt-2 w-full rounded border border-border-primary p-2 text-sm disabled:opacity-50">{loading ? 'Loading…' : `Load more (${items.length} of ${total})`}</button>}
        </aside>

        <section className={`min-w-0 rounded-lg border border-border-primary bg-surface-primary p-3 sm:p-5 ${view === 'list' ? 'hidden md:block' : 'block'}`} aria-label="Note editor">
          {!active || !draft ? <div className="flex min-h-[50vh] flex-col items-center justify-center text-center text-text-muted"><h2 className="text-xl font-semibold">Select a note</h2><p className="mt-2">Or create a new Markdown note to get started.</p></div> : <>
            <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <button type="button" className="rounded border border-border-primary p-2 md:hidden" onClick={() => { if (saveState !== 'Save failed' && saveState !== 'Editing conflict') setView('list') }} aria-label="Back to Notes"><IconArrowLeft size={18}/></button>
              <input aria-label="Note title" value={draft.title} onChange={(event) => setCurrentDraft({ ...draft, title: event.target.value })} maxLength={200} disabled={active.readOnly} className="min-w-0 flex-1 border-0 border-b border-border-primary bg-transparent px-1 py-2 text-xl font-semibold outline-none focus:border-desert-green disabled:opacity-70" />
              </div>
              <button type="button" onClick={() => void deleteNote()} className="inline-flex items-center gap-1 rounded-control border border-state-error px-3 py-2 text-sm text-state-error hover:bg-state-error-light" disabled={active.readOnly} aria-label="Delete note"><IconTrash size={16}/>Delete</button>
            </div>
            <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2">
              <label className="text-sm text-text-muted" htmlFor="note-tags">Tags</label><input id="note-tags" value={currentTags} onChange={(event) => setCurrentDraft({ ...draft, tags: parseTags(event.target.value) })} placeholder="personal, ideas" className="min-w-0 flex-1 rounded border border-border-primary bg-transparent px-2 py-1.5 text-sm" disabled={active.readOnly}/>
              <span className="text-xs text-text-muted">{active.locationLabel}{active.readOnly ? ' · read-only' : ''}</span>
            </div>
            {active.readOnly ? <p className="mb-3 rounded-control border border-state-warning bg-state-warning-light p-2 text-sm">This note is on a read-only volume. You can read it, but changes cannot be saved there.</p> : null}
            <div className="notes-editor min-w-0 rounded-lg border border-border-primary" onClick={(event) => void handleEditorClick(event)}
              onSubmitCapture={validateLinkSubmission} onInputCapture={(event) => {
                if (event.target instanceof HTMLInputElement && event.target.name === 'url') event.target.setCustomValidity('')
              }}>
              <MDXEditor key={active.id} ref={editorRef} markdown={draft.content ?? ''} onChange={(content, initial) => { if (!initial) setCurrentDraft((current) => current ? { ...current, content: typeof content === 'string' ? content : '' } : current) }} suppressHtmlProcessing spellCheck contentEditableClassName="notes-editor-content" className={theme === 'dark' ? 'dark-theme' : 'light-theme'} readOnly={active.readOnly} plugins={editorPlugins}/>
            </div>
            <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
              <span role="status" aria-live="polite" className={saveState === 'Save failed' || saveState === 'Editing conflict' || saveState === 'Storage unavailable' ? 'text-state-error' : 'text-text-muted'}>{saveState}</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={active.readOnly || total < 2} onClick={() => { setLinkSearch(''); setLinkTarget(items.find((item) => item.id !== active.id)?.id ?? ''); setLinkPicker(true) }} className="inline-flex items-center gap-1 rounded border border-border-primary px-2 py-1 text-xs disabled:opacity-40"><IconLink size={15}/>Link note</button>
                {saveState === 'Save failed' && <button type="button" onClick={() => void saveNow()} className="rounded border border-border-primary px-2 py-1 text-xs">Retry save</button>}
              </div>
            </div>
            {conflict && <div role="alert" className="mt-3 space-y-2 rounded-card border border-state-warning bg-state-warning-light p-3 text-sm">
              <p>This note changed in another browser or in its Markdown file. Your unsaved text is preserved.</p>
              <div className="flex flex-wrap gap-2"><button type="button" className="rounded border border-border-primary px-2 py-1" onClick={() => { const latest: Note = { ...active, ...conflict }; setCurrentNote(latest); setCurrentDraft({ title: conflict.title, content: conflict.content, tags: conflict.tags }); setConflict(null); setSaveState('Saved') }}>Load latest</button><button type="button" className="rounded border border-border-primary px-2 py-1" onClick={async () => {
                try { const response = await axios.post<Note>('/api/notes', { title: `${draft.title} (conflict copy)`, content: draft.content, tags: draft.tags, locationId: active.locationId }); setCurrentNote(response.data); setCurrentDraft({ title: response.data.title, content: response.data.content, tags: response.data.tags }); setConflict(null); setSaveState('Saved'); setItems((current) => [response.data, ...current]); setTotal((current) => current + 1); setError('') }
                catch (cause) { setError(errorText(cause, 'A conflict copy could not be created. Your current text is still preserved.')) }
              }}>Save my text as a new note</button></div>
            </div>}
            {linkPicker && <div role="dialog" aria-modal="true" aria-labelledby="link-note-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-md space-y-3 rounded-lg bg-surface-primary p-4 shadow-xl"><h2 id="link-note-title" className="text-lg font-semibold">Link to a note</h2><input aria-label="Search link targets" value={linkSearch} onChange={(event) => setLinkSearch(event.target.value)} placeholder="Find a note" className="w-full rounded border border-border-primary bg-transparent p-2"/><select aria-label="Target note" value={linkTarget} onChange={(event) => setLinkTarget(event.target.value)} className="w-full rounded border border-border-primary bg-surface-primary p-2">{linkItems.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>{!linkItems.length && <p className="text-sm text-text-muted">No matching notes.</p>}<p className="text-xs text-text-muted">The link uses a stable note ID and remains valid if the title changes.</p><div className="flex justify-end gap-2"><button type="button" onClick={() => setLinkPicker(false)} className="rounded border border-border-primary px-3 py-2">Cancel</button><StyledButton variant="primary" size="sm" onClick={insertInternalLink} disabled={!linkTarget}>Insert link</StyledButton></div></div>
            </div>}
          </>}
        </section>
      </div>
    </main>
  </AppLayout>
}
