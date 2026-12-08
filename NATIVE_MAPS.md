# Native offline maps

Open **Settings → Maps Manager** to download the base assets, choose a curated
region, queue a compatible PMTiles URL, or import a local archive up to 100 MiB.
Refresh collections explicitly to update the local catalog. Use a small region
first. If the device is offline during setup, import the official
`base-assets.tar.gz` bundle (up to 32 MiB) in Maps Manager. For larger archives copied with Termux, place a complete file in the
profile's `data/maps/pmtiles` directory and reload Maps Manager. Keep that
directory and the base assets under `data/maps` across source updates.

**Maps** uses MapLibre and PMTiles v3 MVT vector archives. The existing style
expects Protomaps layer names. The map opens near the first archive's center and
offers a region selector when several archives are installed. The viewer serves
its style, sprites, glyphs, JavaScript, CSS, and tiles locally. The same
Command Center authentication and configured LAN policy apply to the assets and
the PMTiles endpoints. Single byte ranges stream from disk. Missing, unsupported,
and structurally invalid archives are omitted from the map. The header check
bounds the archive's sections. It does not validate every individual tile.

The map supports browsing, zooming, panning, and local markers. Address search,
routing, and turn-by-turn navigation are outside the current implementation.
Map data and fonts retain their upstream licensing and attribution.
[PMTiles v3 specification](https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md) ·
[N.O.M.A.D. base assets](https://github.com/Crosstalk-Solutions/project-nomad-maps) ·
[Florence sample](https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles)
