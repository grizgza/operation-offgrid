import { useMemo, useState, type FormEvent } from 'react'
import axios from 'axios'
import { IconArrowDown, IconArrowUp, IconDeviceTv, IconExternalLink, IconLink, IconPlus, IconTrash } from '@tabler/icons-react'
import SettingsLayout from '~/layouts/SettingsLayout'
import DynamicIcon from '~/components/DynamicIcon'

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
    return 'Could not reach N.O.M.A.D. Check the connection and try again.'
  }
  return 'Could not save service cards. Check the values and try again.'
}

export default function ServiceCardsPage({ cards: initialCards, detectedLanIp }: { cards: ServiceCard[]; detectedLanIp: string | null }) {
  const [cards, setCards] = useState(initialCards)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const editing = useMemo(() => cards.find((card) => card.id === draft?.id), [cards, draft?.id])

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
      if (draft?.id === card.id) setDraft(null)
      setNotice(`${card.name} card removed.`)
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }

  async function move(index: number, offset: -1 | 1) {
    const next = [...cards]
    const destination = index + offset
    if (destination < 0 || destination >= next.length) return
    ;[next[index], next[destination]] = [next[destination], next[index]]
    setError('')
    try {
      const response = await axios.post('/api/custom-service-cards/reorder', { ids: next.map((card) => card.id) })
      setCards(response.data.cards as ServiceCard[])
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

        <section className="rounded border border-border-subtle bg-surface-primary p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-semibold">Plex</h2><p className="text-sm text-text-secondary">Add a shortcut to an existing local Plex Media Server. N.O.M.A.D. does not install or sign in to Plex.</p></div>
            <button type="button" onClick={() => startNew('plex')} className="rounded bg-desert-green px-3 py-2 text-sm font-semibold text-white hover:bg-btn-green-hover">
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
            <label className="flex items-center gap-2"><input type="checkbox" checked={draft.availabilityIndicator} onChange={(event) => update('availabilityIndicator', event.target.checked)} /> Show an on-demand availability check</label>
          </div>
          <p className="text-xs text-text-secondary">Availability is checked only when you press the card's Check button. The browser sends an unauthenticated request to the configured address; N.O.M.A.D. does not poll or fetch it from the server.</p>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="rounded bg-desert-green px-4 py-2 font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save card'}</button>
            <button type="button" onClick={() => setDraft(null)} className="rounded border border-border-subtle px-4 py-2">Cancel</button>
          </div>
        </form>}

        <section className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Dashboard cards</h2>
            <button type="button" onClick={() => startNew()} className="rounded border border-desert-green px-3 py-2 text-sm text-desert-green"><IconPlus className="mr-1 inline size-4" />Add custom card</button>
          </div>
          {cards.length === 0 && <p className="rounded border border-dashed border-border-subtle p-5 text-sm text-text-secondary">No custom cards yet. Add a service or configure your Plex shortcut.</p>}
          {cards.map((card, index) => <article key={card.id} className="flex flex-wrap items-center gap-3 rounded border border-border-subtle bg-surface-primary p-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded border-2" style={{ borderColor: card.accentColor }}>
              {card.customIconUrl ? <img src={card.customIconUrl} alt="" className="size-8 object-contain" /> : <DynamicIcon icon={card.icon as never} className="!size-7" />}
            </div>
            <div className="min-w-0 flex-1"><h3 className="font-semibold">{card.name}</h3><p className="truncate text-sm text-text-secondary">{card.description || card.url}</p><p className="truncate text-xs text-text-secondary">{card.url}</p></div>
            {card.openInNewTab && <span className="text-xs text-text-secondary"><IconExternalLink className="mr-1 inline size-3" />New tab</span>}
            <div className="flex gap-1">
              <button type="button" onClick={() => void move(index, -1)} disabled={index === 0} aria-label={`Move ${card.name} up`} className="rounded border border-border-subtle p-2 disabled:opacity-40"><IconArrowUp className="size-4" /></button>
              <button type="button" onClick={() => void move(index, 1)} disabled={index === cards.length - 1} aria-label={`Move ${card.name} down`} className="rounded border border-border-subtle p-2 disabled:opacity-40"><IconArrowDown className="size-4" /></button>
              <button type="button" onClick={() => edit(card)} className="rounded border border-border-subtle px-3 py-2 text-sm">Edit</button>
              <button type="button" onClick={() => void remove(card)} aria-label={`Remove ${card.name}`} className="rounded border border-desert-red px-3 py-2 text-sm text-desert-red"><IconTrash className="size-4" /></button>
            </div>
          </article>)}
        </section>
      </main>
    </SettingsLayout>
  )
}
