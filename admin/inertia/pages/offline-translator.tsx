import { Head } from '@inertiajs/react'
import AppLayout from '~/layouts/AppLayout'
import StyledButton from '~/components/StyledButton'
import { useCallback, useMemo, useRef, useState } from 'react'
import { IconArrowsExchange, IconCheck, IconCopy, IconEraser, IconLanguage } from '@tabler/icons-react'
import { listTranslationLanguages, planTranslationRoute, type TranslationDirection } from '~/lib/translation_route_planner'

type Direction = TranslationDirection & { label: string; version: string; installed: boolean; recorded: boolean; locationLabel: string | null }
type EngineModule = {
  TranslatorBacking: new (options?: Record<string, unknown>) => {
    fetch(url: string, checksum?: string, extra?: { signal?: AbortSignal }): Promise<ArrayBuffer>
    loadModelRegistery(): Promise<Array<{ from: string; to: string; files: Record<string, unknown> }>>
  }
  LatencyOptimisedTranslator: new (options?: Record<string, unknown>, backing?: unknown) => {
    translate(request: { from: string; to: string; text: string; html: boolean }, options?: { signal?: AbortSignal }): Promise<{ target: { text: string } }>
    delete(): Promise<void>
    worker: Promise<unknown>
  }
}

export default function OfflineTranslator({ engineInstalled, engineVersion, directions: initialDirections }: { engineInstalled: boolean; engineVersion: string; directions: Direction[] }) {
  const [directions, setDirections] = useState(initialDirections)
  const [sourceLanguage, setSourceLanguage] = useState('en')
  const [destinationLanguage, setDestinationLanguage] = useState('es')
  const [text, setText] = useState('')
  const [translated, setTranslated] = useState('')
  const [state, setState] = useState('Ready to translate offline')
  const [working, setWorking] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [loadedDirections, setLoadedDirections] = useState<Set<string>>(() => new Set())
  const languages = useMemo(() => listTranslationLanguages(directions), [directions])
  const translator = useRef<InstanceType<EngineModule['LatencyOptimisedTranslator']> | null>(null)
  const aborter = useRef<AbortController | null>(null)
  const route = useMemo(() => planTranslationRoute(sourceLanguage, destinationLanguage, directions, new Set(directions.filter((direction) => direction.installed).map((direction) => direction.id))), [sourceLanguage, destinationLanguage, directions])
  const missingDirections = useMemo(() => route.missingIds.map((id) => directions.find((direction) => direction.id === id)).filter((direction): direction is Direction => Boolean(direction)), [directions, route.missingIds])
  const sourceCount = Array.from(text).length

  const refreshAvailability = useCallback(async () => {
    setError('')
    try {
      const response = await fetch('/api/translation/status', { credentials: 'same-origin', cache: 'no-store' })
      if (!response.ok) throw new Error('Translation status could not be refreshed.')
      const status = await response.json() as { directions: Direction[] }
      setDirections(status.directions)
      setState('Language pack availability refreshed')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Translation status could not be refreshed.')
    }
  }, [])

  async function ensureTranslator() {
    if (translator.current) return translator.current
    setState('Starting the local WebAssembly worker…')
    const engineUrl = `/api/translation/engine/${encodeURIComponent(engineVersion)}/translator.js`
    // Vite must not bundle the pinned, locally served upstream ES module.
    const loaded = await import(/* @vite-ignore */ engineUrl) as EngineModule
    const Base = loaded.TranslatorBacking
    class LocalBacking extends Base {
      async loadModelRegistery() {
        const response = await fetch('/api/translation/registry', { credentials: 'same-origin', cache: 'no-store' })
        if (!response.ok) throw new Error('Installed language packs are unavailable from the configured storage. Reconnect the volume or review Translation Models in Settings → Storage.')
        const registry = await response.json() as Record<string, { from: string; to: string; files: Record<string, unknown> }>
        return Object.values(registry).map(({ from, to, files }) => ({ from, to, files }))
      }
      async fetch(url: string, checksum?: string, extra?: { signal?: AbortSignal }) {
        const target = new URL(url, window.location.href)
        if (target.origin !== window.location.origin || !target.pathname.startsWith('/api/translation/packs/')) throw new Error('The translator blocked a non-local model request.')
        const response = await window.fetch(target, { credentials: 'same-origin', cache: 'no-store', signal: extra?.signal })
        if (!response.ok) throw new Error(`Local language model request failed (${response.status}). Check that the selected storage is connected.`)
        const buffer = await response.arrayBuffer()
        if (checksum && crypto.subtle) {
          const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))).map((byte) => byte.toString(16).padStart(2, '0')).join('')
          if (digest !== checksum.toLowerCase()) throw new Error('Local model integrity verification failed. Reinstall the selected language pack.')
        }
        return buffer
      }
    }
    const options = { registryUrl: '/api/translation/registry', downloadTimeout: 180000, useNativeIntGemm: true }
    const instance = new loaded.LatencyOptimisedTranslator(options, new LocalBacking(options))
    await instance.worker
    translator.current = instance
    return instance
  }

  async function translate() {
    if (!text.trim() || working) return
    setError('')
    setCopied(false)
    setTranslated('')
    if (route.kind === 'same-language') {
      setError('Choose two different languages to translate.')
      return
    }
    if (!route.steps.length || route.missingIds.length) {
      setError(route.kind === 'via-english'
        ? 'English intermediate translation requires both directions between the selected language and English.'
        : 'Install the selected translation direction before translating.')
      return
    }

    const controller = new AbortController()
    aborter.current = controller
    setWorking(true)
    setProgress(0)
    const newlyLoaded: string[] = []
    try {
      const instance = await ensureTranslator()
      let currentText = text
      for (let index = 0; index < route.steps.length; index++) {
        if (controller.signal.aborted) throw new DOMException('Translation cancelled', 'AbortError')
        const step = route.steps[index]
        const sourceLabel = languages.find((language) => language.code === step.from)?.label ?? step.from
        const destinationLabel = languages.find((language) => language.code === step.to)?.label ?? step.to
        const cached = loadedDirections.has(step.id)
        setState(`${cached ? 'Using loaded' : 'Loading'} ${sourceLabel} → ${destinationLabel} model${route.steps.length > 1 ? ` · step ${index + 1} of ${route.steps.length}` : ''}…`)
        const result = await instance.translate({ from: step.from, to: step.to, text: currentText, html: false }, { signal: controller.signal })
        currentText = result.target?.text
        if (typeof currentText !== 'string' || currentText.length === 0) throw new Error('The translation model returned no text. Reinstall the selected direction and retry.')
        setProgress(Math.round((index + 1) / route.steps.length * 100))
        if (!cached) newlyLoaded.push(step.id)
      }
      setLoadedDirections((prior) => new Set([...prior, ...newlyLoaded]))
      setTranslated(currentText)
      setState(route.kind === 'via-english' ? 'Translation complete · processed locally via English in this browser' : 'Translation complete · processed locally in this browser')
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError' || (cause instanceof Error && /abort|cancel/i.test(cause.message))) {
        setState('Translation cancelled')
      } else {
        setError(cause instanceof Error ? cause.message : 'The local translation failed.')
        setState('Translation could not be completed')
      }
    } finally {
      setWorking(false)
      aborter.current = null
      setProgress(null)
    }
  }

  function swapLanguages() {
    if (working) return
    setSourceLanguage(destinationLanguage)
    setDestinationLanguage(sourceLanguage)
    if (translated) {
      setText(translated)
      setTranslated(text)
    }
    setError('')
    setState('Languages swapped')
  }

  function clearText() {
    if (working) aborter.current?.abort()
    setText('')
    setTranslated('')
    setError('')
    setCopied(false)
    setState('Ready to translate offline')
  }

  async function copyTranslation() {
    if (!translated) return
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(translated)
      else throw new Error('Clipboard API unavailable')
      setCopied(true)
    } catch {
      const temporary = document.createElement('textarea')
      temporary.value = translated
      temporary.setAttribute('readonly', '')
      temporary.style.position = 'fixed'
      temporary.style.opacity = '0'
      document.body.appendChild(temporary)
      temporary.select()
      const success = document.execCommand('copy')
      temporary.remove()
      if (success) setCopied(true)
      else setError('Clipboard access is unavailable in this browser. Select and copy the translated text manually.')
    }
  }

  const chosenDirection = languages.find((language) => language.code === destinationLanguage)?.label ?? destinationLanguage
  const readiness = !engineInstalled ? 'Engine required' : route.kind === 'same-language' ? 'Choose languages' : route.missingIds.length ? 'Language pack required' : 'Offline ready'
  const readinessClass = readiness === 'Offline ready' ? 'border-green-600 text-green-700' : 'border-amber-600 text-amber-800'

  return <AppLayout>
    <Head title="Offline Translator" />
    <main className="mx-auto w-full min-w-0 max-w-6xl space-y-6 p-4 text-text-primary sm:p-6">
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2"><IconLanguage aria-hidden="true" className="size-7 text-desert-green" /><h1 className="text-2xl font-semibold">Offline Translator</h1></div>
          <p className="mt-1 text-sm text-text-muted">Translation runs in this browser. Your text is not saved or sent to a translation service.</p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-sm font-medium ${readinessClass}`} role="status">{readiness}</span>
      </header>

      {error && <div role="alert" className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500 p-3 text-red-800"><p className="min-w-0 break-words">{error}</p><a href="/settings/translation" target="_blank" rel="noreferrer" className="shrink-0 underline">Manage language packs</a></div>}

      <section aria-label="Translation panels" className="grid min-w-0 grid-cols-1 items-stretch gap-2 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-3">
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border-primary bg-surface-primary">
          <div className="flex min-w-0 flex-wrap items-center gap-3 border-b border-border-primary p-3 sm:p-4">
            <label className="sr-only" htmlFor="translation-source-language">Source language</label>
            <select id="translation-source-language" value={sourceLanguage} disabled={working} onChange={(event) => { setSourceLanguage(event.target.value); setTranslated(''); setError('') }} className="min-w-0 max-w-full rounded-lg border border-border-primary bg-surface-primary px-3 py-2 font-medium">
              {languages.map((language) => <option key={language.code} value={language.code}>{language.label}</option>)}
            </select>
            <span className="text-xs text-text-muted">From</span>
          </div>
          <label htmlFor="translation-source-text" className="sr-only">Text to translate</label>
          <textarea id="translation-source-text" value={text} onChange={(event) => { setText(event.target.value); setTranslated(''); setCopied(false) }} disabled={!engineInstalled || working} rows={9} className="min-h-52 w-full min-w-0 flex-1 resize-y border-0 bg-transparent p-4 text-base leading-relaxed outline-none focus:ring-2 focus:ring-inset focus:ring-desert-green" placeholder="Enter text" />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-primary px-3 py-2 text-sm text-text-muted sm:px-4">
            <span aria-live="polite">{sourceCount} characters</span>
            <button type="button" onClick={clearText} disabled={!text && !translated && !error} className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-surface-secondary disabled:opacity-40"><IconEraser size={17} aria-hidden="true" />Clear</button>
          </div>
        </div>

        <div className="flex items-center justify-center py-1 lg:px-1">
          <button type="button" onClick={swapLanguages} disabled={working} aria-label="Swap languages" title="Swap languages" className="rounded-full border border-border-primary bg-surface-primary p-2.5 hover:bg-surface-secondary disabled:opacity-40"><IconArrowsExchange size={20} aria-hidden="true" /></button>
        </div>

        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border-primary bg-surface-secondary/40">
          <div className="flex min-w-0 flex-wrap items-center gap-3 border-b border-border-primary p-3 sm:p-4">
            <label className="sr-only" htmlFor="translation-destination-language">Destination language</label>
            <select id="translation-destination-language" value={destinationLanguage} disabled={working} onChange={(event) => { setDestinationLanguage(event.target.value); setTranslated(''); setError('') }} className="min-w-0 max-w-full rounded-lg border border-border-primary bg-surface-primary px-3 py-2 font-medium">
              {languages.map((language) => <option key={language.code} value={language.code}>{language.label}</option>)}
            </select>
            <span className="text-xs text-text-muted">To</span>
          </div>
          <div aria-label="Translated text" aria-live="polite" className="min-h-52 min-w-0 flex-1 whitespace-pre-wrap break-words p-4 text-base leading-relaxed">
            {translated || <span className="text-text-muted">{working ? 'Translation will appear here…' : `Translation in ${chosenDirection} appears here`}</span>}
          </div>
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-t border-border-primary px-3 py-2 text-sm sm:px-4">
            <span className="text-text-muted">{translated ? `${Array.from(translated).length} characters` : ''}</span>
            <button type="button" onClick={() => void copyTranslation()} disabled={!translated} className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-surface-secondary disabled:opacity-40"><span aria-hidden="true">{copied ? <IconCheck size={17} /> : <IconCopy size={17} />}</span>{copied ? 'Copied' : 'Copy translation'}</button>
          </div>
        </div>
      </section>

      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <StyledButton disabled={!engineInstalled || !text.trim() || working || route.kind === 'same-language' || !route.steps.length || route.missingIds.length > 0} loading={working} onClick={() => void translate()}>{working ? 'Translating…' : 'Translate'}</StyledButton>
        {working && <StyledButton variant="secondary" onClick={() => aborter.current?.abort()}>Cancel</StyledButton>}
        <p role="status" aria-live="polite" className="min-w-0 flex-1 text-sm text-text-muted">{state}</p>
      </div>
      {working && <progress aria-label="Translation progress" max={100} value={route.steps.length > 1 ? progress ?? 0 : undefined} className="h-2 w-full accent-desert-green" />}

      {route.kind === 'via-english' && <p className="rounded-lg border border-blue-500/40 bg-blue-50 p-3 text-sm text-blue-900">This translation uses English as an intermediate language: {languages.find((language) => language.code === sourceLanguage)?.label ?? sourceLanguage} → English → {languages.find((language) => language.code === destinationLanguage)?.label ?? destinationLanguage}. Meaning may shift slightly across the two steps.</p>}
      {route.missingIds.length > 0 && <section className="rounded-lg border border-amber-500/60 bg-amber-50 p-4 text-amber-950"><h2 className="font-semibold">Install a language pack to translate</h2><p className="mt-1 text-sm">Required directions: {missingDirections.map((direction) => direction.label).join(', ') || route.missingIds.join(', ')}.</p><a href="/settings/translation" target="_blank" rel="noreferrer" className="mt-2 inline-block font-medium underline">Open language pack management in a new tab</a><button type="button" onClick={() => void refreshAvailability()} className="ml-4 underline">Refresh availability</button></section>}
      {!engineInstalled && <section className="rounded-lg border border-amber-500/60 bg-amber-50 p-4 text-amber-950"><h2 className="font-semibold">Translation engine not installed</h2><p className="mt-1 text-sm">Install Bergamot and a language pack before using the translator.</p><a href="/settings/translation" target="_blank" rel="noreferrer" className="mt-2 inline-block font-medium underline">Open translation management</a></section>}

      <section className="space-y-2 rounded-xl border border-border-primary p-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Language pack availability</h2><button type="button" onClick={() => void refreshAvailability()} className="text-sm underline">Refresh</button></div>
        <ul className="flex flex-wrap gap-2" aria-label="Available translation directions">
          {directions.map((direction) => <li key={direction.id} className={`rounded-full border px-3 py-1 text-sm ${direction.installed ? 'border-green-600 text-green-800' : 'border-border-primary text-text-muted'}`} title={direction.installed ? `Installed on ${direction.locationLabel ?? 'configured storage'}` : direction.recorded ? 'Recorded but currently unavailable from storage' : 'Not installed'}>{direction.label} · {direction.installed ? 'Installed' : direction.recorded ? 'Unavailable' : 'Not installed'}</li>)}
        </ul>
        <p className="text-xs text-text-muted">Bergamot {engineVersion} · MPL-2.0 · Models load only when a direction is used and stay in this browser's worker. Text is kept only in the current page.</p>
      </section>
    </main>
  </AppLayout>
}
