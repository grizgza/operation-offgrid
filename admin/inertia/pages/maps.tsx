import AppLayout from '~/layouts/AppLayout'
import { Head, Link } from '@inertiajs/react'
import { IconMap, IconSettings } from '@tabler/icons-react'
import MapComponent from '~/components/maps/MapComponent'
import ServicePageHeader from '~/components/ServicePageHeader'
import ServiceStatusBadge from '~/components/ServiceStatusBadge'
import ServiceEmptyState from '~/components/ServiceEmptyState'
import ServiceWorkspace from '~/components/ServiceWorkspace'
import type { MapArchive } from '../../types/maps'

export default function Maps(props: {
  maps: { baseAssetsExist: boolean; protomapsAssetsExist: boolean; regionFiles: MapArchive[] }
}) {
  const available = props.maps.regionFiles.length > 0
  const settings = <Link href="/settings/maps" className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border-default px-3 text-sm font-semibold text-text-primary hover:bg-interactive-hover"><IconSettings size={18} />Map settings</Link>

  return <AppLayout>
    <Head title="Maps" />
    <main className="offgrid-map-page service-page mx-auto flex w-full min-w-0 max-w-[1600px] flex-col gap-4 p-3 text-text-primary sm:p-5 lg:p-7">
      <ServicePageHeader title="Maps" eyebrow="Navigation" icon={<IconMap />} description="Explore locally stored maps and saved locations." actions={
        <ServiceStatusBadge tone={available ? 'success' : 'warning'}>{available ? `${props.maps.regionFiles.length} map archives` : 'No map archives'}</ServiceStatusBadge>
      } />
      {available ? <ServiceWorkspace label="Map workspace" controls={settings}>
        <MapComponent archives={props.maps.regionFiles} legacyAssetsExist={props.maps.baseAssetsExist} protomapsAssetsExist={props.maps.protomapsAssetsExist} />
      </ServiceWorkspace> : <ServiceEmptyState title="Map archive unavailable" icon={<IconMap />} action={settings}>
        Import or download a PMTiles archive in Map Settings to view a map.
      </ServiceEmptyState>}
    </main>
  </AppLayout>
}
