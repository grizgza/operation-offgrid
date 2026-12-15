import { Head, router } from '@inertiajs/react'
import StyledTable from '~/components/StyledTable'
import SettingsLayout from '~/layouts/SettingsLayout'
import StyledButton from '~/components/StyledButton'
import { useModals } from '~/context/ModalContext'
import StyledModal from '~/components/StyledModal'
import type { MapArchive, MapSchema } from '../../../types/maps'
import { useNotifications } from '~/context/NotificationContext'
import { useState } from 'react'
import api from '~/lib/api'
import DownloadURLModal from '~/components/DownloadURLModal'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import useDownloads from '~/hooks/useDownloads'
import StyledSectionHeader from '~/components/StyledSectionHeader'
import CuratedCollectionCard from '~/components/CuratedCollectionCard'
import type { CollectionWithStatus } from '../../../types/collections'
import ActiveDownloads from '~/components/ActiveDownloads'
import Alert from '~/components/Alert'
import { formatBytes } from '~/lib/util'
import axios from 'axios'

const CURATED_COLLECTIONS_KEY = 'curated-map-collections'
const GLOBAL_MAP_INFO_KEY = 'global-map-info'
const mapSchemaLabels: Record<MapSchema, string> = {
  'nomad-legacy': 'Legacy N.O.M.A.D.',
  'protomaps-v4': 'Protomaps v4',
  unsupported: 'Unsupported',
}

function DeleteMapConfirmation({ name, onCancel, onDeleted }: { name: string; onCancel: () => void; onDeleted: () => void }) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  async function remove() {
    if (working) return
    setWorking(true)
    setError('')
    try {
      await api.deleteMapRegion(name)
      onDeleted()
    } catch (cause) {
      setError(axios.isAxiosError(cause) && typeof cause.response?.data?.message === 'string'
        ? cause.response.data.message
        : 'Could not delete this archive. Check the connection and map storage permissions, then try again.')
    } finally { setWorking(false) }
  }
  return <StyledModal title="Confirm Delete?" open onConfirm={() => void remove()}
    onCancel={onCancel} confirmText="Delete" cancelText="Cancel" confirmVariant="danger" confirmLoading={working}>
    <p className="text-text-secondary">Delete <strong className="break-words">{name}</strong>? This action cannot be undone.</p>
    {error && <p role="alert" className="mt-3 text-sm text-state-error">{error}</p>}
  </StyledModal>
}

