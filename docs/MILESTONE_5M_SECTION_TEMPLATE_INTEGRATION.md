# Milestone 5M — Maps and Data Tools Section Template Integration

## Result

Maps and Data Tools now use the existing OFFGRID application shell, service heading, status badge, toolbar and empty-state components. Both share a small workspace container with a fullscreen control. The existing map styles and CyberChef 11.7.0 processing engine remain unchanged.

## Integration

- Maps uses the existing MapLibre workspace, archive selection, pins, navigation controls and local PMTiles endpoints. A container resize observer calls the existing map's resize method. The shared fullscreen control replaces the map-only fullscreen button. Map colors remain independent of the surrounding application theme.
- Data Tools opens the verified local CyberChef entry in a same-origin frame within the section shell. Its 5L stylesheet and theme synchronization remain in use. The entry point alone permits same-origin framing, with `SAMEORIGIN` and CSP `frame-ancestors 'self'`. Other CyberChef assets retain their prior framing policy. Installation and removal remain in Settings → Apps.
- The shared workspace requests native fullscreen and falls back to a fixed viewport layout when unavailable. The workspace and its children stay mounted during both transitions. Escape exits simulated mode, including when focus is inside CyberChef. Settings remain accessible in the workspace toolbar.
- The existing responsive section spacing and semantic tokens are reused. The chat entry is inline on these pages to keep it clear of map and editor controls. Narrow CyberChef panes retain the 5L stacked layout.

## Screenshots

Desktop Chrome on the deployed Moto server, at 1440 × 900.

| Section | Dark | Light |
| --- | --- | --- |
| Maps | ![Maps dark](images/milestone-5m/maps-dark.png) | ![Maps light](images/milestone-5m/maps-light.png) |
| Data Tools | ![Data Tools dark](images/milestone-5m/data-tools-dark.png) | ![Data Tools light](images/milestone-5m/data-tools-light.png) |

## Verification

- Typecheck and production build passed on macOS. Four focused workspace and existing system-interface unit tests passed. The isolated production run passed the migration and boot prerequisites and both CyberChef integration tests, including entry-point framing headers and installation behavior.
- Desktop Chrome displayed the existing map archive, exercised zoom and pan, and retained the same canvas through fullscreen entry and exit. Maps and Data Tools passed 390px, 768px and 1280px width checks without horizontal document overflow.
- Desktop CyberChef Base64 processing, theme synchronization and fullscreen retained the same frame, input, recipe and output. Observed HTTP requests for both sections stayed on the local server.
- The checksum-verified Termux deployment retained rollback backups and completed at `0d8e76aa2f2530e1a4ce3707d83a632b246d9028`. Application health and SQLite integrity passed.
- On Moto Chrome, the map rendered visibly and its zoom and fullscreen controls worked. A fresh cache-bypassed localhost session with Wi-Fi disabled and no active default network verified local map responses and fullscreen state, and CyberChef Base64 and fullscreen state. Only localhost HTTP requests were observed. Wi-Fi and mobile data were restored and airplane mode remained off. Temporary deployment files and the USB debugging forward were removed.

## Revisions and limitations

Implementation `5f0df40` and mobile chat placement correction `0d8e76a` are deployed. The first production-test attempt omitted the migration fixture; including the migration and boot prerequisites produced a passing run. Browser fullscreen availability varies by platform. The simulated mode preserves the mounted workspace but cannot hide browser chrome in a normal iOS tab. Physical iPhone acceptance was not performed. CyberChef retains its own internal responsive controls and scrolling within the frame.
