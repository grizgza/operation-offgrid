import AppLayout from '~/layouts/AppLayout'
import { Head, Link } from '@inertiajs/react'
import { IconMap, IconSettings } from '@tabler/icons-react'
import MapComponent from '~/components/maps/MapComponent'
import ServicePageHeader from '~/components/ServicePageHeader'
import ServiceStatusBadge from '~/components/ServiceStatusBadge'
import ServiceEmptyState from '~/components/ServiceEmptyState'
import ServiceWorkspace from '~/components/ServiceWorkspace'
import type { MapArchive } from '../../types/maps'
import { useEffect, useRef, useState } from 'react'
import api from '~/lib/api'

export default function Maps(props: {
  maps: { baseAssetsExist: boolean; protomapsAssetsExist: boolean; regionFiles: MapArchive[] }
}) {
  const [archives, setArchives] = useState(props.maps.regionFiles)
  const currentArchives = useRef(props.maps.regionFiles)
  const [inventoryChanged, setInventoryChanged] = useState(false)
  useEffect(() => { currentArchives.current = props.maps.regionFiles; setArchives(props.maps.regionFiles) }, [props.maps.regionFiles])
  useEffect(() => {
    let active = true
    async function refresh() {
      try {
        const files = await api.listMapRegionFiles()
        if (!active || !Array.isArray(files)) return
        if (currentArchives.current.some((item) => !files.some((file) => file.name === item.name))) setInventoryChanged(true)
        currentArchives.current = files
        setArchives(files)
      } catch { /* Keep the current workspace if the inventory cannot be checked. */ }
    }
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('offgrid-map-inventory') : null
    if (channel) channel.onmessage = () => void refresh()
    window.addEventListener('focus', refresh)
    return () => { active = false; channel?.close(); window.removeEventListener('focus', refresh) }
  }, [])
  const available = archives.length > 0
  const settings = <Link href="/settings/maps" className="inline-flex min-h-10 items-center gap-2 rounded-control border border-border-default px-3 text-sm font-semibold text-text-primary hover:bg-interactive-hover"><IconSettings size={18} />Map settings</Link>

  return <AppLayout>
    <Head title="Maps" />
    <main className="offgrid-map-page service-page mx-auto flex w-full min-w-0 max-w-[1600px] flex-col gap-4 p-3 text-text-primary sm:p-5 lg:p-7">
      <ServicePageHeader title="Maps" eyebrow="Navigation" icon={<IconMap />} description="Explore locally stored maps and saved locations." actions={
        <ServiceStatusBadge tone={available ? 'success' : 'warning'}>{available ? `${archives.length} map archives` : 'No map archives'}</ServiceStatusBadge>
      } />
      {inventoryChanged && <p role="status" className="text-sm text-text-secondary">The map inventory changed. Select an available archive to continue.</p>}
      {available ? <ServiceWorkspace label="Map workspace" controls={settings}>
        <MapComponent archives={archives} legacyAssetsExist={props.maps.baseAssetsExist} protomapsAssetsExist={props.maps.protomapsAssetsExist} />
      </ServiceWorkspace> : <ServiceEmptyState title="Map archive unavailable" icon={<IconMap />} action={settings}>
        Import or download a PMTiles archive in Map Settings to view a map.
      </ServiceEmptyState>}
    </main>
  </AppLayout>
}
