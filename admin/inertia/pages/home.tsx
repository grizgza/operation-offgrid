import {
  IconWifiOff,
  IconCheck,
} from '@tabler/icons-react'
import axios from 'axios'
import { Head, Link, router, usePage } from '@inertiajs/react'
import { useCallback, useEffect, useState } from 'react'
import AppLayout from '~/layouts/AppLayout'
import { getServiceLink } from '~/lib/navigation'
import { ServiceSlim } from '../../types/services'
import DynamicIcon, { DynamicIconName } from '~/components/DynamicIcon'
import { useUpdateAvailable } from '~/hooks/useUpdateAvailable'
import { useSystemSetting } from '~/hooks/useSystemSetting'
import Alert from '~/components/Alert'
import { SERVICE_NAMES } from '../../constants/service_names'
import { STATIC_DASHBOARD_CARDS } from '~/lib/dashboard_card_registry'
import DashboardServiceCard from '~/components/DashboardServiceCard'
import { getCachedPlexAvailability } from '~/lib/plex_availability'

interface DashboardItem {
  key: string
  label: string
  to: string
  target: string
  description: string
  icon: React.ReactNode
  installed: boolean
  displayOrder: number
  poweredBy: string | null
  accentColor?: string
  availabilityIndicator?: boolean
  customIconUrl?: string | null
  availabilityStatus?: string
  serviceStatus?: string
}

type CustomCard = {
  id: number
  name: string
  description: string
  url: string
  icon: string
  accentColor: string
  customIconUrl: string | null
  openInNewTab: boolean
  availabilityIndicator: boolean
  displayOrder: number
}

type AvailabilityResult = {
  status: 'checking' | 'online' | 'offline' | 'authentication_required' | 'error'
  message?: string
  address?: string
}

type PlexState = 'checking' | 'available' | 'unavailable' | 'unknown'

function plexState(result?: AvailabilityResult): PlexState {
  if (!result) return 'unknown'
  if (result.status === 'checking') return 'checking'
  return result.status === 'online' ? 'available' : 'unavailable'
}

const plexStateStyles: Record<PlexState, { label: string; dot: string }> = {
  checking: { label: 'Checking', dot: 'bg-text-muted' },
  available: { label: 'Available', dot: 'bg-state-success' },
  unavailable: { label: 'Unavailable', dot: 'bg-state-error/70' },
  unknown: { label: 'Unknown', dot: 'bg-text-muted' },
}

