import {
  IconBolt,
  IconHelp,
  IconMapRoute,
  IconPlus,
  IconSettings,
  IconWifiOff,
  IconCheck,
  IconExternalLink,
} from '@tabler/icons-react'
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

// Maps is a Core Capability (display_order: 4)
const MAPS_ITEM = {
  key: 'system:maps',
  label: 'Maps',
  to: '/maps',
  target: '',
  description: 'View offline maps',
  icon: <IconMapRoute size={48} />,
  installed: true,
  displayOrder: 4,
  poweredBy: null,
}

// System items shown after all apps
const SYSTEM_ITEMS = [
  {
    key: 'system:setup',
    label: 'Easy Setup',
    to: '/easy-setup',
    target: '',
    description:
      'Not sure where to start? Use the setup wizard to quickly configure your N.O.M.A.D.!',
    icon: <IconBolt size={48} />,
    installed: true,
    displayOrder: 50,
    poweredBy: null,
  },
  {
    key: 'system:apps',
    label: 'Install Apps',
    to: '/settings/apps',
    target: '',
    description: 'Not seeing your favorite app? Install it here!',
    icon: <IconPlus size={48} />,
    installed: true,
    displayOrder: 51,
    poweredBy: null,
  },
  {
    key: 'system:docs',
    label: 'Docs',
    to: '/docs/home',
    target: '',
    description: 'Read Project N.O.M.A.D. manuals and guides',
    icon: <IconHelp size={48} />,
    installed: true,
    displayOrder: 52,
    poweredBy: null,
  },
  {
    key: 'system:settings',
    label: 'Settings',
    to: '/settings/system',
    target: '',
    description: 'Configure your N.O.M.A.D. settings',
    icon: <IconSettings size={48} />,
    installed: true,
    displayOrder: 53,
    poweredBy: null,
  },
]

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

export default function Home(props: {
  system: {
    services: ServiceSlim[]
    customCards: CustomCard[]
  }
}) {
  const items: DashboardItem[] = []
  const [availability, setAvailability] = useState<Record<number, 'checking' | 'available' | 'unavailable'>>({})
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

  // Add Maps as a Core Capability
  items.push(MAPS_ITEM)

  // Add system items
  items.push(...SYSTEM_ITEMS)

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

  // Sort all items by display order
  items.sort((a, b) => a.displayOrder - b.displayOrder)

  async function checkAvailability(card: CustomCard) {
    setAvailability((current) => ({ ...current, [card.id]: 'checking' }))
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 3000)
    try {
      await fetch(card.url, {
        method: 'GET', mode: 'no-cors', credentials: 'omit', redirect: 'error',
        cache: 'no-store', signal: controller.signal,
      })
      setAvailability((current) => ({ ...current, [card.id]: 'available' }))
    } catch {
      setAvailability((current) => ({ ...current, [card.id]: 'unavailable' }))
    } finally {
      window.clearTimeout(timeout)
    }
  }

  return (
    <AppLayout>
      <Head title="Command Center" />
      <div className="flex justify-end px-4 pt-4">
        <Link href="/settings/service-cards" className="rounded bg-desert-green px-3 py-2 text-sm font-semibold text-white hover:bg-btn-green-hover">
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
            <div className="relative rounded border-desert-green border-2 bg-desert-green hover:bg-transparent hover:text-text-primary text-white transition-colors shadow-sm h-48 flex flex-col items-center justify-center cursor-pointer text-center px-4"
              style={item.accentColor ? { borderColor: item.accentColor } : undefined}>
              {shouldHighlight && (
                <span className="absolute top-2 right-2 flex items-center justify-center">
                  <span
                    className="animate-ping absolute inline-flex w-16 h-6 rounded-full bg-desert-orange-light opacity-75"
                    style={{ animationDuration: '1.5s' }}
                  ></span>
                  <span className="relative inline-flex items-center rounded-full px-2.5 py-1 bg-desert-orange-light text-xs font-semibold text-white shadow-sm">
                    Start here!
                  </span>
                </span>
              )}
              <div className="flex items-center justify-center mb-2">{item.icon}</div>
              <h3 className="font-bold text-2xl">{item.label}</h3>
              {item.target === '_blank' && <IconExternalLink aria-label="Opens in a new tab" className="absolute right-3 top-3 size-4 opacity-80" />}
              {item.poweredBy && <p className="text-sm opacity-80">Powered by {item.poweredBy}</p>}
              <p className="xl:text-lg mt-2">{item.description}</p>
              {item.availabilityIndicator && <p className="mt-2 text-xs opacity-90" role="status">
                {item.customIconUrl || item.key.startsWith('custom:')
                  ? (availability[Number(item.key.slice(7))] === 'checking' ? 'Checking availability…'
                    : availability[Number(item.key.slice(7))] === 'available' ? 'Available'
                      : availability[Number(item.key.slice(7))] === 'unavailable' ? 'No response' : 'Availability not checked')
                  : ''}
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
            {customCard?.availabilityIndicator && <button type="button" onClick={() => void checkAvailability(customCard)}
              disabled={availability[customCard.id] === 'checking'}
              className="mt-1 inline-flex items-center gap-1 text-xs text-text-secondary hover:text-text-primary disabled:opacity-50">
              <IconCheck className="size-3" /> Check availability
            </button>}
          </div>
        })}
      </div>
    </AppLayout>
  )
}
