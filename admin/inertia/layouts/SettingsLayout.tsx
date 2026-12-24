import {
  IconArrowBigUpLines,
  IconDatabaseExport,
  IconChartBar,
  IconDashboard,
  IconFolder,
  IconGavel,
  IconHeart,
  IconMapRoute,
  IconSettings,
  IconLayoutDashboard,
  IconTerminal2,
  IconWand,
  IconZoom,
  IconVersions,
} from '@tabler/icons-react'
import { usePage } from '@inertiajs/react'
import StyledSidebar from '~/components/StyledSidebar'
import { getServiceLink } from '~/lib/navigation'
import useServiceInstalledStatus from '~/hooks/useServiceInstalledStatus'
import { SERVICE_NAMES } from '../../constants/service_names'
import { IconWorld } from '@tabler/icons-react'

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const { aiAssistantName } = usePage<{ aiAssistantName: string }>().props
  const aiAssistantInstallStatus = useServiceInstalledStatus(SERVICE_NAMES.OLLAMA)

  const navigation = [
    ...(aiAssistantInstallStatus.isInstalled ? [{ name: aiAssistantName, href: '/settings/models', icon: IconWand, current: false }] : []),
    { name: 'Apps', href: '/settings/apps', icon: IconTerminal2, current: false },
    { name: 'Backup & Recovery', href: '/settings/backup-recovery', icon: IconDatabaseExport, current: false },
    { name: 'Storage', href: '/settings/storage', icon: IconFolder, current: false },
    { name: 'Translation', href: '/settings/translation', icon: IconWorld, current: false },
    { name: 'Service Cards', href: '/settings/service-cards', icon: IconLayoutDashboard, current: false },
    { name: 'Benchmark', href: '/settings/benchmark', icon: IconChartBar, current: false },
    { name: 'Content Explorer', href: '/settings/zim/remote-explorer', icon: IconZoom, current: false },
    { name: 'Content Manager', href: '/settings/zim', icon: IconFolder, current: false },
    { name: 'Maps Manager', href: '/settings/maps', icon: IconMapRoute, current: false },
    {
      name: 'Service Logs & Metrics',
      href: getServiceLink('9999'),
      icon: IconDashboard,
      current: false,
      target: '_blank',
    },
    {
      name: 'Application Updates',
      href: '/settings/application-updates',
      icon: IconVersions,
      current: false,
    },
    {
      name: 'Check for Updates',
      href: '/settings/update',
      icon: IconArrowBigUpLines,
      current: false,
    },
    { name: 'System', href: '/settings/system', icon: IconSettings, current: false },
    { name: 'Access', href: '/settings/access', icon: IconSettings, current: false },
    { name: 'Support the Project', href: '/settings/support', icon: IconHeart, current: false },
    { name: 'About & Legal', href: '/settings/legal', icon: IconGavel, current: false },
  ]

  return (
    <div className="settings-layout min-h-screen flex flex-row bg-surface-secondary/90">
      <StyledSidebar title="Settings" items={navigation} />
      <div className="settings-content min-w-0 flex-1 pt-14 xl:ml-72 xl:pt-0">{children}</div>
    </div>
  )
}
