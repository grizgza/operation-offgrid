import { Head } from '@inertiajs/react'
import AppLayout from '~/layouts/AppLayout'
import StyledButton from '~/components/StyledButton'
import { useEffect, useMemo, useRef, useState } from 'react'

type Direction = { id: string; from: string; to: string; label: string }
type EngineModule = { TranslatorBacking: new (options?: Record<string, unknown>) => { fetch(url: string, checksum?: string, extra?: { signal?: AbortSignal }): Promise<ArrayBuffer>; loadModelRegistery(): Promise<Array<{ from: string; to: string; files: Record<string, unknown> }>> }; LatencyOptimisedTranslator: new (options?: Record<string, unknown>, backing?: unknown) => { translate(request: { from: string; to: string; text: string; html: boolean }, options?: { signal?: AbortSignal }): Promise<{ target: { text: string } }>; delete(): Promise<void> } }

export default function OfflineTranslator({ ready, engineVersion }: { ready: boolean; engineVersion: string }) {
  const [directions, setDirections] = useState<Direction[]>([])
  const [directionId, setDirectionId] = useState('')
  const [source, setSource] = useState('')
  const [translated, setTranslated] = useState('')
  const [text, setText] = useState('')
  const [state, setState] = useState('Checking local translation packs…')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const translator = useRef<InstanceType<EngineModule['LatencyOptimisedTranslator']> | null>(null)
  const aborter = useRef<AbortController | null>(null)
  const selected = useMemo(() => directions.find((direction) => direction.id === directionId), [directions, directionId])

  useEffect(() => {
    let alive = true
    fetch('/api/translation/registry', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('No verified language packs are installed. Open Settings → Translation to install one.')
        const registry = await response.json() as Record<string, { from: string; to: string }>
        const installed = Object.entries(registry).map(([id, value]) => ({ id, ...value, label: `${value.from.toUpperCase()} → ${value.to.toUpperCase()}` }))
        if (!alive) return
        setDirections(installed)
        setDirectionId(installed[0]?.id ?? '')
        setSource(installed[0] ? `Select a direction, enter text, then translate. The chosen model loads when first used.` : '')
        setState(installed.length ? `Ready · ${installed.length} verified direction${installed.length === 1 ? '' : 's'} available` : 'No language packs are installed.')
      })
      .catch((cause: Error) => { if (alive) { setState('Translation is unavailable'); setError(cause.message) } })
    return () => {
      alive = false
      aborter.current?.abort()
      void translator.current?.delete().catch(() => {})
      translator.current = null
    }
  }, [])

  async function translate() {
    if (!selected || !text.trim()) return
    setWorking(true); setError(''); setTranslated(''); aborter.current = new AbortController()
    try {
      if (!translator.current) {
        setState('Loading local WebAssembly worker…')
        const engineUrl = `/api/translation/engine/${encodeURIComponent(engineVersion)}/translator.js`
        // Vite must not bundle the pinned, locally served upstream ES module.
        const loaded = await import(/* @vite-ignore */ engineUrl) as EngineModule
        const Base = loaded.TranslatorBacking
        class LocalBacking extends Base {
          async loadModelRegistery() {
            const response = await fetch('/api/translation/registry', { credentials: 'same-origin', cache: 'no-store' })
            if (!response.ok) throw new Error('Installed language packs are unavailable from the configured storage.')
            const registry = await response.json() as Record<string, { from: string; to: string; files: Record<string, unknown> }>
            return Object.values(registry).map(({ from, to, files }) => ({ from, to, files }))
          }
          async fetch(url: string, checksum?: string, extra?: { signal?: AbortSignal }) {
            const target = new URL(url, window.location.href)
            if (target.origin !== window.location.origin || !target.pathname.startsWith('/api/translation/packs/')) throw new Error('The translator blocked a non-local model request.')
            const response = await window.fetch(target, { credentials: 'same-origin', cache: 'no-store', signal: extra?.signal })
            if (!response.ok) throw new Error(`Local language model request failed (${response.status}). Check that its storage is connected.`)
            const buffer = await response.arrayBuffer()
            if (checksum && crypto.subtle) {
              const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))).map((byte) => byte.toString(16).padStart(2, '0')).join('')
              if (digest !== checksum.toLowerCase()) throw new Error('Local model integrity verification failed. Reinstall this language pack.')
            }
            return buffer
          }
        }
        const instance = new loaded.LatencyOptimisedTranslator({ registryUrl: '/api/translation/registry', downloadTimeout: 180000, useNativeIntGemm: true }, new LocalBacking({ registryUrl: '/api/translation/registry', downloadTimeout: 180000, useNativeIntGemm: true }))
        await instance.worker
        translator.current = instance
      }
      setState(`Loading ${selected.label} model in this browser…`)
      const result = await translator.current.translate({ from: selected.from, to: selected.to, text, html: false }, { signal: aborter.current.signal })
      const translatedText = result.target?.text
      if (typeof translatedText !== 'string' || translatedText.length === 0) throw new Error('The translation model returned no text. Reinstall the selected language pack and retry.')
      setTranslated(translatedText)
      setState('Translation complete · processed locally in this browser')
    } catch (cause) {
      const errorText = cause instanceof Error ? cause.message : 'The local translation failed.'
      setError(errorText)
      setState('Translation could not be completed')
    } finally { setWorking(false); aborter.current = null }
  }

  function cancel() { aborter.current?.abort(); setState('Translation cancelled') }
  return <AppLayout>
    <Head title="Offline Translator" />
    <main className="mx-auto w-full max-w-5xl space-y-5 p-4 text-text-primary sm:p-6">
      <div><h2 className="text-2xl font-semibold">Offline Translator</h2><p className="text-sm text-text-muted">Your text is translated by a local WebAssembly worker and is not sent to an external service.</p></div>
      {!ready && <div className="rounded border border-amber-600 p-4"><p>Install the local engine and at least one language pack to translate.</p><a href="/settings/translation" className="mt-2 inline-block underline">Open Translation Management</a></div>}
      <label className="block">Translation direction
        <select value={directionId} onChange={(event) => setDirectionId(event.target.value)} disabled={!directions.length || working} className="mt-1 block w-full rounded border border-border-primary bg-surface-primary p-2">
          {directions.map((direction) => <option key={direction.id} value={direction.id}>{direction.label}</option>)}
        </select>
      </label>
      <label className="block">Text to translate<textarea value={text} onChange={(event) => setText(event.target.value)} rows={7} disabled={working || !selected} className="mt-1 block w-full resize-y rounded border border-border-primary bg-surface-primary p-3" placeholder="Enter text…" /></label>
      <div className="flex flex-wrap gap-2"><StyledButton disabled={!ready || !selected || !text.trim() || working} loading={working} onClick={() => void translate()}>Translate</StyledButton>{working && <StyledButton variant="secondary" onClick={cancel}>Cancel</StyledButton>}</div>
      <p role="status" aria-live="polite">{state}</p>
      {error && <p role="alert" className="rounded border border-red-500 p-3 text-red-700">{error} <a href="/settings/translation" className="underline">Manage language packs</a></p>}
      {translated && <section className="space-y-2 rounded border border-border-primary p-4"><h3 className="font-semibold">Translation</h3><p className="whitespace-pre-wrap break-words">{translated}</p></section>}
      <p className="text-xs text-text-muted">Bergamot Translator 0.4.9 · MPL-2.0 · Models are loaded on demand from configured Translation Models storage.</p>
    </main>
  </AppLayout>
}
