import { Head, Link } from '@inertiajs/react'
import axios from 'axios'
import { IconBook2, IconFileTypePdf, IconList, IconMaximize, IconMinimize, IconSearch, IconTable } from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppLayout from '~/layouts/AppLayout'
import StyledButton from '~/components/StyledButton'
import ServicePageHeader from '~/components/ServicePageHeader'
import ServiceToolbar from '~/components/ServiceToolbar'
import ServiceEmptyState from '~/components/ServiceEmptyState'
import { useThemeContext } from '~/providers/ThemeProvider'

type ReaderState = { pdfPage: number | null; pdfPageCount: number | null; epubLocator: string | null; progress: number; lastOpened: number }
type DocumentItem = {
  id: string; category: 'books' | 'documents'; locationId: string; locationLabel: string; relativePath: string
  filename: string; format: 'pdf' | 'epub'; sizeBytes: number; modifiedAt: number; title: string; author: string | null
  pageCount: number | null; hasCover: boolean; hasPdfThumbnail: boolean; available: boolean; unavailableReason: string | null; readingState: ReaderState
}
type TocItem = { label: string; href: string; subitems?: TocItem[] }
type LocationItem = { category: string; locationId: string; label: string; state: string; readOnly: boolean }
type ReaderPosition = { pdfPage?: number | null; pdfPageCount?: number | null; epubLocator?: string | null; progress: number; lastOpened?: number }
type PageProps = {
  items: DocumentItem[]; total: number; offset: number; limit: number; lastScan: ScanResult | null
  inaccessible: Array<{ category: string; label: string; state: string }>; locations: LocationItem[]
  recent: DocumentItem[]; versions: { pdf: string; epub: string }
}
type ScanResult = { discovered: number; added: number; updated: number; unchanged: number; skipped: number; inaccessibleCount: number; inaccessible: Array<{ path: string; reason: string }> }
type PdfApplication = { initializedPromise?: Promise<void>; pdfViewer: any; eventBus: any; findController: any }
type FoliateElement = HTMLElement & {
  open: (url: string) => Promise<void>; init: (options: { showTextStart: boolean; lastLocation?: string }) => Promise<void>
  next: () => Promise<void>; prev: () => Promise<void>; goTo: (href: string) => Promise<void>; close: () => void
  setStyles?: (styles: string) => void; renderer?: HTMLElement & { setStyles?: (styles: string) => void }
  book?: { toc?: TocItem[] }; lastLocation?: { cfi?: string; fraction?: number; tocItem?: { label?: string }; section?: { current: number; total: number } }
}

const PDF_THUMB_MAX_WIDTH = 176
const PDF_THUMB_MAX_HEIGHT = 224
let thumbnailJobs = 0
const thumbnailWaiters: Array<() => void> = []
function acquireThumbnailSlot() {
  if (thumbnailJobs < 2) { thumbnailJobs++; return Promise.resolve(() => releaseThumbnailSlot()) }
  return new Promise<() => void>((resolve) => thumbnailWaiters.push(() => { thumbnailJobs++; resolve(() => releaseThumbnailSlot()) }))
}
function releaseThumbnailSlot() {
  thumbnailJobs = Math.max(0, thumbnailJobs - 1)
  if (thumbnailWaiters.length) thumbnailWaiters.shift()?.()
}

