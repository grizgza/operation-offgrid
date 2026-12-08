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
      <div className="relative w-full h-screen overflow-hidden">
        {/* Nav and alerts are overlayed */}
        <div className="absolute top-0 left-0 right-0 z-50 flex justify-between p-4 bg-surface-secondary backdrop-blur-sm shadow-sm">
          <Link href="/home" className="flex items-center">
            <IconArrowLeft className="mr-2" size={24} />
            <p className="text-lg text-text-secondary">Back to Home</p>
          </Link>
          <Link href="/settings/maps" className='mr-4'>
            <StyledButton variant="primary" icon="IconSettings">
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
