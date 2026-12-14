import MapsLayout from '~/layouts/MapsLayout'
import { Head, Link, router } from '@inertiajs/react'
import MapComponent from '~/components/maps/MapComponent'
import StyledButton from '~/components/StyledButton'
import { IconArrowLeft } from '@tabler/icons-react'
import type { MapArchive } from '../../types/maps'
import Alert from '~/components/Alert'

export default function Maps(props: {
  maps: { baseAssetsExist: boolean; protomapsAssetsExist: boolean; regionFiles: MapArchive[] }
}) {
  const alertMessage = props.maps.regionFiles.length === 0
    ? 'Import or download a PMTiles archive in Map Settings to view a map.'
    : null

  return (
    <MapsLayout>
      <Head title="Maps" />
      <div className="offgrid-map-page relative h-screen w-full min-w-0 overflow-hidden bg-page text-text-primary">
        {/* Nav and alerts are overlayed */}
        <div className="absolute left-0 right-0 top-0 z-50 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-primary/95 p-3 shadow-sm backdrop-blur-sm sm:p-4">
          <Link href="/home" className="flex items-center">
            <IconArrowLeft className="mr-2" size={24} />
            <p className="text-lg text-text-secondary">Back to Home</p>
          </Link>
          <Link href="/settings/maps" className="shrink-0">
            <StyledButton variant="primary" icon="IconSettings" size="sm">
              Manage Map Regions
            </StyledButton>
          </Link>
        </div>
        {alertMessage && (
          <div className="absolute top-20 left-4 right-4 z-50">
            <Alert
              title={alertMessage}
              type="warning"
              variant="solid"
              className="w-full"
              buttonProps={{
                variant: 'secondary',
                children: 'Go to Map Settings',
                icon: 'IconSettings',
                onClick: () => router.visit('/settings/maps'),
              }}
            />
          </div>
        )}
        <div className="absolute inset-0">
          {!alertMessage && (
            <MapComponent
              archives={props.maps.regionFiles}
              legacyAssetsExist={props.maps.baseAssetsExist}
              protomapsAssetsExist={props.maps.protomapsAssetsExist}
            />
          )}
        </div>
      </div>
    </MapsLayout>
  )
}