const formatSize = (bytes: number) => bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(0)} KiB` : `${(bytes / 1024 ** 2).toFixed(1)} MiB`
const formatDate = (date: number) => date ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date) : ''
function flattenToc(items: TocItem[], depth = 0): Array<TocItem & { depth: number }> {
  return items.flatMap((item) => [{ ...item, depth }, ...flattenToc(item.subitems ?? [], depth + 1)])
}
function errorMessage(cause: unknown, fallback: string) {
  return axios.isAxiosError(cause) && typeof cause.response?.data?.error === 'string' ? cause.response.data.error : fallback
}
function toBase64(bytes: Uint8Array) {
  let value = ''
  for (let offset = 0; offset < bytes.length; offset += 0x8000) value += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)))
  return btoa(value)
}

function DocumentCover({ item, compact = false }: { item: DocumentItem; compact?: boolean }) {
  const host = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)
  const [thumbnailReady, setThumbnailReady] = useState(item.hasPdfThumbnail)
  const [thumbnailFailed, setThumbnailFailed] = useState(false)
  useEffect(() => {
    const element = host.current
    if (!element || !('IntersectionObserver' in window)) { setVisible(true); return }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setVisible(true); observer.disconnect() }
    }, { rootMargin: '240px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => { setThumbnailReady(item.hasPdfThumbnail); setThumbnailFailed(false) }, [item.id, item.hasPdfThumbnail, item.modifiedAt])
  useEffect(() => {
    if (!visible || item.format !== 'pdf' || thumbnailReady || thumbnailFailed || !item.available) return
    let active = true
    let task: any
    let page: any
    let canvas: HTMLCanvasElement | null = null
    let release: (() => void) | undefined
    const generate = async () => {
      try {
        release = await acquireThumbnailSlot()
        const pdfjs = await import(/* @vite-ignore */ new URL('/documents/pdfjs/build/pdf.mjs', window.location.href).href) as any
        pdfjs.GlobalWorkerOptions.workerSrc = '/documents/pdfjs/build/pdf.worker.mjs'
        task = pdfjs.getDocument({
          url: `/api/documents/${item.id}/file`, withCredentials: true, disableAutoFetch: true, disableStream: true, rangeChunkSize: 65_536,
          cMapUrl: '/documents/pdfjs/web/cmaps/', cMapPacked: true,
          standardFontDataUrl: '/documents/pdfjs/web/standard_fonts/', wasmUrl: '/documents/pdfjs/web/wasm/',
        })
        const document = await task.promise
        page = await document.getPage(1)
        const original = page.getViewport({ scale: 1 })
        const scale = Math.min(PDF_THUMB_MAX_WIDTH / original.width, PDF_THUMB_MAX_HEIGHT / original.height)
        const viewport = page.getViewport({ scale })
        canvas = window.document.createElement('canvas')
        canvas.width = Math.max(1, Math.ceil(viewport.width))
        canvas.height = Math.max(1, Math.ceil(viewport.height))
        const context = canvas.getContext('2d', { alpha: false })
        if (!context) throw new Error('Canvas rendering is unavailable')
        await page.render({ canvasContext: context, viewport, background: '#ffffff' }).promise
        const blob = await new Promise<Blob>((resolve, reject) => canvas!.toBlob((value) => value ? resolve(value) : reject(new Error('Thumbnail encoding failed')), 'image/webp', 0.78))
        if (blob.size > 256 * 1024) throw new Error('The generated thumbnail exceeded its cache limit')
        const bytes = new Uint8Array(await blob.arrayBuffer())
        await axios.post(`/api/documents/${item.id}/thumbnail`, { type: blob.type, data: toBase64(bytes) })
        if (active) setThumbnailReady(true)
      } catch {
        if (active) setThumbnailFailed(true)
      } finally {
        canvas?.remove()
        try { page?.cleanup?.(); await task?.destroy?.() } catch { /* the page may already be closed */ }
        release?.()
      }
    }
    void generate()
    return () => { active = false; try { void task?.destroy?.() } catch { /* ignore reader teardown races */ } }
  }, [visible, item.id, item.format, item.available, thumbnailReady, thumbnailFailed])

  const src = item.format === 'epub' && item.hasCover
    ? `/api/documents/${item.id}/cover`
    : item.format === 'pdf' && thumbnailReady
      ? `/api/documents/${item.id}/thumbnail?v=${item.modifiedAt}` : null
  return <div ref={host} className={`${compact ? 'h-16 w-12' : 'aspect-[3/4] w-full'} flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br ${item.format === 'pdf' ? 'from-slate-200 to-slate-400' : 'from-amber-100 to-amber-300'} text-desert-green`}>
    {src && visible ? <img loading="lazy" src={src} alt={`${item.title} cover`} className="h-full w-full object-contain" onError={() => item.format === 'pdf' ? setThumbnailFailed(true) : undefined} /> : item.format === 'pdf' ? <IconFileTypePdf size={compact ? 26 : 44} stroke={1.5} /> : <IconBook2 size={compact ? 26 : 44} stroke={1.5} />}
  </div>
}

function ReadingProgress({ progress }: { progress: number }) {
  return <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-secondary" aria-label={`${Math.round(progress * 100)} percent read`}><div className="h-full rounded-full bg-desert-green transition-[width]" style={{ width: `${Math.max(0, Math.min(100, Math.round(progress * 100)))}%` }} /></div>
}

export default function DocumentsPage(props: PageProps) {
  const { theme } = useThemeContext()
  const savedLibrary = useRef<{
    items: DocumentItem[]; recent: DocumentItem[]; total: number; offset: number
    search: string; format: string; category: string; locationKey: string; sort: string; viewMode: 'grid' | 'list'; scroll: number
  } | null>(null)
  const restored = useRef(false)
  if (!restored.current) {
    restored.current = true
    try {
      const key = window.history.state?.offgridLibraryKey
      if (key) savedLibrary.current = JSON.parse(sessionStorage.getItem(key) || 'null')
    } catch { /* the library remains available without session storage */ }
  }
  const saved = savedLibrary.current
  const [items, setItems] = useState(saved?.items ?? props.items)
  const [recent, setRecent] = useState(saved?.recent ?? props.recent)
  const [total, setTotal] = useState(saved?.total ?? props.total)
  const [offset, setOffset] = useState(saved?.offset ?? props.offset)
  const [search, setSearch] = useState(saved?.search ?? '')
  const [format, setFormat] = useState(saved?.format ?? '')
  const [category, setCategory] = useState(saved?.category ?? '')
  const [locationKey, setLocationKey] = useState(saved?.locationKey ?? '')
  const [sort, setSort] = useState(saved?.sort ?? 'title')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(saved?.viewMode ?? 'grid')
  const [loading, setLoading] = useState(false)
  const [scanResult, setScanResult] = useState<ScanResult | null>(props.lastScan)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState('')
  const [reading, setReading] = useState<DocumentItem | null>(null)
  const [beginning, setBeginning] = useState(false)
  const [toc, setToc] = useState<Array<TocItem & { depth: number }>>([])
  const [readerReady, setReaderReady] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageCount, setPageCount] = useState(0)
  const [pdfZoom, setPdfZoom] = useState('page-width')
  const [pdfSearch, setPdfSearch] = useState('')
  const [epubTheme, setEpubTheme] = useState<'light' | 'dark' | 'sepia'>('light')
  const [epubFontScale, setEpubFontScale] = useState(1)
  const [epubFlow, setEpubFlow] = useState<'paginated' | 'scrolled'>('paginated')
  const [chapter, setChapter] = useState('')
  const [opening, setOpening] = useState(false)
  const readingRef = useRef<DocumentItem | null>(null)
  const openSequence = useRef(0)
  const libraryScroll = useRef(saved?.scroll ?? 0)
  const initialLinkHandled = useRef(false)
  const skipRestoredLoad = useRef(Boolean(saved))
  const flowRef = useRef(epubFlow)
  flowRef.current = epubFlow
  readingRef.current = reading
  const [readerProgress, setReaderProgress] = useState(0)
  const readerContainerRef = useRef<HTMLDivElement | null>(null)
  const readerFrameRef = useRef<HTMLIFrameElement | null>(null)
  const readerViewRef = useRef<FoliateElement | null>(null)
  const pdfAppRef = useRef<PdfApplication | null>(null)
  const persistTimer = useRef<number | null>(null)
  const latestPosition = useRef<ReaderPosition | null>(null)
  const epubPath = reading?.format === 'epub' ? `/api/documents/${reading.id}/file` : null
  const hasFilters = Boolean(search || format || category || locationKey)

  useEffect(() => {
    try {
      const saved = localStorage.getItem('nomad-document-library-view'); if (saved === 'grid' || saved === 'list') setViewMode(saved)
      const prefs = JSON.parse(localStorage.getItem('offgrid-epub-preferences') || '{}')
      if (prefs.flow === 'scrolled' || prefs.flow === 'paginated') setEpubFlow(prefs.flow)
      if (['light', 'dark', 'sepia'].includes(prefs.theme)) setEpubTheme(prefs.theme)
      if (typeof prefs.font === 'number' && prefs.font >= 0.8 && prefs.font <= 1.6) setEpubFontScale(prefs.font)
    } catch { /* storage may be disabled */ }
  }, [])
  useEffect(() => {
    if (saved && !new URL(window.location.href).searchParams.has('read')) {
      window.requestAnimationFrame(() => window.scrollTo(0, saved.scroll))
    }
  }, [])
  useEffect(() => {
    try { localStorage.setItem('offgrid-epub-preferences', JSON.stringify({ flow: epubFlow, theme: epubTheme, font: epubFontScale })) } catch { /* optional preferences */ }
  }, [epubFlow, epubTheme, epubFontScale])
  useEffect(() => { try { localStorage.setItem('nomad-document-library-view', viewMode) } catch { /* the library remains usable without preferences */ } }, [viewMode])
  useEffect(() => {
    const listener = () => setFullscreen(Boolean(window.document.fullscreenElement))
    window.document.addEventListener('fullscreenchange', listener)
    return () => window.document.removeEventListener('fullscreenchange', listener)
  }, [])

  const reloadRecent = useCallback(async () => {
    const result = await axios.get<{ items: DocumentItem[] }>('/api/documents/recent')
    setRecent(result.data.items)
  }, [])
  const loadLibrary = useCallback(async (nextOffset = 0, append = false) => {
    setLoading(true)
    const params = new URLSearchParams({ offset: String(nextOffset), limit: '100', sort })
    if (search.trim()) params.set('search', search.trim())
    if (format) params.set('format', format)
    if (category) params.set('category', category)
    if (locationKey) params.set('locationKey', locationKey)
    try {
      const result = await axios.get<Omit<PageProps, 'recent'>>(`/api/documents?${params}`)
      setItems((current) => append ? [...current, ...result.data.items] : result.data.items)
      setTotal(result.data.total)
      setOffset(nextOffset)
    } finally { setLoading(false) }
  }, [search, format, category, locationKey, sort])

  useEffect(() => {
    if (skipRestoredLoad.current) { skipRestoredLoad.current = false; return }
    const timer = window.setTimeout(() => { void loadLibrary(0).catch(() => setError('The library could not be loaded. Check the configured Books and Documents locations, then retry.')) }, 180)
    return () => window.clearTimeout(timer)
  }, [loadLibrary])

  const visibleUnavailable = useMemo(() => items.filter((item) => !item.available), [items])

  async function refresh() {
    setScanning(true); setError(''); setScanResult(null)
    try {
      const response = await axios.post<ScanResult>('/api/documents/rescan')
      setScanResult(response.data)
      await Promise.all([loadLibrary(0), reloadRecent()])
    } catch (cause) {
      setError(errorMessage(cause, 'The library scan failed. Review configured storage locations and try again.'))
    } finally { setScanning(false) }
  }

  function updateItemState(id: string, state: ReaderPosition) {
    const update = (items: DocumentItem[]) => items.map((item) => item.id === id ? { ...item, readingState: { ...item.readingState, ...state, lastOpened: state.lastOpened ?? Date.now() } } : item)
    setItems(update)
    setRecent(update)
  }

  async function openDocument(item: DocumentItem, startAtBeginning = false, navigate = true) {
    if (!item.available) return
    const sequence = ++openSequence.current
    if (!readingRef.current) libraryScroll.current = window.scrollY
    if (navigate) {
      const url = new URL(window.location.href)
      const key = 'offgrid-document-library-' + Date.now()
      try {
        sessionStorage.setItem(key, JSON.stringify({ items, recent, total, offset, search, format, category, locationKey, sort, viewMode, scroll: libraryScroll.current }))
        window.history.replaceState({ ...window.history.state, offgridLibraryKey: key }, '', url)
      } catch { /* navigation still works if session storage is unavailable */ }
      url.searchParams.set('read', item.id)
      window.history.pushState({ ...window.history.state, offgridReader: true }, '', url)
    }
    setOpening(true)
    window.scrollTo(0, 0)
    setError('')
    setReaderReady(false)
    setBeginning(startAtBeginning)
    setToc([])
    setCurrentPage(1)
    setPageCount(0)
    setReaderProgress(startAtBeginning ? 0 : item.readingState.progress)
    setPdfSearch('')
    try {
      if (startAtBeginning && item.readingState.lastOpened) await axios.delete(`/api/documents/${item.id}/reading-state`)
      const { data: state } = await axios.post<ReaderPosition>(`/api/documents/${item.id}/open`)
      if (sequence !== openSequence.current) return
      const updated = { ...item, readingState: { ...item.readingState, ...state } }
      updateItemState(item.id, { ...state, progress: startAtBeginning ? 0 : state.progress })
      setReading(updated)
      if (item.format === 'pdf') {
        setCurrentPage(startAtBeginning ? 1 : state.pdfPage ?? 1)
        setPageCount(state.pdfPageCount ?? item.pageCount ?? 0)
      }
    } catch (cause) {
      if (sequence === openSequence.current) {
        setError(errorMessage(cause, 'This document could not be opened. Check its configured storage.'))
        const url = new URL(window.location.href); url.searchParams.delete('read')
        window.history.replaceState({ ...window.history.state, offgridReader: false }, '', url)
      }
    } finally { if (sequence === openSequence.current) setOpening(false) }
  }

  function flushPosition() {
    if (persistTimer.current) { window.clearTimeout(persistTimer.current); persistTimer.current = null }
    const item = readingRef.current
    const position = latestPosition.current
    if (item && position) {
      latestPosition.current = null
      void axios.put(`/api/documents/${item.id}/reading-state`, position).catch(() => setError('Reading progress could not be saved.'))
    }
  }

  function returnToLibrary() {
    ++openSequence.current
    flushPosition()
    setOpening(false); setReading(null); setReaderReady(false)
    void reloadRecent().catch(() => {})
    window.requestAnimationFrame(() => window.scrollTo(0, libraryScroll.current))
  }

  useEffect(() => {
    const fromUrl = async () => {
      const id = new URL(window.location.href).searchParams.get('read')
      if (!id) { if (readingRef.current) returnToLibrary(); return }
      if (!/^[a-f0-9]{40}$/.test(id)) { setError('This document link is invalid.'); return }
      if (readingRef.current?.id === id) return
      setOpening(true)
      const sequence = openSequence.current
      try {
        const { data } = await axios.get<{ items: DocumentItem[] }>('/api/documents', { params: { id, limit: 1 } })
        if (sequence !== openSequence.current) return
        if (!data.items[0]?.available) throw new Error('Unavailable')
        await openDocument(data.items[0], false, false)
      } catch {
        setOpening(false); setError('This document is unavailable. Check its storage location in Settings.')
      }
    }
    const onPop = (event: PopStateEvent) => {
      if (window.location.pathname !== '/documents') return
      if (readingRef.current || new URL(window.location.href).searchParams.has('read')) event.stopImmediatePropagation()
      void fromUrl()
    }
    if (!initialLinkHandled.current) { initialLinkHandled.current = true; void fromUrl() }
    window.addEventListener('popstate', onPop, true)
    return () => window.removeEventListener('popstate', onPop, true)
  }, [])

  function scheduleSave(state: ReaderPosition) {
    latestPosition.current = state
    setReaderProgress(state.progress)
    if (persistTimer.current) window.clearTimeout(persistTimer.current)
    persistTimer.current = window.setTimeout(() => {
      const item = readingRef.current
      if (!item) return
      void axios.put(`/api/documents/${item.id}/reading-state`, state).catch(() => setError('Reading progress could not be saved. It will remain at the last successfully saved position.'))
    }, 900)
  }

  useEffect(() => () => { if (persistTimer.current) window.clearTimeout(persistTimer.current) }, [])

  useEffect(() => {
    if (!reading || reading.format !== 'epub' || !epubPath) return
    let active = true
    let element: FoliateElement | null = null
    const open = async () => {
      try {
        await import(/* @vite-ignore */ new URL('/documents/foliate/view.js', window.location.href).href)
        await customElements.whenDefined('foliate-view')
        element = window.document.createElement('foliate-view') as FoliateElement
        element.addEventListener('external-link', (event) => event.preventDefault())
        element.addEventListener('load', (event) => {
          const doc = (event as CustomEvent<{ doc: Document }>).detail?.doc
          if (!doc) return
          doc.addEventListener('keydown', (key) => {
            if (key.altKey || key.ctrlKey || key.metaKey || doc.getSelection()?.toString()) return
            if (key.key === 'ArrowLeft' || key.key === 'ArrowRight') {
              key.preventDefault()
              void (key.key === 'ArrowLeft' ? element?.prev() : element?.next())
            }
          })
          doc.addEventListener('click', (click) => {
            if (flowRef.current !== 'paginated' || doc.getSelection()?.toString() || (click.target as Element)?.closest?.('a,button,input,select,textarea')) return
            const width = doc.documentElement.clientWidth
            if (!width) return
            if (click.clientX < width * 0.08) void element?.prev()
            else if (click.clientX > width * 0.92) void element?.next()
          })
        })
        element.addEventListener('relocate', (event) => {
          const detail = (event as CustomEvent<{ cfi?: string; fraction?: number; tocItem?: { label?: string } }>).detail
          setChapter(detail?.tocItem?.label ?? '')
          if (!detail?.cfi || !Number.isFinite(detail.fraction)) return
          scheduleSave({ epubLocator: detail.cfi, progress: detail.fraction ?? 0 })
        })
        readerContainerRef.current?.replaceChildren(element)
        readerViewRef.current = element
        await element.open(epubPath)
        element.renderer?.setAttribute('flow', flowRef.current === 'scrolled' ? 'scrolled' : 'paginated')
        const locator = beginning ? undefined : reading.readingState.epubLocator ?? undefined
        await element.init({ showTextStart: !locator, ...(locator ? { lastLocation: locator } : {}) })
        if (!active) { element.close(); return }
        setToc(flattenToc(element.book?.toc ?? []))
        setReaderReady(true)
        applyEpubStyle(element, epubTheme, epubFontScale)
      } catch (cause) {
        if (!active) return
        setError(cause instanceof Error ? `This EPUB could not be opened safely: ${cause.message}` : 'This EPUB could not be opened safely.')
        setReading(null)
      }
    }
    void open()
    return () => { active = false; element?.close(); readerContainerRef.current?.replaceChildren(); readerViewRef.current = null }
  }, [reading?.id, epubPath])

  useEffect(() => {
    if (reading?.format === 'epub' && readerViewRef.current) applyEpubStyle(readerViewRef.current, epubTheme, epubFontScale)
  }, [epubTheme, epubFontScale, readerReady, reading?.id])

  useEffect(() => {
    readerViewRef.current?.renderer?.setAttribute('flow', epubFlow === 'scrolled' ? 'scrolled' : 'paginated')
  }, [epubFlow, readerReady])

  useEffect(() => {
    if (reading?.format !== 'epub') return
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || window.getSelection()?.toString() ||
        (event.target as Element)?.closest?.('input, select, textarea, [contenteditable="true"]')) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        void (event.key === 'ArrowLeft' ? readerViewRef.current?.prev() : readerViewRef.current?.next())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [reading?.id, reading?.format])

  function openPdfViewer(item: DocumentItem) {
    const target = `/documents/pdfjs/web/viewer.html?file=${encodeURIComponent(`/api/documents/${item.id}/file`)}`
    return target
  }

  async function onPdfFrameLoad() {
    if (!reading || reading.format !== 'pdf') return
    try {
      const frameWindow = readerFrameRef.current?.contentWindow as (Window & { PDFViewerApplication?: PdfApplication }) | null
      const app = frameWindow?.PDFViewerApplication
      if (!app) throw new Error('The PDF viewer did not initialize')
      await app.initializedPromise
      pdfAppRef.current = app
      applyPdfTheme(frameWindow!.document, theme)
      const setPage = (event?: { pageNumber?: number; pagesCount?: number }) => {
        const pages = event?.pagesCount ?? app.pdfViewer.pagesCount ?? 0
        const page = event?.pageNumber ?? app.pdfViewer.currentPageNumber ?? 1
        setPageCount(pages); setCurrentPage(page)
        if (pages > 0 && !beginning && reading.readingState.pdfPage && reading.readingState.pdfPage > 1 && page === 1) app.pdfViewer.currentPageNumber = reading.readingState.pdfPage
        scheduleSave({ pdfPage: page, pdfPageCount: pages, progress: pages ? page / pages : 0 })
      }
      app.eventBus.on('pagesloaded', setPage)
      app.eventBus.on('pagechanging', setPage)
      app.eventBus.on('documenterror', () => setError('PDF.js could not render this document. The source file may be damaged or unsupported.'))
      if (app.pdfViewer.pagesCount) setPage()
      setReaderReady(true)
    } catch (cause) { setError(errorMessage(cause, 'The PDF reader could not be initialized.')); setReaderReady(false) }
  }

  useEffect(() => {
    const frameDocument = readerFrameRef.current?.contentDocument
    if (frameDocument && reading?.format === 'pdf') applyPdfTheme(frameDocument, theme)
  }, [theme, reading?.id])

  function setPdfPage(value: number) {
    if (!pageCount || !Number.isInteger(value)) return
    const page = Math.max(1, Math.min(pageCount, value))
    if (pdfAppRef.current) pdfAppRef.current.pdfViewer.currentPageNumber = page
    setCurrentPage(page)
  }

  function setPdfScale(value: string) {
    const viewer = pdfAppRef.current?.pdfViewer
    if (!viewer) return
    if (value === 'page-width' || value === 'page-fit') viewer.currentScaleValue = value
    else viewer.currentScale = Number(value)
    setPdfZoom(value)
  }

  function findPdfText() {
    const app = pdfAppRef.current
    const query = pdfSearch.trim()
    if (!app || !query) return
    app.eventBus.dispatch('find', {
      source: app,
      type: 'find',
      query,
      phraseSearch: true,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious: false,
      matchDiacritics: false,
    })
  }

  function toggleFullscreen() {
    const element = window.document.querySelector<HTMLElement>('[data-document-reader]')
    if (!element) return
    if (window.document.fullscreenElement) void window.document.exitFullscreen()
    else void element.requestFullscreen().catch(() => setError('Fullscreen is unavailable in this browser. Use the reader at its current size.'))
  }

  async function clearProgress(item: DocumentItem) {
    try {
      await axios.delete(`/api/documents/${item.id}/reading-state`)
      const reset = { pdfPage: null, pdfPageCount: null, epubLocator: null, progress: 0, lastOpened: 0 }
      updateItemState(item.id, reset)
      setRecent((current) => current.filter((recentItem) => recentItem.id !== item.id))
      if (reading?.id === item.id) setReaderProgress(0)
    } catch (cause) { setError(errorMessage(cause, 'Reading progress could not be cleared.')) }
  }

  const gridClass = viewMode === 'grid' ? 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5' : 'flex flex-col gap-2'

  return (
    <AppLayout>
      <Head title="Books & Documents" />
      <main className="service-page mx-auto w-full min-w-0 max-w-screen-2xl space-y-5 p-3 text-text-primary sm:p-5 lg:p-7">
        {(!reading && !opening) && <>
        <ServicePageHeader title="Books & Documents" eyebrow="Library" icon={<IconBook2 />} description="Read local PDFs and EPUBs from configured Books and Documents storage. Original files are never moved or copied." actions={<StyledButton onClick={() => void refresh()} disabled={scanning} loading={scanning}>{scanning ? 'Refreshing…' : 'Refresh library'}</StyledButton>} />
        <div className="rounded-card border border-border-subtle bg-surface-primary p-4 text-sm text-text-secondary shadow-sm">
          <p>PDF.js {props.versions.pdf} and Foliate-js run locally. Configure multiple source folders in <Link href="/settings/storage" className="text-desert-green underline">Settings → Storage</Link>.</p>
          {props.inaccessible.length > 0 && <ul className="mt-2 list-inside list-disc text-amber-700">{props.inaccessible.map((item) => <li key={`${item.category}:${item.label}`}>{item.label} ({item.category}) is {item.state}. Reconnect or grant access in Settings → Storage; no alternate location will be used.</li>)}</ul>}
        </div>
        {error && <p role="alert" className="rounded-card border border-state-error bg-state-error-light p-3 text-state-error">{error}</p>}
        {scanResult && <p role="status" className="text-sm text-text-muted">Last refresh: {scanResult.discovered} found · {scanResult.added} added · {scanResult.updated} updated · {scanResult.skipped} skipped · {scanResult.inaccessibleCount} inaccessible.</p>}
        {visibleUnavailable.length > 0 && <p role="status" className="text-sm text-amber-700">{visibleUnavailable.length} listed document(s) are unavailable. Their library records and reading positions are retained while storage is disconnected.</p>}

        {recent.length > 0 && <section aria-labelledby="continue-reading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="continue-reading" className="text-xl font-semibold">Continue Reading</h2><p className="text-xs text-text-muted">Reading position is shared by browsers that access this Operation OFFGRID profile.</p></div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {recent.map((item) => <article key={`recent:${item.id}`} className="flex w-72 min-w-64 items-center gap-3 rounded-xl border border-border-primary bg-surface-primary p-3">
              <DocumentCover item={item} compact />
              <div className="min-w-0 flex-1"><h3 className="truncate font-semibold">{item.title}</h3><p className="text-xs text-text-muted">{Math.round(item.readingState.progress * 100)}% · {item.format.toUpperCase()} · {formatDate(item.readingState.lastOpened)}</p><ReadingProgress progress={item.readingState.progress} />
                <div className="mt-2 flex flex-wrap gap-2"><button className="text-sm font-semibold text-desert-green underline disabled:opacity-50" disabled={!item.available} onClick={() => void openDocument(item)}>Continue</button><button className="text-sm text-text-muted underline disabled:opacity-50" disabled={!item.available} onClick={() => void openDocument(item, true)}>Start over</button><button className="text-sm text-text-muted underline" onClick={() => void clearProgress(item)}>Clear progress</button></div>
                {!item.available && <p className="text-xs text-amber-700">Storage unavailable</p>}
              </div>
            </article>)}
          </div>
        </section>}

        <ServiceToolbar label="Search and filter documents" className="sm:grid-cols-[minmax(0,1fr)_10rem] lg:grid-cols-[minmax(0,1fr)_10rem_10rem] xl:grid-cols-[minmax(0,1fr)_10rem_10rem_14rem]">
          <label className="sr-only" htmlFor="document-search">Search documents</label><div className="relative min-w-0 sm:col-span-2 lg:col-span-1 lg:flex-1"><IconSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} /><input id="document-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, author or filename" className="min-w-0 w-full rounded-control border border-border-primary bg-surface-primary py-2 pl-10 pr-3" /></div>
          <label className="sr-only" htmlFor="document-format">Format</label><select id="document-format" value={format} onChange={(event) => setFormat(event.target.value)} className="min-w-0 w-full rounded-control border border-border-primary bg-surface-primary px-3 py-2 lg:w-auto"><option value="">All formats</option><option value="pdf">PDF</option><option value="epub">EPUB</option></select>
          <label className="sr-only" htmlFor="document-sort">Sort documents</label><select id="document-sort" value={sort} onChange={(event) => setSort(event.target.value)} className="min-w-0 w-full rounded-control border border-border-primary bg-surface-primary px-3 py-2 lg:w-auto"><option value="title">Title A–Z</option><option value="author">Author A–Z</option><option value="recently-added">Recently added</option><option value="recently-opened">Recently opened</option><option value="size">Largest file</option></select>
          <label className="sr-only" htmlFor="document-location">Storage location</label><select id="document-location" value={locationKey} onChange={(event) => setLocationKey(event.target.value)} className="min-w-0 w-full rounded-control border border-border-primary bg-surface-primary px-3 py-2 lg:w-auto"><option value="">All storage locations</option>{props.locations.map((location) => <option key={`${location.category}:${location.locationId}`} value={`${location.category}:${location.locationId}`}>{location.label} · {location.category}{location.state !== 'available' ? ` (${location.state})` : ''}</option>)}</select>
        </ServiceToolbar>
        <section className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">All documents <span className="text-base font-normal text-text-muted">({total})</span></h2><p className="text-sm text-text-muted">Showing {items.length} of {total}</p></div><div className="flex items-center gap-2" role="group" aria-label="Library view"><button onClick={() => setViewMode('grid')} aria-pressed={viewMode === 'grid'} aria-label="Grid view" className={`rounded p-2 ${viewMode === 'grid' ? 'bg-brand-primary text-on-primary' : 'border border-border-primary'}`}><IconTable size={20} /></button><button onClick={() => setViewMode('list')} aria-pressed={viewMode === 'list'} aria-label="List view" className={`rounded p-2 ${viewMode === 'list' ? 'bg-brand-primary text-on-primary' : 'border border-border-primary'}`}><IconList size={20} /></button></div></section>

        {loading && items.length === 0 && <p role="status" className="rounded-lg border border-border-primary bg-surface-primary p-8 text-center">Loading your library…</p>}
        {!loading && items.length === 0 ? <ServiceEmptyState icon={<IconBook2 />} title={hasFilters ? 'No documents match these filters' : 'Your library has not been scanned yet'}><p>Refresh scans configured storage without changing its files.</p>{!hasFilters && <div className="mt-4"><StyledButton onClick={() => void refresh()} disabled={scanning}>Scan Books and Documents</StyledButton></div>}</ServiceEmptyState> : <>
          <section className={gridClass} aria-label="Document library" aria-busy={loading}>
            {items.map((item) => <article key={item.id} className={`flex min-w-0 gap-3 rounded-xl border border-border-primary bg-surface-primary p-3 ${viewMode === 'grid' ? 'flex-col' : 'flex-row items-center'}`}>
              <div className={viewMode === 'grid' ? 'w-full' : 'w-12 shrink-0'}><DocumentCover item={item} compact={viewMode === 'list'} /></div>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2"><h3 className="break-words font-semibold">{item.title}</h3><span className="shrink-0 rounded bg-surface-secondary px-2 py-0.5 text-xs font-semibold">{item.format.toUpperCase()}</span></div>
                <p className="mt-1 truncate text-sm text-text-muted">{item.author || item.filename}</p><p className="mt-1 break-all text-xs text-text-muted">{item.locationLabel} · {item.relativePath}</p><p className="mt-1 text-xs text-text-muted">{formatSize(item.sizeBytes)}{item.readingState.lastOpened ? ` · opened ${formatDate(item.readingState.lastOpened)}` : ''}</p>
                {item.readingState.lastOpened > 0 && <div className="mt-2"><p className="text-xs text-text-muted">{Math.round(item.readingState.progress * 100)}% read</p><ReadingProgress progress={item.readingState.progress} /></div>}
                {!item.available && <p className="mt-2 text-sm text-amber-700">{item.unavailableReason}</p>}
                <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-3">{item.available ? <><button className="text-sm font-semibold text-desert-green underline" onClick={() => void openDocument(item)}>Open / Resume</button>{item.readingState.lastOpened > 0 && <button className="text-sm text-text-muted underline" onClick={() => void openDocument(item, true)}>Start from beginning</button>}</> : <span className="text-sm text-amber-700">Unavailable</span>}</div>
              </div>
            </article>)}
          </section>
          {items.length < total && <div className="text-center"><StyledButton onClick={() => void loadLibrary(offset + items.length, true)} disabled={loading}>{loading ? 'Loading…' : 'Load more'}</StyledButton></div>}
        </>}
        </>}

        {opening && !reading && <p role="status" className="rounded-card border border-border-primary bg-surface-primary p-6 text-center">Opening document…</p>}
        {(reading || opening) && error && <p role="alert" className="text-state-error">{error}</p>}

        {reading && <section data-document-reader className="min-w-0 space-y-3 rounded-xl border border-border-primary bg-surface-primary p-3 sm:p-4" aria-label={`Reader: ${reading.title}`}>
          <header className="flex min-w-0 flex-wrap items-center justify-between gap-3"><div className="min-w-0"><button onClick={() => {
            if (window.history.state?.offgridReader) window.history.back()
            else { const url = new URL(window.location.href); url.searchParams.delete('read'); window.history.replaceState(window.history.state, '', url); returnToLibrary() }
          }} className="text-sm font-semibold text-desert-green underline">← Back to Library</button><h2 className="break-words text-xl font-semibold">{reading.title}</h2><p className="text-sm text-text-muted">{reading.author || reading.filename} · {reading.locationLabel}</p></div><button onClick={toggleFullscreen} className="flex items-center gap-2 rounded border border-border-primary px-3 py-2 text-sm" aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}>{fullscreen ? <IconMinimize size={18} /> : <IconMaximize size={18} />}{fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</button></header>
          {reading.format === 'pdf' ? <>
          <ServiceToolbar element="nav" layout="flow" label="PDF reading controls" className="border-x-0 border-b-0 rounded-none px-0 shadow-none">
              <button className="rounded border border-border-primary px-2 py-1" disabled={!readerReady || currentPage <= 1} onClick={() => setPdfPage(currentPage - 1)}>Previous page</button>
              <label className="flex items-center gap-2 text-sm">Page <input aria-label="Current PDF page" type="number" min={1} max={pageCount || undefined} value={currentPage} onChange={(event) => setPdfPage(Number(event.target.value))} className="w-16 rounded border border-border-primary bg-surface-primary px-2 py-1" /> / {pageCount || '…'}</label>
              <button className="rounded border border-border-primary px-2 py-1" disabled={!readerReady || (pageCount > 0 && currentPage >= pageCount)} onClick={() => setPdfPage(currentPage + 1)}>Next page</button>
              <label className="flex items-center gap-1 text-sm">Zoom <select aria-label="PDF zoom" value={pdfZoom} onChange={(event) => setPdfScale(event.target.value)} className="max-w-32 rounded border border-border-primary bg-surface-primary px-2 py-1"><option value="page-width">Fit width</option><option value="page-fit">Fit page</option><option value="0.75">75%</option><option value="1">100%</option><option value="1.25">125%</option><option value="1.5">150%</option><option value="2">200%</option></select></label>
              <label className="flex min-w-40 flex-1 items-center gap-1"><span className="sr-only">Search PDF text</span><input aria-label="Search PDF text" value={pdfSearch} onChange={(event) => setPdfSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') findPdfText() }} placeholder="Search text" className="min-w-0 flex-1 rounded border border-border-primary bg-surface-primary px-2 py-1 text-sm"/><button className="rounded border border-border-primary px-2 py-1 text-sm" onClick={findPdfText}>Find</button></label>
              <button className="rounded border border-border-primary px-2 py-1 text-sm" onClick={() => { const doc = readerFrameRef.current?.contentWindow?.document; doc?.querySelector<HTMLButtonElement>('#viewsManagerToggleButton')?.click(); doc?.querySelector<HTMLButtonElement>('#viewsManagerSelectorButton')?.click(); doc?.querySelector<HTMLButtonElement>('#outlinesViewMenu')?.click() }}>Contents</button>
          </ServiceToolbar>
            {!readerReady && <p role="status" className="text-sm text-text-muted">Opening PDF and loading pages…</p>}
            <div className="h-[min(74vh,1100px)] min-h-[26rem] overflow-hidden rounded-lg border border-border-primary"><iframe ref={readerFrameRef} title={`PDF reader: ${reading.title}`} src={openPdfViewer(reading)} onLoad={() => void onPdfFrameLoad()} className="h-full w-full border-0" /></div>
          </> : <>
            <ServiceToolbar element="nav" layout="flow" label="EPUB reading controls" className="border-x-0 border-b-0 rounded-none px-0 shadow-none">
              <button className="min-h-10 rounded border border-border-primary px-3 py-1 font-semibold" disabled={!readerReady} onClick={() => void readerViewRef.current?.prev()}>← Previous</button><button className="min-h-10 rounded border border-border-primary px-3 py-1 font-semibold" disabled={!readerReady} onClick={() => void readerViewRef.current?.next()}>Next →</button>
              <label className="flex flex-1 items-center gap-2 text-sm">Contents<select aria-label="EPUB table of contents" className="min-w-36 max-w-full rounded border border-border-primary bg-surface-primary p-2" defaultValue="" onChange={(event) => { if (event.target.value) void readerViewRef.current?.goTo(event.target.value) }}><option value="">Choose a chapter</option>{toc.map((item, index) => <option key={`${item.href}-${index}`} value={item.href}>{'　'.repeat(Math.min(item.depth, 6))}{item.label}</option>)}</select></label>
              <div className="flex items-center gap-1"><button aria-label="Decrease font size" className="rounded border border-border-primary px-2 py-1" onClick={() => setEpubFontScale((value) => Math.max(0.8, Math.round((value - 0.1) * 10) / 10))}>A−</button><span className="text-xs">{Math.round(epubFontScale * 100)}%</span><button aria-label="Increase font size" className="rounded border border-border-primary px-2 py-1" onClick={() => setEpubFontScale((value) => Math.min(1.6, Math.round((value + 0.1) * 10) / 10))}>A+</button></div>
              <label className="flex items-center gap-1 text-sm">Theme<select aria-label="EPUB theme" value={epubTheme} onChange={(event) => setEpubTheme(event.target.value as typeof epubTheme)} className="rounded border border-border-primary bg-surface-primary px-2 py-1"><option value="light">Light</option><option value="sepia">Sepia</option><option value="dark">Dark</option></select></label>
              <label className="flex items-center gap-1 text-sm">Layout<select aria-label="EPUB reading layout" value={epubFlow} onChange={(event) => setEpubFlow(event.target.value as typeof epubFlow)} className="rounded border border-border-primary bg-surface-primary px-2 py-1"><option value="paginated">Paginated</option><option value="scrolled">Continuous</option></select></label>
              <span className="text-sm text-text-muted" aria-live="polite">{chapter && `${chapter} · `}{Math.round(readerProgress * 100)}%</span>
            </ServiceToolbar>
            {!readerReady && <p role="status" className="text-sm text-text-muted">Opening EPUB and preparing local resources…</p>}
            <div ref={readerContainerRef} className={`document-epub-reader min-w-0 overflow-hidden rounded-lg border border-border-primary theme-${epubTheme}`} />
          </>}
        </section>}
        {!reading && !opening && scanResult?.inaccessible?.length ? <details><summary className="cursor-pointer text-sm text-text-muted">Refresh diagnostics ({scanResult.inaccessible.length})</summary><ul className="mt-2 space-y-1 text-sm text-amber-700">{scanResult.inaccessible.map((item, index) => <li key={`${item.path}:${index}`} className="break-all">{item.path}: {item.reason}</li>)}</ul></details> : null}
      </main>
      <style>{`.document-epub-reader{height:min(74vh,1100px);min-height:26rem}.document-epub-reader foliate-view{display:block;width:100%;height:100%}.document-epub-reader.theme-light{background:#fff;color:#181818}.document-epub-reader.theme-sepia{background:#f2e7d5;color:#433b2c}.document-epub-reader.theme-dark{background:#1d2228;color:#e6e0d5}@media(max-width:639px){.document-epub-reader{min-height:22rem;height:68vh}}[data-document-reader]:fullscreen{overflow:auto;background:var(--color-surface-primary,#faf8f0);padding:1rem}`}</style>
    </AppLayout>
  )
}

