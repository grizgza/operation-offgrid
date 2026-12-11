import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppLayout from '~/layouts/AppLayout'
import StyledButton from '~/components/StyledButton'

type DocumentItem = {
  id: string; category: 'books' | 'documents'; locationId: string; locationLabel: string; relativePath: string
  filename: string; format: 'pdf' | 'epub'; sizeBytes: number; modifiedAt: number; title: string; author: string | null
  pageCount: number | null; hasCover: boolean; available: boolean; unavailableReason: string | null
}
type TocItem = { label: string; href: string; subitems?: TocItem[] }
type PageProps = { items: DocumentItem[]; total: number; offset: number; limit: number; lastScan: ScanResult | null; inaccessible: Array<{ category: string; label: string; state: string }>; versions: { pdf: string; epub: string } }
type ScanResult = { discovered: number; added: number; updated: number; unchanged: number; skipped: number; inaccessibleCount: number; inaccessible: Array<{ path: string; reason: string }> }

const formatSize = (bytes: number) => bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(0)} KiB` : `${(bytes / 1024 ** 2).toFixed(1)} MiB`
function flattenToc(items: TocItem[], depth = 0): Array<TocItem & { depth: number }> {
  return items.flatMap((item) => [{ ...item, depth }, ...flattenToc(item.subitems ?? [], depth + 1)])
}

export default function DocumentsPage(props: PageProps) {
  const [items, setItems] = useState(props.items)
  const [total, setTotal] = useState(props.total)
  const [offset, setOffset] = useState(props.offset)
  const [search, setSearch] = useState('')
  const [format, setFormat] = useState('')
  const [category, setCategory] = useState('')
  const [scanResult, setScanResult] = useState<ScanResult | null>(props.lastScan)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState('')
  const [reading, setReading] = useState<DocumentItem | null>(null)
  const [toc, setToc] = useState<Array<TocItem & { depth: number }>>([])
  const [readerReady, setReaderReady] = useState(false)
  const readerContainerRef = useRef<HTMLDivElement | null>(null)
  const readerViewRef = useRef<(HTMLElement & { next?: () => Promise<void>; prev?: () => Promise<void>; goTo?: (href: string) => Promise<void> }) | null>(null)
  const epubPath = reading?.format === 'epub' ? `/api/documents/${reading.id}/file` : null
  const hasFilters = Boolean(search || format || category)

  const loadLibrary = useCallback(async (nextOffset = 0, append = false) => {
    const params = new URLSearchParams({ offset: String(nextOffset), limit: '100' })
    if (search.trim()) params.set('search', search.trim())
    if (format) params.set('format', format)
    if (category) params.set('category', category)
    const result = await axios.get<PageProps>(`/api/documents?${params}`)
    setItems((current) => append ? [...current, ...result.data.items] : result.data.items)
    setTotal(result.data.total)
    setOffset(nextOffset)
  }, [search, format, category])

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadLibrary(0).catch(() => setError('The library could not be loaded. Check the configured Books and Documents locations, then retry.')) }, 180)
    return () => window.clearTimeout(timer)
  }, [loadLibrary])

  const directories = props.inaccessible
  const visibleUnavailable = useMemo(() => items.filter((item) => !item.available), [items])

  async function rescan() {
    setScanning(true); setError(''); setScanResult(null)
    try {
      const response = await axios.post<ScanResult>('/api/documents/rescan')
      setScanResult(response.data)
      await loadLibrary(0)
    } catch (cause) {
      setError(axios.isAxiosError(cause) ? cause.response?.data?.error ?? 'The library scan failed. Review the configured storage locations and try again.' : 'The library scan failed.')
    } finally { setScanning(false) }
  }

  async function openEpub(item: DocumentItem) {
    setError(''); setReading(item); setToc([]); setReaderReady(false)
  }

  useEffect(() => {
    if (!reading || reading.format !== 'epub' || !epubPath) return
    let active = true
    const open = async () => {
      try {
        await import(/* @vite-ignore */ new URL('/documents/foliate/view.js', window.location.href).href)
        await customElements.whenDefined('foliate-view')
        const element = document.createElement('foliate-view') as HTMLElement & { open: (url: string) => Promise<void>; init: (options: { showTextStart: boolean }) => Promise<void>; next: () => Promise<void>; prev: () => Promise<void>; goTo: (href: string) => Promise<void>; book?: { toc?: TocItem[] } }
        element.addEventListener('external-link', (event) => event.preventDefault())
        readerContainerRef.current?.replaceChildren(element)
        readerViewRef.current = element
        await element.open(epubPath)
        // Foliate separates archive parsing from the first section render.
        await element.init({ showTextStart: true })
        if (!active) return
        setToc(flattenToc(element.book?.toc ?? []))
        setReaderReady(true)
      } catch (cause) {
        if (!active) return
        setError(cause instanceof Error ? `This EPUB could not be opened safely: ${cause.message}` : 'This EPUB could not be opened safely.')
        setReading(null)
      }
    }
    void open()
    return () => { active = false; readerContainerRef.current?.replaceChildren(); readerViewRef.current = null }
  }, [reading?.id, epubPath])

  function openPdf(item: DocumentItem) {
    const target = `/documents/pdfjs/web/viewer.html?file=${encodeURIComponent(`/api/documents/${item.id}/file`)}`
    window.open(target, '_blank', 'noopener,noreferrer')
  }

  function renderReader() {
    if (!reading) return null
    const view = readerViewRef.current
    return (
      <section className="space-y-4 rounded-xl border border-border-primary bg-surface-primary p-4" aria-label={`Reader: ${reading.title}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-semibold">{reading.title}</h2><p className="text-sm text-text-muted">{reading.author || reading.filename} · {reading.locationLabel}</p></div>
          <div className="flex flex-wrap gap-2">
            <StyledButton onClick={() => void view?.prev?.()} disabled={!readerReady}>Previous</StyledButton>
            <StyledButton onClick={() => void view?.next?.()} disabled={!readerReady}>Next</StyledButton>
            <StyledButton onClick={() => setReading(null)}>Close reader</StyledButton>
          </div>
        </div>
        {!readerReady && <p role="status">Opening EPUB and preparing its local archive resources…</p>}
        {toc.length > 0 && <label className="flex flex-wrap items-center gap-2 text-sm">Contents
          <select aria-label="EPUB table of contents" className="max-w-full rounded border border-border-primary bg-surface-primary p-2" defaultValue="" onChange={(event) => { if (event.target.value) void view?.goTo?.(event.target.value) }}>
            <option value="">Choose a chapter</option>{toc.map((item, index) => <option key={`${item.href}-${index}`} value={item.href}>{'　'.repeat(Math.min(item.depth, 6))}{item.label}</option>)}
          </select>
        </label>}
        <div ref={readerContainerRef} className="document-epub-reader min-w-0 overflow-hidden rounded-lg border border-border-primary" />
      </section>
    )
  }

  return (
    <AppLayout>
      <Head title="Books & Documents" />
      <main className="mx-auto w-full max-w-screen-2xl space-y-6 p-4 text-text-primary sm:p-6 lg:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div><Link href="/home" className="text-sm text-desert-green hover:underline">← Command Center</Link><h1 className="mt-2 text-3xl font-bold">Books &amp; Documents</h1><p className="mt-1 text-text-muted">Read local PDFs and EPUBs directly from configured storage. Original files are never moved or copied.</p></div>
          <StyledButton onClick={() => void rescan()} disabled={scanning} loading={scanning}>{scanning ? 'Scanning…' : 'Refresh library'}</StyledButton>
        </header>
        <div className="rounded-lg border border-border-primary bg-surface-primary p-4 text-sm text-text-muted">
          <p>Local readers: PDF.js {props.versions.pdf} and Foliate-js snapshot. Reader assets remain on this device. Configure multiple Books and Documents locations in <Link href="/settings/storage" className="text-desert-green underline">Settings → Storage</Link>.</p>
          {directories.length > 0 && <ul className="mt-2 list-inside list-disc text-amber-700">{directories.map((item) => <li key={`${item.category}:${item.label}`}>{item.label} ({item.category}) is {item.state}. Reconnect or grant access in Settings → Storage; no alternate location will be used.</li>)}</ul>}
        </div>
        {error && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">{error}</p>}
        {scanResult && <p role="status" className="text-sm text-text-muted">Last scan: {scanResult.discovered} found · {scanResult.added} added · {scanResult.updated} updated · {scanResult.skipped} skipped · {scanResult.inaccessibleCount} inaccessible.</p>}
        {visibleUnavailable.length > 0 && <p role="status" className="text-sm text-amber-700">{visibleUnavailable.length} listed document(s) are currently unavailable. Their records are retained while storage is disconnected.</p>}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
          <label className="sr-only" htmlFor="document-search">Search documents</label><input id="document-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, author or filename" className="min-w-0 rounded-lg border border-border-primary bg-surface-primary px-3 py-2" />
          <label className="sr-only" htmlFor="document-format">Format</label><select id="document-format" value={format} onChange={(event) => setFormat(event.target.value)} className="min-w-0 rounded-lg border border-border-primary bg-surface-primary px-3 py-2"><option value="">All formats</option><option value="pdf">PDF</option><option value="epub">EPUB</option></select>
          <label className="sr-only" htmlFor="document-category">Storage category</label><select id="document-category" value={category} onChange={(event) => setCategory(event.target.value)} className="min-w-0 rounded-lg border border-border-primary bg-surface-primary px-3 py-2"><option value="">Books and Documents</option><option value="books">Books</option><option value="documents">Documents</option></select>
        </section>
        {items.length === 0 ? <section className="rounded-xl border border-border-primary bg-surface-primary p-8 text-center"><h2 className="text-lg font-semibold">{hasFilters ? 'No documents match these filters' : 'Your library has not been scanned yet'}</h2><p className="mt-2 text-sm text-text-muted">A scan reads metadata and EPUB covers from your configured storage. It does not modify your files.</p>{!hasFilters && <div className="mt-4"><StyledButton onClick={() => void rescan()} disabled={scanning}>{scanning ? 'Scanning…' : 'Scan Books and Documents'}</StyledButton></div>}</section> : <>
          <p className="text-sm text-text-muted">Showing {items.length} of {total} documents</p>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" aria-label="Document library">
            {items.map((item) => <article key={item.id} className="flex min-w-0 gap-4 rounded-xl border border-border-primary bg-surface-primary p-4">
              {item.hasCover ? <img loading="lazy" src={`/api/documents/${item.id}/cover`} alt="" className="h-32 w-24 shrink-0 rounded bg-surface-secondary object-contain" /> : <div aria-hidden="true" className="flex h-32 w-24 shrink-0 items-center justify-center rounded bg-surface-secondary text-2xl font-bold text-desert-green">{item.format.toUpperCase()}</div>}
              <div className="flex min-w-0 flex-1 flex-col">
                <h2 className="break-words font-semibold">{item.title}</h2><p className="mt-1 truncate text-sm text-text-muted">{item.author || item.filename}</p>
                <p className="mt-2 break-all text-xs text-text-muted">{item.locationLabel} · {item.relativePath}</p><p className="mt-1 text-xs text-text-muted">{item.format.toUpperCase()} · {formatSize(item.sizeBytes)}</p>
                {!item.available && <p className="mt-2 text-sm text-amber-700">{item.unavailableReason}</p>}
                <div className="mt-auto pt-3">{item.available ? <StyledButton onClick={() => item.format === 'pdf' ? openPdf(item) : void openEpub(item)}>Open {item.format.toUpperCase()}</StyledButton> : <StyledButton disabled>Unavailable</StyledButton>}</div>
              </div>
            </article>)}
          </section>
          {items.length < total && <div className="text-center"><StyledButton onClick={() => void loadLibrary(offset + items.length, true)}>Load more</StyledButton></div>}
        </>}
        {reading && renderReader()}
        {scanResult?.inaccessible?.length ? <details><summary className="cursor-pointer text-sm text-text-muted">Scan diagnostics ({scanResult.inaccessible.length})</summary><ul className="mt-2 space-y-1 text-sm text-amber-700">{scanResult.inaccessible.map((item, index) => <li key={`${item.path}:${index}`} className="break-all">{item.path}: {item.reason}</li>)}</ul></details> : null}
      </main>
      <style>{`.document-epub-reader { height: min(72vh, 960px); min-height: 24rem; } .document-epub-reader foliate-view { display:block; width:100%; height:100%; }`}</style>
    </AppLayout>
  )
}