export default function MapsManager(props: {
  maps: { baseAssetsExist: boolean; protomapsAssetsExist: boolean; regionFiles: MapArchive[]; capacity: { totalBytes: number; availableBytes: number } | null }
}) {
  const assetsNeedSetup = !props.maps.baseAssetsExist || !props.maps.protomapsAssetsExist
  const queryClient = useQueryClient()
  const { openModal, closeAllModals } = useModals()
  const { addNotification } = useNotifications()
  const [downloading, setDownloading] = useState(false)

  const { data: curatedCollections } = useQuery({
    queryKey: [CURATED_COLLECTIONS_KEY],
    queryFn: () => api.listCuratedMapCollections(),
    refetchOnWindowFocus: false,
  })

  const { invalidate: invalidateDownloads } = useDownloads({
    filetype: 'map',
    enabled: true,
  })

  const { data: globalMapInfo, refetch: loadGlobalMapInfo } = useQuery({
    queryKey: [GLOBAL_MAP_INFO_KEY],
    queryFn: () => api.getGlobalMapInfo(),
    refetchOnWindowFocus: false,
    enabled: false,
  })

  const importBaseAssets = useMutation({
    mutationFn: (file: File) => api.importBaseMapAssets(file),
    onSuccess: () => {
      router.reload()
      addNotification({ type: 'success', message: 'Base map assets installed.' })
    },
    onError: () => {
      addNotification({ type: 'error', message: 'Base map asset import failed.' })
    },
  })

  const importMap = useMutation({
    mutationFn: (file: File) => api.importMapArchive(file),
    onSuccess: () => {
      router.reload()
      addNotification({ type: 'success', message: 'Map archive imported.' })
    },
    onError: () => {
      addNotification({ type: 'error', message: 'Map import failed. Check the archive and available space.' })
    },
  })

  const downloadGlobalMap = useMutation({
    mutationFn: () => api.downloadGlobalMap(),
    onSuccess: () => {
      invalidateDownloads()
      addNotification({
        type: 'success',
        message: 'Global map download has been queued. This is a large file (~125 GB) and may take a while.',
      })
      closeAllModals()
    },
    onError: (error) => {
      console.error('Error downloading global map:', error)
      addNotification({
        type: 'error',
        message: 'Failed to start the global map download. Please try again.',
      })
    },
  })

  async function downloadBaseAssets() {
    try {
      setDownloading(true)

      const res = await api.downloadBaseMapAssets()
      if (!res) {
        throw new Error('An unknown error occurred while downloading base assets.')
      }

      if (res.success) {
        addNotification({
          type: 'success',
          message: 'Base map assets downloaded successfully.',
        })
        router.reload()
      }
    } catch (error) {
      console.error('Error downloading base assets:', error)
      addNotification({
        type: 'error',
        message: 'An error occurred while downloading the base map assets. Please try again.',
      })
    } finally {
      setDownloading(false)
    }
  }

  async function downloadCollection(record: CollectionWithStatus) {
    try {
      await api.downloadMapCollection(record.slug)
      invalidateDownloads()
      addNotification({
        type: 'success',
        message: `Download for collection "${record.name}" has been queued.`,
      })
    } catch (error) {
      console.error('Error downloading collection:', error)
    }
  }

  async function downloadCustomFile(url: string) {
    try {
      await api.downloadRemoteMapRegion(url)
      invalidateDownloads()
      addNotification({
        type: 'success',
        message: 'Download has been queued.',
      })
    } catch (error) {
      console.error('Error downloading custom file:', error)
    }
  }

  async function confirmDeleteFile(file: MapArchive) {
    openModal(
      <DeleteMapConfirmation name={file.name} onCancel={closeAllModals} onDeleted={() => {
          closeAllModals()
          addNotification({ type: 'success', message: `Deleted ${file.name}.` })
          if (typeof BroadcastChannel !== 'undefined') {
            const channel = new BroadcastChannel('offgrid-map-inventory')
            channel.postMessage('changed')
            channel.close()
          }
          router.reload({ only: ['maps'] })
        }} />,
      'confirm-delete-file-modal'
    )
  }

  async function confirmDownload(record: CollectionWithStatus) {
    const isCollection = 'resources' in record
    openModal(
      <StyledModal
        title="Confirm Download?"
        onConfirm={() => {
          if (isCollection) {
            if (record.all_installed) {
              addNotification({
                message: `All resources in the collection "${record.name}" have already been downloaded.`,
                type: 'info',
              })
              return
            }
            downloadCollection(record)
          }
          closeAllModals()
        }}
        onCancel={closeAllModals}
        open={true}
        confirmText="Download"
        cancelText="Cancel"
        confirmVariant="primary"
      >
        <p className="text-text-secondary">
          Are you sure you want to download <strong>{isCollection ? record.name : record}</strong>?
          It may take some time for it to be available depending on the file size and your internet
          connection.
        </p>
      </StyledModal>,
      'confirm-download-file-modal'
    )
  }

  async function confirmGlobalMapDownload() {
    if (!globalMapInfo) return
    openModal(
      <StyledModal
        title="Download Global Map?"
        onConfirm={() => downloadGlobalMap.mutate()}
        onCancel={closeAllModals}
        open={true}
        confirmText="Download"
        cancelText="Cancel"
        confirmVariant="primary"
        confirmLoading={downloadGlobalMap.isPending}
      >
        <p className="text-text-secondary">
          This will download the full Protomaps global map ({formatBytes(globalMapInfo.size, 1)}, build {globalMapInfo.date}).
          Covers the entire planet so you won't need individual region files.
          Make sure you have enough disk space.
        </p>
      </StyledModal>,
      'confirm-global-map-download-modal'
    )
  }

  async function openDownloadModal() {
    openModal(
      <DownloadURLModal
        title="Download Map File"
        suggestedURL="e.g. https://github.com/Crosstalk-Solutions/project-nomad-maps/raw/refs/heads/master/pmtiles/california.pmtiles"
        onCancel={() => closeAllModals()}
        onPreflightSuccess={async (url) => {
          await downloadCustomFile(url)
          closeAllModals()
        }}
      />,
      'download-map-file-modal'
    )
  }

  const refreshManifests = useMutation({
    mutationFn: () => api.refreshManifests(),
    onSuccess: () => {
      addNotification({
        message: 'Successfully refreshed map collections.',
        type: 'success',
      })
      queryClient.invalidateQueries({ queryKey: [CURATED_COLLECTIONS_KEY] })
    },
  })

  return (
    <SettingsLayout>
      <Head title="Maps Manager" />
      <div className="w-full">
        <main className="px-12 py-6">
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <h1 className="text-4xl font-semibold mb-2">Maps Manager</h1>
              <p className="text-text-muted">Manage your stored map files and explore new regions!</p>
            </div>
            <div className="flex space-x-4">

            </div>
          </div>
          {assetsNeedSetup && (
            <Alert
              title="Base map assets are incomplete. Download or import the full bundle to enable both map styles."
              type="warning"
              variant="solid"
              className="my-4"
              buttonProps={{
                variant: 'secondary',
                children: 'Download Base Assets',
                icon: 'IconDownload',
                loading: downloading,
                onClick: () => downloadBaseAssets(),
              }}
            />
          )}
          {assetsNeedSetup && (
            <label className="my-4 block text-text-secondary">
              Import a base-assets.tar.gz bundle (up to 32 MiB)
              <input
                type="file"
                accept=".gz"
                className="block max-w-full"
                disabled={importBaseAssets.isPending}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0]
                  if (file) importBaseAssets.mutate(file)
                  event.currentTarget.value = ''
                }}
              />
            </label>
          )}
          {!globalMapInfo && (
            <StyledButton onClick={() => void loadGlobalMapInfo()}>
              Check Global Map Download
            </StyledButton>
          )}
          {globalMapInfo && (
            <Alert
              title="Global Map Coverage Available"
              message={`Download a complete worldwide map from Protomaps (${formatBytes(globalMapInfo.size, 1)}, build ${globalMapInfo.date}). This is a large file but covers the entire planet — no individual region downloads needed.`}
              type="info-inverted"
              variant="bordered"
              className="mt-8"
              icon="IconWorld"
              buttonProps={{
                variant: 'primary',
                children: 'Download Global Map',
                icon: 'IconCloudDownload',
                loading: downloadGlobalMap.isPending,
                onClick: () => confirmGlobalMapDownload(),
              }}
            />
          )}
          <div className="mt-8 mb-6 flex items-center justify-between">
            <StyledSectionHeader title="Curated Map Regions" className="!mb-0" />
            <StyledButton
              onClick={() => refreshManifests.mutate()}
              disabled={refreshManifests.isPending}
              icon="IconRefresh"
            >
              Force Refresh Collections
            </StyledButton>
          </div>
          <div className="!mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {curatedCollections?.map((collection) => (
              <CuratedCollectionCard
                key={collection.slug}
                collection={collection}
                onClick={(collection) => confirmDownload(collection)}
              />
            ))}
            {curatedCollections && curatedCollections.length === 0 && (
              <p className="text-text-muted">No curated collections available.</p>
            )}
          </div>
          <div className="mt-12 mb-6 flex items-center justify-between">
            <StyledSectionHeader title="Stored Map Files" className="!mb-0" />
            <StyledButton
              variant="primary"
              onClick={openDownloadModal}
              loading={downloading}
              icon="IconCloudDownload"
            >
              Download a Custom Map File
            </StyledButton>
          </div>
          <label className="block text-text-secondary">
            Import a PMTiles archive (up to 100 MiB)
            <input
              type="file"
              accept=".pmtiles"
              className="block max-w-full"
              disabled={importMap.isPending}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                if (file) importMap.mutate(file)
                event.currentTarget.value = ''
              }}
            />
          </label>
          {props.maps.capacity && <p className="mt-2 text-sm text-text-secondary">
            Map storage available: {formatBytes(props.maps.capacity.availableBytes, 1)} of {formatBytes(props.maps.capacity.totalBytes, 1)}
          </p>}
          <StyledTable<MapArchive & { actions?: any }>
            className="font-semibold mt-4"
            rowLines={true}
            loading={false}
            compact
            columns={[
              { accessor: 'name', title: 'Name' },
              {
                accessor: 'schema',
                title: 'Schema',
                render: (record) => (
                  <>
                    {mapSchemaLabels[record.schema]}
                    {record.warning && <p className="mt-1 text-sm font-normal">{record.warning}</p>}
                  </>
                ),
              },
              {
                accessor: 'actions',
                title: 'Actions',
                render: (record) => (
                  <div className="flex space-x-2">
                    <StyledButton
                      variant="danger"
                      icon={'IconTrash'}
                      onClick={() => {
                        confirmDeleteFile(record)
                      }}
                    >
                      Delete
                    </StyledButton>
                  </div>
                ),
              },
            ]}
            data={props.maps.regionFiles || []}
          />
          <ActiveDownloads filetype="map" withHeader />
        </main>
      </div>
    </SettingsLayout>
  )
}