function applyPdfTheme(frameDocument: Document, theme: 'light' | 'dark') {
  const source = window.getComputedStyle(window.document.documentElement)
  const root = frameDocument.documentElement
  root.style.colorScheme = theme
  const values: Record<string, string> = {
    '--main-color': source.getPropertyValue('--text-primary').trim(),
    '--body-bg-color': source.getPropertyValue('--surface-card').trim(),
    '--toolbar-bg-color': source.getPropertyValue('--surface-elevated').trim(),
    '--toolbarSidebar-bg-color': source.getPropertyValue('--surface-elevated').trim(),
    '--sidebar-bg-color': source.getPropertyValue('--surface-primary').trim() || source.getPropertyValue('--surface-card').trim(),
    '--toolbar-border-color': source.getPropertyValue('--border-default').trim(),
    '--field-color': source.getPropertyValue('--text-primary').trim(),
    '--field-bg-color': source.getPropertyValue('--surface-primary').trim() || source.getPropertyValue('--surface-card').trim(),
    '--field-border-color': source.getPropertyValue('--border-default').trim(),
  }
  for (const [property, value] of Object.entries(values)) if (value) root.style.setProperty(property, value)
}

function applyEpubStyle(element: FoliateElement, theme: 'light' | 'dark' | 'sepia', fontScale: number) {
  const colors = theme === 'dark' ? { background: '#1d2228', color: '#e6e0d5' } : theme === 'sepia' ? { background: '#f2e7d5', color: '#433b2c' } : { background: '#ffffff', color: '#181818' }
  const css = `html,body{background:${colors.background}!important;color:${colors.color}!important}body{font-size:${fontScale}em!important;line-height:1.65!important}img,svg,video{max-width:100%;height:auto}`
  element.renderer?.setStyles?.(css)
}
