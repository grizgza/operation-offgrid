import {
  IconWifiOff,
  IconCheck,
  IconExternalLink,
} from '@tabler/icons-react'
import axios from 'axios'
import { Head, Link, router, usePage } from '@inertiajs/react'
import { useState } from 'react'
import AppLayout from '~/layouts/AppLayout'
import { getServiceLink } from '~/lib/navigation'
import { ServiceSlim } from '../../types/services'
import DynamicIcon, { DynamicIconName } from '~/components/DynamicIcon'
import { useUpdateAvailable } from '~/hooks/useUpdateAvailable'
import { useSystemSetting } from '~/hooks/useSystemSetting'
import Alert from '~/components/Alert'
import { SERVICE_NAMES } from '../../constants/service_names'
import { STATIC_DASHBOARD_CARDS } from '~/lib/dashboard_card_registry'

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
}

export default function Home(props: {
  system: {
    services: ServiceSlim[]
    customCards: CustomCard[]
    dashboardOrder: string[]
    translation?: { installed: boolean; available: boolean }
    notes?: { available: boolean; writable: boolean }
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
          <DynamicIcon icon={service.icon as DynamicIconName} className="!size-12" />
        ) : (
          <IconWifiOff size={48} />
        ),
        installed: service.installed,
        displayOrder: service.display_order ?? 100,
        poweredBy: service.powered_by ?? null,
      })
    })

  items.push(...STATIC_DASHBOARD_CARDS.map((card) => {
    const translatorMissing = card.key === 'system:translator' && (!props.system.translation?.installed || !props.system.translation.available)
    return {
      ...card,
      to: translatorMissing ? '/settings/translation' : card.to,
      description: translatorMissing ? 'Install the local engine and a language pack to begin translating.' : card.description,
      icon: <DynamicIcon icon={card.icon as DynamicIconName} className="!size-12" />,
      installed: true,
      poweredBy: null,
      availabilityStatus: card.key === 'system:notes'
        ? props.system.notes?.writable ? 'Storage ready' : props.system.notes?.available ? 'Read-only storage' : 'Storage unavailable'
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
      <DynamicIcon icon={card.icon as DynamicIconName} className="!size-12" />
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

  async function checkAvailability(card: CustomCard) {
    setAvailability((current) => ({ ...current, [card.id]: { status: 'checking' } }))
    if (card.name.trim().toLowerCase() === 'plex') {
      try {
        const response = await axios.post(`/api/custom-service-cards/${card.id}/check-availability`)
        setAvailability((current) => ({ ...current, [card.id]: response.data.result }))
      } catch (error) {
        const message = axios.isAxiosError(error) && typeof error.response?.data?.error === 'string'
          ? error.response.data.error
          : 'N.O.M.A.D. could not check Plex. Confirm access and try again.'
        setAvailability((current) => ({ ...current, [card.id]: { status: 'error', message } }))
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
  }

  return (
    <AppLayout>
      <Head title="Command Center" />
      <div className="flex justify-end px-4 pt-4">
        <Link href="/settings/service-cards" className="rounded bg-brand-primary px-3 py-2 text-sm font-semibold text-on-primary hover:bg-btn-green-hover">
          Manage service cards
        </Link>
      </div>
      {
        updateInfo?.updateAvailable && (
          <div className='flex justify-center items-center p-4 w-full'>
            <Alert
              title="An update is available for Project N.O.M.A.D.!"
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4">
        {items.map((item) => {
          const isEasySetup = item.label === 'Easy Setup'
          const shouldHighlight = isEasySetup && shouldHighlightEasySetup

          const tileContent = (
            <div className="relative rounded border-desert-green border-2 bg-brand-primary hover:bg-transparent hover:text-text-primary text-on-primary transition-colors shadow-sm h-48 flex flex-col items-center justify-center cursor-pointer text-center px-4"
              style={item.accentColor ? { borderColor: item.accentColor } : undefined}>
              {shouldHighlight && (
                <span className="absolute top-2 right-2 flex items-center justify-center">
                  <span
                    className="animate-ping absolute inline-flex w-16 h-6 rounded-full bg-desert-orange-light opacity-75"
                    style={{ animationDuration: '1.5s' }}
                  ></span>
                  <span className="relative inline-flex items-center rounded-full px-2.5 py-1 bg-action-orange text-xs font-semibold text-on-action shadow-sm">
                    Start here!
                  </span>
                </span>
              )}
              <div className="flex items-center justify-center mb-2">{item.icon}</div>
              <h3 className="font-bold text-2xl">{item.label}</h3>
              {item.target === '_blank' && <IconExternalLink aria-label="Opens in a new tab" className="absolute right-3 top-3 size-4 opacity-80" />}
              {item.poweredBy && <p className="text-sm opacity-80">Powered by {item.poweredBy}</p>}
              <p className="xl:text-lg mt-2">{item.description}</p>
              {item.availabilityStatus && <p className="mt-2 text-xs opacity-90" role="status">{item.availabilityStatus}</p>}
              {item.availabilityIndicator && <p className="mt-2 text-xs opacity-90" role="status">
                {availability[Number(item.key.slice(7))]?.status === 'checking' ? 'Checking availability…'
                  : availability[Number(item.key.slice(7))]?.status === 'online' ? 'Online'
                    : availability[Number(item.key.slice(7))]?.status === 'authentication_required' ? 'Authentication required'
                      : availability[Number(item.key.slice(7))]?.status === 'offline' ? 'Offline'
                        : availability[Number(item.key.slice(7))]?.status === 'error' ? 'Could not check' : 'Not checked'}
              </p>}
            </div>
          )

          const cardId = item.key.startsWith('custom:') ? Number(item.key.slice(7)) : null
          const customCard = cardId === null ? null : props.system.customCards.find((card) => card.id === cardId)
          return <div key={item.key}>
            {item.key.startsWith('custom:') ? (item.target === '_blank' ? (
              <a href={item.to} target="_blank" rel="noopener noreferrer">{tileContent}</a>
            ) : <a href={item.to}>{tileContent}</a>) : item.target === '_blank' ? (
              <a href={item.to} target="_blank" rel="noopener noreferrer">{tileContent}</a>
            ) : (
              <Link href={item.to}>{tileContent}</Link>
            )}
            {customCard?.availabilityIndicator && <div>
              <button type="button" onClick={() => void checkAvailability(customCard)}
                disabled={availability[customCard.id]?.status === 'checking'}
                className="mt-1 inline-flex items-center gap-1 text-xs text-text-secondary hover:text-text-primary disabled:opacity-50">
                <IconCheck className="size-3" /> Check availability
              </button>
              {availability[customCard.id]?.message && <p className="mt-1 max-w-sm break-words text-xs text-text-secondary" role="status">{availability[customCard.id]?.message}</p>}
            </div>}
          </div>
        })}
      </div>
    </AppLayout>
  )
}
