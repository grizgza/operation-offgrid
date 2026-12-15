import type { MapArchive } from '../../../types/maps'
import { Link } from '@inertiajs/react'
import Map, {
  NavigationControl,
  ScaleControl,
  Marker,
  Popup,
  MapProvider,
} from 'react-map-gl/maplibre'
import type { MapRef, MapLayerMouseEvent } from 'react-map-gl/maplibre'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Protocol } from 'pmtiles'
import { useEffect, useRef, useState, useCallback } from 'react'

import { useMapMarkers, PIN_COLORS } from '~/hooks/useMapMarkers'
import type { PinColorId } from '~/hooks/useMapMarkers'
import MarkerPin from './MarkerPin'
import MarkerPanel from './MarkerPanel'
import './maps.css'

maplibregl.setWorkerUrl(workerUrl)

type ScaleUnit = 'imperial' | 'metric'

export default function MapComponent({
  archives,
  legacyAssetsExist,
  protomapsAssetsExist,
}: {
  archives: MapArchive[]
  legacyAssetsExist: boolean
  protomapsAssetsExist: boolean
}) {
  const [selectedName, setSelectedName] = useState('')
  useEffect(() => {
    if (selectedName && !archives.some((item) => item.name === selectedName)) setSelectedName('')
  }, [archives, selectedName])
  function problem(archive: MapArchive) {
    if (archive.warning) return archive.warning
    const assetsExist = archive.schema === 'protomaps-v4' ? protomapsAssetsExist : legacyAssetsExist
    return assetsExist ? null : 'Import the complete base-assets.tar.gz bundle in Map Settings to view this region.'
  }
  const archive = archives.find((item) => item.name === selectedName)
    ?? archives.find((item) => !problem(item))
    ?? archives[0]
  if (!archive) return null
  const warning = problem(archive)

  return (
    <>
      {!warning && <ArchiveMap key={archive.name} archive={archive} />}
      <div className="absolute left-3 top-3 z-40 max-w-[min(24rem,calc(100vw-1.5rem))] sm:left-4">
        {archives.length > 1 && (
          <select
            aria-label="Go to map region"
            className="max-w-full rounded-control border border-border-default bg-surface-primary/95 p-2 text-text-primary shadow-panel backdrop-blur-sm"
            value={archive.name}
            onChange={(event) => setSelectedName(event.currentTarget.value)}
          >
            {archives.map((item) => <option key={item.name}>{item.name}</option>)}
          </select>
        )}
        {warning && (
          <div role="alert" className="mt-2 rounded-card border border-state-warning bg-state-warning-light p-3 text-text-primary shadow-panel">
            <p>{warning}</p>
            <Link href="/settings/maps" className="mt-2 inline-block underline">Open Map Settings</Link>
          </div>
        )}
      </div>
    </>
  )
}

