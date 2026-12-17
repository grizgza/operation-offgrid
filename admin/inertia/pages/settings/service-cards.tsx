import { useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import axios from 'axios'
import { IconDeviceTv, IconExternalLink, IconLink, IconPlus, IconTrash, IconGripVertical } from '@tabler/icons-react'
import SettingsLayout from '~/layouts/SettingsLayout'
import DynamicIcon from '~/components/DynamicIcon'
import { STATIC_DASHBOARD_CARDS } from '~/lib/dashboard_card_registry'
import type { ServiceSlim } from '../../../types/services'

type ServiceCard = {
  id: number
  name: string
  description: string
  url: string
  port: number | null
  icon: string
  accentColor: string
  customIconUrl: string | null
  openInNewTab: boolean
  availabilityIndicator: boolean
  displayOrder: number
}

type Draft = Omit<ServiceCard, 'id' | 'customIconUrl' | 'displayOrder'> & { id?: number; customIconUrl?: string | null; displayOrder?: number; iconFile?: File | null; plexTemplate?: boolean }

const ICON_OPTIONS = ['IconWorld', 'IconServer', 'IconBooks', 'IconDeviceTv', 'IconHome', 'IconMap', 'IconDatabase', 'IconCode', 'IconSchool', 'IconChefHat', 'IconSettings', 'IconWand']
const emptyDraft = (): Draft => ({
  name: '', description: '', url: '', port: null, icon: 'IconWorld', accentColor: '#4D5530',
  openInNewTab: true, availabilityIndicator: false, iconFile: null,
})

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.error
    if (typeof detail === 'string' && detail.trim()) return detail
    if (error.response) return `Could not save service cards (server returned ${error.response.status}). Check the values and try again.`
    return 'Could not reach Operation OFFGRID. Check the connection and try again.'
  }
  return 'Could not save service cards. Check the values and try again.'
}

type OrderCard = { key: string; name: string; description: string; icon: string; customIconUrl?: string | null; accentColor?: string }