export default function Home(props: {
  system: {
    services: ServiceSlim[]
    customCards: CustomCard[]
    dashboardOrder: string[]
    translation?: { installed: boolean; available: boolean }
    notes?: { available: boolean; writable: boolean }
    kolibri?: { installed: boolean; running: boolean; healthy: boolean }
  }
}) {
  const items: DashboardItem[] = []
  const [availability, setAvailability] = useState<Record<number, AvailabilityResult>>({})
  const updateInfo = useUpdateAvailable();
  const { aiAssistantName } = usePage<{ aiAssistantName: string }>().props

  // Check if user has visited Easy Setup
  const { data: easySetupVisited } = useSystemSetting({
    key: 'ui.hasVisitedEasySetup'
  })
  const shouldHighlightEasySetup = easySetupVisited?.value ? String(easySetupVisited.value) !== 'true' : false

  // Add installed services (non-dependency services only)
  props.system.services
    .filter((service) => service.installed && service.ui_location)
    .forEach((service) => {
      items.push({
        key: `service:${service.service_name}`,
        // Inject custom AI Assistant name if this is the chat service
        label: service.service_name === SERVICE_NAMES.OLLAMA && aiAssistantName ? aiAssistantName : (service.friendly_name || service.service_name),
        to: service.ui_location ? getServiceLink(service.ui_location) : '#',
        target: '_blank',
        description:
          service.description ||
          `Access the ${service.friendly_name || service.service_name} application`,
        icon: service.icon ? (
          <DynamicIcon icon={service.icon as DynamicIconName} className="!size-7" />
        ) : (
          <IconWifiOff size={28} />
        ),
        installed: service.installed,
        displayOrder: service.display_order ?? 100,
        poweredBy: service.powered_by ?? null,
        serviceStatus: service.status ?? 'unknown',
      })
    })

  items.push(...STATIC_DASHBOARD_CARDS.map((card) => {
    const translatorMissing = card.key === 'system:translator' && (!props.system.translation?.installed || !props.system.translation.available)
    return {
      ...card,
      to: translatorMissing ? '/settings/translation' : card.to,
      description: translatorMissing ? 'Install the local engine and a language pack to begin translating.' : card.description,
      icon: <DynamicIcon icon={card.icon as DynamicIconName} className="!size-7" />,
      installed: true,
      poweredBy: null,
      availabilityStatus: card.key === 'system:education'
        ? props.system.kolibri?.healthy ? 'Operational' : props.system.kolibri?.installed ? 'Stopped' : 'Setup required'
        : card.key === 'system:notes'
        ? props.system.notes?.writable ? 'Storage ready' : props.system.notes?.available ? 'Read-only storage' : 'Storage unavailable'
        : card.key === 'system:translator'
          ? translatorMissing ? 'Setup required' : 'Offline engine ready'
        : undefined,
      serviceStatus: card.key === 'system:education'
        ? props.system.kolibri?.healthy ? 'running' : 'not-installed'
        : card.key === 'system:notes'
        ? props.system.notes?.writable ? 'ready' : props.system.notes?.available ? 'read-only' : 'storage-unavailable'
        : card.key === 'system:translator'
          ? translatorMissing ? 'setup-required' : 'available-offline'
          : undefined,
    }
  }))

  props.system.customCards.forEach((card) => items.push({
    key: `custom:${card.id}`,
    label: card.name,
    to: card.url,
    target: card.openInNewTab ? '_blank' : '',
    description: card.description,
    icon: card.customIconUrl ? (
      <img src={card.customIconUrl} alt="" className="size-12 object-contain" />
    ) : (
      <DynamicIcon icon={card.icon as DynamicIconName} className="!size-7" />
    ),
    installed: true,
    displayOrder: 60 + card.displayOrder,
    poweredBy: null,
    accentColor: card.accentColor,
    availabilityIndicator: card.availabilityIndicator,
    customIconUrl: card.customIconUrl,
  }))

  // Persisted server ordering is shared by all browsers; legacy order is only a fallback.
  const order = new Map(props.system.dashboardOrder.map((key, index) => [key, index]))
  items.sort((a, b) => (order.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.key) ?? Number.MAX_SAFE_INTEGER) || a.displayOrder - b.displayOrder)

  const checkAvailability = useCallback(async (card: CustomCard, force = false) => {
    setAvailability((current) => ({ ...current, [card.id]: { status: 'checking', address: card.url } }))
    if (card.name.trim().toLowerCase() === 'plex') {
      try {
        const result = await getCachedPlexAvailability(card.id, card.url, async () => {
          const response = await axios.post(`/api/custom-service-cards/${card.id}/check-availability`, undefined, { timeout: 3000 })
          return response.data.result as AvailabilityResult
        }, force)
        setAvailability((current) => ({ ...current, [card.id]: { ...result, address: card.url } }))
      } catch (error) {
        const message = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
          ? error.response.data.error
          : 'Operation OFFGRID could not check Plex. Confirm access and try again.'
        setAvailability((current) => ({ ...current, [card.id]: { status: 'error', message, address: card.url } }))
      }
      return
    }
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 3000)
    try {
      await fetch(card.url, {
        method: 'GET', mode: 'no-cors', credentials: 'omit', redirect: 'error',
        cache: 'no-store', signal: controller.signal,
      })
      setAvailability((current) => ({ ...current, [card.id]: { status: 'online', message: 'The browser reached this address.' } }))
    } catch {
      setAvailability((current) => ({ ...current, [card.id]: { status: 'offline', message: 'The browser could not reach this address.' } }))
    } finally {
      window.clearTimeout(timeout)
    }
  }, [])

  useEffect(() => {
    for (const card of props.system.customCards) {
      if (card.name.trim().toLowerCase() === 'plex') {
        void checkAvailability(card)
      }
    }
  }, [props.system.customCards, checkAvailability])

  return (
    <AppLayout>
      <Head title="Command Center" />
      {
        updateInfo?.updateAvailable && (
          <div className='flex justify-center items-center px-4 pt-4 w-full'>
            <Alert
              title="An Operation OFFGRID update is available."
              type="info-inverted"
              variant="solid"
              className="w-full"
              buttonProps={{
                variant: 'primary',
                children: 'Go to Settings',
                icon: 'IconSettings',
                onClick: () => router.visit('/settings/update'),
              }}
            />
          </div>
        )
      }
      <section className="mx-4 mt-4 rounded-card border border-border-subtle bg-surface-primary p-4 shadow-sm sm:mx-6 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold tracking-tight text-text-primary sm:text-3xl">Command Center</h1>
            <p className="mt-1 text-sm text-text-secondary">Digital Basecamp <span aria-hidden="true">·</span> <span className="font-medium text-text-accent">Always Operational.</span></p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-border-default bg-surface-card/90 px-3 py-1 text-sm text-text-secondary">{items.length} service shortcuts</span>
            <Link href="/settings/service-cards" className="inline-flex min-h-10 items-center rounded-control bg-brand-primary px-3 py-2 text-sm font-semibold text-on-primary transition-colors hover:bg-brand-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-page">
              Manage service cards
            </Link>
          </div>
        </div>
      </section>
      <div className="grid grid-cols-1 gap-4 px-4 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 2xl:grid-cols-4">
        {items.map((item) => {
          const cardId = item.key.startsWith('custom:') ? Number(item.key.slice(7)) : null
          const customCard = cardId === null ? null : props.system.customCards.find((card) => card.id === cardId)
          const savedAvailability = cardId === null ? undefined : availability[cardId]
          const liveAvailability = customCard && savedAvailability?.address !== customCard.url ? undefined : savedAvailability
          const reportedStatus = item.serviceStatus ?? liveAvailability?.status ?? (item.availabilityIndicator ? 'not-checked' : undefined)
          const note = item.availabilityStatus
          const isEasySetup = item.label === 'Easy Setup'
          return <div key={item.key} className="min-w-0">
            <DashboardServiceCard
              label={item.label}
              description={item.description}
              href={item.to}
              target={item.target}
              externalLink={item.key.startsWith('custom:')}
              icon={item.customIconUrl ? <img src={item.customIconUrl} alt="" className="size-8 object-contain" /> : item.icon}
              serviceStatus={reportedStatus}
              poweredBy={item.poweredBy}
              note={isEasySetup && shouldHighlightEasySetup ? 'Recommended first step' : note}
              customAccent={item.accentColor}
            >
            {customCard && (customCard.name.trim().toLowerCase() === 'plex' || customCard.availabilityIndicator) && <div className="flex min-h-11 items-center justify-between gap-2 rounded-b-card border-x border-b border-border-subtle bg-surface-secondary px-3 py-1.5">
              {customCard.name.trim().toLowerCase() === 'plex' ? <>
                <span className="inline-flex min-w-0 items-center gap-2 text-xs text-text-secondary" role="status" aria-live="polite">
                  <span aria-hidden="true" title="Reachability only; playback has not been verified." className={`size-2 shrink-0 rounded-full ${plexStateStyles[plexState(liveAvailability)].dot}`} />
                  <span>{plexStateStyles[plexState(liveAvailability)].label}</span>
                </span>
                <button type="button" onClick={() => void checkAvailability(customCard, true)}
                  disabled={liveAvailability?.status === 'checking'}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-control px-2 text-xs font-medium text-text-secondary hover:bg-interactive-hover hover:text-text-primary disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
                  <IconCheck className="size-3" /> Check now
                </button>
              </> : <button type="button" onClick={() => void checkAvailability(customCard)}
                disabled={availability[customCard.id]?.status === 'checking'}
                className="min-h-8 w-full rounded-control text-left text-sm font-medium text-text-secondary hover:text-text-primary disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
                <IconCheck className="mr-1 inline size-3" /> Check availability
              </button>}
            </div>}
            </DashboardServiceCard>
          </div>
        })}
      </div>
    </AppLayout>
  )
}