function ArchiveMap({ archive }: { archive: MapArchive }) {
  const mapRef = useRef<MapRef>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new ResizeObserver(() => mapRef.current?.resize())
    observer.observe(container)
    return () => observer.disconnect()
  }, [])
  const { markers, addMarker, deleteMarker } = useMapMarkers()
  const [placingMarker, setPlacingMarker] = useState<{ lng: number; lat: number } | null>(null)
  const [markerName, setMarkerName] = useState('')
  const [markerColor, setMarkerColor] = useState<PinColorId>('orange')
  const [selectedMarkerId, setSelectedMarkerId] = useState<number | null>(null)
  const [scaleUnit, setScaleUnit] = useState<ScaleUnit>(
    () => (localStorage.getItem('nomad:map-scale-unit') as ScaleUnit) || 'metric'
  )

  const toggleScaleUnit = useCallback(() => {
    setScaleUnit((prev) => {
      const next = prev === 'metric' ? 'imperial' : 'metric'
      localStorage.setItem('nomad:map-scale-unit', next)
      return next
    })
  }, [])

  // Add the PMTiles protocol to maplibre-gl
  useEffect(() => {
    const protocol = new Protocol()
    maplibregl.addProtocol('pmtiles', protocol.tile)
    return () => {
      maplibregl.removeProtocol('pmtiles')
    }
  }, [])

  const handleMapClick = useCallback((e: MapLayerMouseEvent) => {
    setPlacingMarker({ lng: e.lngLat.lng, lat: e.lngLat.lat })
    setMarkerName('')
    setMarkerColor('orange')
    setSelectedMarkerId(null)
  }, [])

  const handleSaveMarker = useCallback(() => {
    if (placingMarker && markerName.trim()) {
      addMarker(markerName.trim(), placingMarker.lng, placingMarker.lat, markerColor)
      setPlacingMarker(null)
      setMarkerName('')
      setMarkerColor('orange')
    }
  }, [placingMarker, markerName, markerColor, addMarker])

  const handleFlyTo = useCallback((longitude: number, latitude: number) => {
    mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 12, duration: 1500 })
  }, [])

  const handleDeleteMarker = useCallback(
    (id: number) => {
      if (selectedMarkerId === id) setSelectedMarkerId(null)
      deleteMarker(id)
    },
    [selectedMarkerId, deleteMarker]
  )

  const selectedMarker = selectedMarkerId ? markers.find((m) => m.id === selectedMarkerId) : null
  const bounds = archive.bounds && maplibregl.LngLatBounds.convert(archive.bounds).adjustAntiMeridian()

  return (
    <MapProvider>
      <div ref={containerRef} className="relative h-full w-full">
      <Map
        ref={mapRef}
        className="offgrid-map"
        style={{
          width: '100%',
          height: '100%',
        }}
        mapStyle={`/api/maps/styles?${new URLSearchParams({ archive: archive.name })}`}
        mapLib={maplibregl}
        initialViewState={bounds ? {
          bounds,
          fitBoundsOptions: { padding: 40, maxZoom: archive.maxZoom },
        } : archive.center}
        minZoom={archive.minZoom}
        maxZoom={archive.maxZoom}
        onClick={handleMapClick}
      >
        <NavigationControl />
        <ScaleControl position="bottom-left" maxWidth={150} unit={scaleUnit} />
        <div style={{ position: 'absolute', bottom: '30px', left: '10px', zIndex: 2 }}>
          <div
            className="offgrid-map-scale-toggle"
          >
            <button
              onClick={() => { if (scaleUnit !== 'metric') toggleScaleUnit() }}
              className={scaleUnit === 'metric' ? 'is-selected' : ''}
              aria-pressed={scaleUnit === 'metric'}
            >
              Metric
            </button>
            <button
              onClick={() => { if (scaleUnit !== 'imperial') toggleScaleUnit() }}
              className={scaleUnit === 'imperial' ? 'is-selected' : ''}
              aria-pressed={scaleUnit === 'imperial'}
            >
              Imperial
            </button>
          </div>
        </div>

        {/* Existing markers */}
        {markers.map((marker) => (
          <Marker
            key={marker.id}
            longitude={marker.longitude}
            latitude={marker.latitude}
            anchor="bottom"
            onClick={(e) => {
              e.originalEvent.stopPropagation()
              setSelectedMarkerId(marker.id === selectedMarkerId ? null : marker.id)
              setPlacingMarker(null)
            }}
          >
            <MarkerPin
              color={PIN_COLORS.find((c) => c.id === marker.color)?.hex}
              active={marker.id === selectedMarkerId}
            />
          </Marker>
        ))}

        {/* Popup for selected marker */}
        {selectedMarker && (
          <Popup
            longitude={selectedMarker.longitude}
            latitude={selectedMarker.latitude}
            anchor="bottom"
            offset={[0, -36] as [number, number]}
            onClose={() => setSelectedMarkerId(null)}
            closeOnClick={false}
          >
            <div className="text-sm font-medium">{selectedMarker.name}</div>
          </Popup>
        )}

        {/* Popup for placing a new marker */}
        {placingMarker && (
          <Popup
            longitude={placingMarker.lng}
            latitude={placingMarker.lat}
            anchor="bottom"
            onClose={() => setPlacingMarker(null)}
            closeOnClick={false}
          >
            <div className="p-1">
              <input
                autoFocus
                type="text"
                placeholder="Name this location"
                value={markerName}
                onChange={(e) => setMarkerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveMarker()
                  if (e.key === 'Escape') setPlacingMarker(null)
                }}
                className="block w-full rounded-control border border-border-default bg-surface-primary px-2 py-1 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none"
              />
              <div className="mt-1.5 flex gap-1 items-center">
                {PIN_COLORS.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setMarkerColor(c.id)}
                    title={c.label}
                    className="rounded-full p-0.5 transition-transform"
                    style={{
                      outline: markerColor === c.id ? `2px solid ${c.hex}` : '2px solid transparent',
                      outlineOffset: '1px',
                    }}
                  >
                    <div
                      className="w-4 h-4 rounded-full"
                      style={{ backgroundColor: c.hex }}
                    />
                  </button>
                ))}
              </div>
              <div className="mt-1.5 flex gap-1.5 justify-end">
                <button
                  onClick={() => setPlacingMarker(null)}
                  className="rounded-control px-2 py-1 text-xs text-text-secondary transition-colors hover:bg-interactive-hover hover:text-text-primary"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveMarker}
                  disabled={!markerName.trim()}
                  className="rounded-control bg-brand-primary px-2.5 py-1 text-xs font-semibold text-on-primary transition-colors hover:bg-brand-primary-hover disabled:opacity-40"
                >
                  Save
                </button>
              </div>
            </div>
          </Popup>
        )}
      </Map>

      {/* Marker panel overlay */}
      <MarkerPanel
        markers={markers}
        onDelete={handleDeleteMarker}
        onFlyTo={handleFlyTo}
        onSelect={setSelectedMarkerId}
        selectedMarkerId={selectedMarkerId}
      />
      </div>
    </MapProvider>
  )
}
