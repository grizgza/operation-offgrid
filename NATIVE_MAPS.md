# Native offline maps

Open **Settings → Maps Manager** to download the base assets, choose a curated
region, queue a compatible PMTiles URL, or import a local archive up to 100 MiB.
Refresh collections explicitly to update the local catalog. Use a small region
first. If the device is offline during setup, import the official
`base-assets.tar.gz` bundle (up to 32 MiB) in Maps Manager. For larger archives copied with Termux, place a complete file in the
profile's `data/maps/pmtiles` directory and reload Maps Manager. Keep that
directory and the base assets under `data/maps` across source updates.

**Maps** uses MapLibre and PMTiles v3 MVT vector archives. The viewer selects
the legacy N.O.M.A.D. style or the upstream Protomaps v4 Light style from each
archive's schema. The region selector switches the style and tiles together.
The map starts within the selected archive's bounds and uses its zoom limits.
Archives with unrecognized layers or compression the viewer cannot decode
remain in Maps Manager with instructions for choosing a compatible archive.
Structurally valid archives remain available through the range endpoint.

Import the complete `base-assets.tar.gz` bundle before going offline. It
contains the four Noto Sans glyph sets and the Light sprites at both pixel
densities. Styles, glyphs, sprites, scripts, workers, CSS, and tiles load from
the Command Center. Its authentication and LAN policy also apply to map
requests. The pinned legacy Light layers are used with legacy tiles when the
installed bundle ships a v4 template.

The map supports browsing, zooming, panning, and local markers. Address search,
routing, and turn-by-turn navigation are outside the current implementation.
The map credits Protomaps and OpenStreetMap contributors. The Protomaps
basemap data is an OpenStreetMap Produced Work under the Open Database License.
The style and sprite notices accompany the
[legacy Light layers](admin/resources/native/maps/LICENSE.md), generated from
[the August 2024 upstream style](https://github.com/protomaps/basemaps/tree/217103cf64de3a4ca3405dbd6caee3c3222ee403/styles).
The installed Noto Sans glyphs retain the SIL Open Font License from the asset bundle.
[PMTiles v3 specification](https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md) ·
[N.O.M.A.D. base assets](https://github.com/Crosstalk-Solutions/project-nomad-maps) ·
[Florence sample](https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles)

Both Florence schemas were verified in physical Android Chrome with Wi-Fi and mobile data disabled. [Physical verification report](ANDROID_VERIFICATION_REPORT.md#milestone-3b-physical-android-verification)
