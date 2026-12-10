# Milestone 5C.3 — Retro Gaming Library

**Status:** Implemented and verified on macOS. Physical Android deployment and broader 5C.5 service/WAN acceptance remain out of scope. Milestone 5C.4 has not started.

## Implementation

- The Retro Gaming dashboard card opens a responsive library with an artwork grid and compact list, console counts, All Games/Favorites/Recently Played, title search, alphabetical/recent sorting, storage filtering, details, favorite actions, Play, pagination, and manual rescan.
- Discovery uses the centralized ROM category assignments from 5B.3. Internal shared storage and configured Android/removable aliases appear together. Nested directories and common console folder names are recognized. If a filename is present on two volumes, the library shows both records with distinct volume labels and stable identifiers.
- A game identifier is SHA-256 of the stable storage location ID and normalized relative path. The scan does not hash ROM contents. It stores filename, readable title, console/core, file size/mtime, artwork relative path, favorite, recent timestamp, and availability in the existing internal `nomad.db` SQLite database.
- Directory walks skip symlinks. Scans update changed rows in batches, use directory metadata rather than reading ROM contents, cache for 30 seconds, and paginate results in pages of 48. A scan that cannot finish for a volume does not mark its unvisited records missing. A disconnected volume marks its records unavailable without deleting favorites/history; a later scan restores them when mounted again.
- Local artwork matches a sidecar with the ROM basename, `cover.*`, or an `artwork/<console>/`, `artwork/`, `covers/<console>/`, or `covers/` path in the same configured ROM root. Folder matching accepts common lowercase/uppercase console names. Images load lazily. Console-specific local CSS fallback covers work without bundled or downloaded artwork.
- The protected artwork route accepts only a stored game ID and validated image path under an available configured ROM root. ROM launch remains streamed from the original configured location through the existing protected range endpoint; no ROM or artwork files are copied. Launching updates recent history before redirecting to the separate player page.
- The player retains the explicit EmulatorJS **Start Game** interaction, its existing visible control layout, fresh launch tokens, local runtime/core assets, CSP, offline behavior, and convenient Return to Library link. All library JS/CSS, player assets, emulator cores, ROMs and covers are same-origin/local; no CDN request is added.

## Verification

| Check | Result |
| --- | --- |
| Production build and TypeScript typecheck | Pass. Existing Vite large-map-chunk advisory remains. |
| Focused and complete unit suites | Pass: 7 focused library tests and 27 total unit tests. |
| Production integration suite | Pass: 14/14, including authenticated library page/API, strict library CSP, CSRF-protected favorite/preferences/rescan, local player assets, artwork serving, range streaming, launch URLs, and filesystem boundary checks. The existing production suite runs as one integrated group, so its established cross-app integration cases also executed; no separate physical service smoke checks were performed. |
| Multiple locations and duplicate filenames | Pass in unit tests; location-specific IDs differ and the configured location label is included. |
| Scale, nested discovery, categories, search, sort, filter | Pass with 1,100 synthetic ROM files, 100-item test pages, nested folders, console counts and common console directory names. Alphabetical and most-recent ordering, adding and removing files followed by rescan, and location/console/search filters are covered. |
| Artwork and fallback | Pass for local WebP sidecar matching and secured artwork resolution; console-specific offline fallback layouts are covered by the local stylesheet test. |
| Favorites, recent history, preferences, disconnected/remounted storage | Pass across service instances sharing the same SQLite file; unavailable records retain metadata and return with the same ID after remount. |
| Direct launch and isolation | Pass: library records resolve to the original storage path; symlinked ROM entries and traversal are rejected. |
| Offline and responsive assets | Pass: page resources are local, the library client contains no external URLs, player dependencies stay same-origin, and the stylesheet has phone breakpoints verified by tests. No physical-device layout check was performed. |
| Physical Android and WAN-isolated LAN | Not run; deployment is deferred until review. WAN isolation remains a later 5C.5 acceptance gate. |

## Storage layout and limitations

Place user-supplied ROMs under a configured ROM category, preferably grouped by console (for example `ROMs/NES`, `ROMs/SNES`, `ROMs/Genesis`, `ROMs/GBA`). Put a cover beside its ROM using the same filename stem and PNG/JPEG/WebP extension, or use `artwork/<console>/<stem>.<ext>` (the `covers/` equivalent is accepted). The library displays a console-colored fallback if no local cover exists. Copyparty remains the browser file-management path.

The 5B.3 Android permission boundary remains unchanged: removable card access is through Termux-granted app-specific storage, not the card root. If that volume is disconnected or inaccessible, its prior game records are retained but not playable until storage returns. This milestone does not add online metadata scraping, bulk artwork import, cover resizing, save-state management, controller enhancements, or new emulator cores. Broader Kiwix/maps/CyberChef/Copyparty/AI regression checks remain deferred to 5J.