export default function ServiceCardsPage({ cards: initialCards, detectedLanIp, services, orderedKeys: initialOrderedKeys }: {
  cards: ServiceCard[]; detectedLanIp: string | null; services: ServiceSlim[]; orderedKeys: string[]
}) {
  const [cards, setCards] = useState(initialCards)
  const [orderedKeys, setOrderedKeys] = useState(initialOrderedKeys)
  const [savedOrderedKeys, setSavedOrderedKeys] = useState(initialOrderedKeys)
  const [savingOrder, setSavingOrder] = useState(false)
  const [draggingKey, setDraggingKey] = useState<string | null>(null)
  const dragRef = useRef<{ key: string; pointerId: number } | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const editing = useMemo(() => cards.find((card) => card.id === draft?.id), [cards, draft?.id])
  const orderCards = useMemo<OrderCard[]>(() => [
    ...services.filter((service) => service.installed && service.ui_location).map((service) => ({
      key: `service:${service.service_name}`,
      name: service.friendly_name || service.service_name,
      description: service.description || `Access the ${service.friendly_name || service.service_name} application`,
      icon: service.icon || 'IconServer',
    })),
    ...STATIC_DASHBOARD_CARDS.map((card) => ({ key: card.key, name: card.label, description: card.description, icon: card.icon })),
    ...cards.map((card) => ({ key: `custom:${card.id}`, name: card.name, description: card.description || card.url, icon: card.icon, customIconUrl: card.customIconUrl, accentColor: card.accentColor })),
  ], [services, cards])
  const orderCardMap = useMemo(() => new Map(orderCards.map((card) => [card.key, card])), [orderCards])
  const orderedCards = useMemo(() => orderedKeys.flatMap((key) => orderCardMap.has(key) ? [orderCardMap.get(key)!] : []), [orderedKeys, orderCardMap])
  const orderIsDirty = orderedKeys.length !== savedOrderedKeys.length || orderedKeys.some((key, index) => key !== savedOrderedKeys[index])

  function moveOrderKey(key: string, targetKey: string, after = false) {
    if (key === targetKey) return
    setOrderedKeys((current) => {
      if (!current.includes(key) || !current.includes(targetKey)) return current
      const next = current.filter((item) => item !== key)
      const targetIndex = next.indexOf(targetKey)
      if (targetIndex < 0) return current
      next.splice(targetIndex + (after ? 1 : 0), 0, key)
      return next
    })
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>, key: string) {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { key, pointerId: event.pointerId }
    setDraggingKey(key)
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-dashboard-card-key]')
    const targetKey = target?.dataset.dashboardCardKey
    if (targetKey) moveOrderKey(dragRef.current.key, targetKey, target ? event.clientY > target.getBoundingClientRect().top + target.getBoundingClientRect().height / 2 : false)
  }

  function handlePointerEnd(event: PointerEvent<HTMLButtonElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    setDraggingKey(null)
  }

  async function saveOrder() {
    setSavingOrder(true)
    setError('')
    try {
      const response = await axios.post('/api/dashboard-cards/reorder', { keys: orderedKeys })
      setOrderedKeys(response.data.keys as string[])
      setSavedOrderedKeys(response.data.keys as string[])
      setNotice('Dashboard card order saved.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSavingOrder(false)
    }
  }

  async function resetOrder() {
    setSavingOrder(true)
    setError('')
    try {
      const response = await axios.post('/api/dashboard-cards/reset')
      setOrderedKeys(response.data.keys as string[])
      setSavedOrderedKeys(response.data.keys as string[])
      setNotice('Default dashboard order restored.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSavingOrder(false)
    }
  }

  function startNew(template?: 'plex') {
    setError('')
    setNotice('')
    const plex = template ? cards.find((card) => card.name.toLowerCase() === 'plex') : undefined
    setDraft(plex ? { ...plex, iconFile: null, plexTemplate: true } : template ? {
      ...emptyDraft(), name: 'Plex', description: 'Open your local Plex Media Server', port: 32400,
      url: detectedLanIp ? `http://${detectedLanIp}:32400/web` : '',
      icon: 'IconDeviceTv', accentColor: '#E5A00D', availabilityIndicator: true, plexTemplate: true,
    } : emptyDraft())
  }

  function edit(card: ServiceCard) {
    setError('')
    setNotice('')
    setDraft({ ...card, iconFile: null, plexTemplate: card.name.toLowerCase() === 'plex' })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const data = new FormData()
      data.set('name', draft.name)
      data.set('description', draft.description)
      data.set('url', draft.url)
      data.set('port', draft.port === null ? '' : String(draft.port))
      data.set('icon', draft.icon)
      data.set('accentColor', draft.accentColor)
      data.set('openInNewTab', String(draft.openInNewTab))
      data.set('availabilityIndicator', String(draft.availabilityIndicator))
      if (draft.iconFile) data.set('iconFile', draft.iconFile)
      const response = draft.id
        ? await axios.put(`/api/custom-service-cards/${draft.id}`, data)
        : await axios.post('/api/custom-service-cards', data)
      const saved = response.data.card as ServiceCard
      setCards((current) => draft.id
        ? current.map((card) => card.id === saved.id ? saved : card)
        : [...current, saved].sort((a, b) => a.displayOrder - b.displayOrder))
      if (!draft.id) {
        setOrderedKeys((current) => current.includes(`custom:${saved.id}`) ? current : [...current, `custom:${saved.id}`])
        setSavedOrderedKeys((current) => current.includes(`custom:${saved.id}`) ? current : [...current, `custom:${saved.id}`])
      }
      setDraft(null)
      setNotice(`${saved.name} card saved.`)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  async function remove(card: ServiceCard) {
    if (!window.confirm(`Remove the ${card.name} dashboard card?`)) return
    setError('')
    try {
      await axios.delete(`/api/custom-service-cards/${card.id}`)
      setCards((current) => current.filter((item) => item.id !== card.id))
      setOrderedKeys((current) => current.filter((key) => key !== `custom:${card.id}`))
      setSavedOrderedKeys((current) => current.filter((key) => key !== `custom:${card.id}`))
      if (draft?.id === card.id) setDraft(null)
      setNotice(`${card.name} card removed.`)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => current ? { ...current, [key]: value } : current)
  }

  return (
    <SettingsLayout>
      <main className="w-full max-w-4xl space-y-6 p-6 text-text-primary">
        <header>
          <h1 className="text-2xl font-semibold">Custom Service Cards</h1>
          <p className="mt-2 text-sm text-text-secondary">Add links to applications and services on your device or local network. Card settings and optional icons are stored locally and work offline.</p>
        </header>

        {error && <p role="alert" className="rounded border border-red-500 bg-red-50 p-3 text-red-900">{error}</p>}
        {notice && <p role="status" className="rounded border border-green-600 bg-green-50 p-3 text-green-900">{notice}</p>}

        <section className="rounded border border-border-subtle bg-surface-primary p-4" aria-labelledby="reorder-dashboard-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 id="reorder-dashboard-heading" className="text-lg font-semibold">Reorder Dashboard Cards</h2><p className="text-sm text-text-secondary">Drag cards on desktop or touchscreen, or use the accessible up/down controls. Saved order is shared across browsers.{orderIsDirty && <span className="ml-1 font-semibold">Unsaved changes.</span>}</p></div>
            <div className="flex flex-wrap gap-2"><button type="button" disabled={savingOrder} onClick={() => void resetOrder()} className="rounded border border-border-subtle px-3 py-2 text-sm disabled:opacity-50">Reset to Default Order</button><button type="button" disabled={savingOrder} onClick={() => void saveOrder()} className="rounded bg-brand-primary px-3 py-2 text-sm font-semibold text-on-primary disabled:opacity-50">{savingOrder ? 'Saving…' : 'Save Order'}</button></div>
          </div>
          <ol className="mt-4 space-y-2" aria-label="Dashboard card order">
            {orderedCards.map((card, index) => <li key={card.key} data-dashboard-card-key={card.key} className={`flex min-w-0 flex-wrap items-center gap-3 rounded border border-border-subtle p-3 ${draggingKey === card.key ? 'opacity-60' : ''}`}>
              <button type="button" aria-label={`Drag ${card.name}`} title="Drag to reorder" onPointerDown={(event) => handlePointerDown(event, card.key)} onPointerMove={handlePointerMove} onPointerUp={handlePointerEnd} onPointerCancel={handlePointerEnd} className="touch-none cursor-grab rounded p-2 active:cursor-grabbing"><IconGripVertical className="size-5" /></button>
              <span className="w-7 text-center text-sm text-text-muted">{index + 1}</span>
              <div className="flex size-10 shrink-0 items-center justify-center rounded border" style={card.accentColor ? { borderColor: card.accentColor } : undefined}>{card.customIconUrl ? <img src={card.customIconUrl} alt="" className="size-7 object-contain" /> : <DynamicIcon icon={card.icon as never} className="!size-6" />}</div>
              <div className="min-w-0 flex-1"><p className="font-medium">{card.name}</p><p className="break-words text-xs text-text-secondary">{card.description}</p></div>
              <div className="flex shrink-0 gap-1"><button type="button" aria-label={`Move ${card.name} up`} disabled={index === 0 || savingOrder} onClick={() => index > 0 && moveOrderKey(card.key, orderedCards[index - 1].key)} className="rounded border border-border-subtle p-2 disabled:opacity-40"><span aria-hidden="true">↑</span></button><button type="button" aria-label={`Move ${card.name} down`} disabled={index === orderedCards.length - 1 || savingOrder} onClick={() => index < orderedCards.length - 1 && moveOrderKey(card.key, orderedCards[index + 1].key, true)} className="rounded border border-border-subtle p-2 disabled:opacity-40"><span aria-hidden="true">↓</span></button></div>
            </li>)}
          </ol>
        </section>

        <section className="rounded border border-border-subtle bg-surface-primary p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-semibold">Plex</h2><p className="text-sm text-text-secondary">Add a shortcut to an existing local Plex Media Server. Operation OFFGRID does not install or sign in to Plex.</p></div>
            <button type="button" onClick={() => startNew('plex')} className="rounded bg-brand-primary px-3 py-2 text-sm font-semibold text-on-primary hover:bg-btn-green-hover">
              <IconDeviceTv className="mr-2 inline size-4" />{cards.some((card) => card.name.toLowerCase() === 'plex') ? 'Edit Plex card' : 'Add Plex card'}
            </button>
          </div>
        </section>

        {draft && <form onSubmit={save} className="space-y-4 rounded border border-desert-green/40 bg-surface-primary p-4">
          <h2 className="text-lg font-semibold">{draft.id ? `Edit ${editing?.name || 'service'} card` : 'Add dashboard card'}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">Service name
              <input required maxLength={64} value={draft.name} onChange={(event) => update('name', event.target.value)} className="mt-1 w-full rounded border border-border-subtle bg-surface-secondary p-2" />
            </label>
            <label className="block text-sm">Port (optional)
              <input inputMode="numeric" pattern="[0-9]{1,5}" value={draft.port ?? ''} onChange={(event) => update('port', event.target.value ? Number(event.target.value) : null)} className="mt-1 w-full rounded border border-border-subtle bg-surface-secondary p-2" placeholder="32400" />
            </label>
          </div>
          <label className="block text-sm">Address
            <input required type="url" maxLength={2048} value={draft.url} onChange={(event) => update('url', event.target.value)} className="mt-1 w-full rounded border border-border-subtle bg-surface-secondary p-2" placeholder={draft.plexTemplate ? 'http://the_devices_lan_ip:32400/web' : 'http://192.168.1.20'} />
            <span className="mt-1 block text-xs text-text-secondary">Use an HTTP or HTTPS address, such as a local IP or hostname. Do not include a username, password, or fragment.</span>
          </label>
          <label className="block text-sm">Description
            <textarea maxLength={240} value={draft.description} onChange={(event) => update('description', event.target.value)} className="mt-1 w-full rounded border border-border-subtle bg-surface-secondary p-2" rows={2} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">Icon
              <select value={draft.icon} onChange={(event) => update('icon', event.target.value)} className="mt-1 w-full rounded border border-border-subtle bg-surface-secondary p-2">
                {ICON_OPTIONS.map((icon) => <option key={icon} value={icon}>{icon.replace(/^Icon/, '')}</option>)}
              </select>
            </label>
            <label className="block text-sm">Accent color
              <input type="color" value={draft.accentColor} onChange={(event) => update('accentColor', event.target.value.toUpperCase())} className="mt-1 block h-10 w-20 rounded border border-border-subtle bg-surface-secondary p-1" />
            </label>
          </div>
          <label className="block text-sm">Custom PNG icon (optional, up to 1 MiB, maximum 512×512)
            <input type="file" accept="image/png,.png" onChange={(event) => update('iconFile', event.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm" />
          </label>
          <div className="flex flex-col gap-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={draft.openInNewTab} onChange={(event) => update('openInNewTab', event.target.checked)} /> Open in a new browser tab</label>
            <label className="flex items-center gap-2"><input type="checkbox" disabled={draft.plexTemplate} checked={draft.availabilityIndicator} onChange={(event) => update('availabilityIndicator', event.target.checked)} /> Enable availability check for this card</label>
          </div>
          <p className="text-xs text-text-secondary">Plex reachability is checked when Command Center opens and cached for one minute. Use Check now on the Plex card to refresh immediately. It reuses the protected Operation OFFGRID `/identity` check without a Plex token; a reachable server is not a playback test. For other custom cards, enable the checkbox to show a browser-based check. Checks do not poll in the background.</p>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="rounded bg-brand-primary px-4 py-2 font-semibold text-on-primary disabled:opacity-50">{saving ? 'Saving…' : 'Save card'}</button>
            <button type="button" onClick={() => setDraft(null)} className="rounded border border-border-subtle px-4 py-2">Cancel</button>
          </div>
        </form>}

        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Custom dashboard cards</h2>
            <button type="button" onClick={() => startNew()} className="rounded border border-desert-green px-3 py-2 text-sm text-desert-green"><IconPlus className="mr-1 inline size-4" />Add custom card</button>
          </div>
          {cards.length === 0 && <p className="rounded border border-dashed border-border-subtle p-5 text-sm text-text-secondary">No custom cards yet. Add a service or configure your Plex shortcut.</p>}
          {cards.map((card) => <article key={card.id} className="flex flex-wrap items-center gap-3 rounded border border-border-subtle bg-surface-primary p-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded border-2" style={{ borderColor: card.accentColor }}>
              {card.customIconUrl ? <img src={card.customIconUrl} alt="" className="size-8 object-contain" /> : <DynamicIcon icon={card.icon as never} className="!size-7" />}
            </div>
            <div className="min-w-0 flex-1"><h3 className="font-semibold">{card.name}</h3><p className="truncate text-sm text-text-secondary">{card.description || card.url}</p><p className="truncate text-xs text-text-secondary">{card.url}</p></div>
            {card.openInNewTab && <span className="text-xs text-text-secondary"><IconExternalLink className="mr-1 inline size-3" />New tab</span>}
            <div className="flex gap-1">
              <button type="button" onClick={() => edit(card)} className="rounded border border-border-subtle px-3 py-2 text-sm">Edit</button>
              <button type="button" onClick={() => void remove(card)} aria-label={`Remove ${card.name}`} className="rounded border border-desert-red px-3 py-2 text-sm text-desert-red"><IconTrash className="size-4" /></button>
            </div>
          </article>)}
        </section>
      </main>
    </SettingsLayout>
  )
}
