# Milestone 5B.4B — Native OFFGRID File Manager

## Result

Implemented a native React/Inertia File Manager and a scoped AdonisJS API backed by the existing `StorageLocationsService`. The ordinary File Sharing dashboard destination now opens `/files`. Copyparty remains installed and its protected gateway is unchanged; the page provides an **Advanced File Manager** link to the existing Copyparty interface.

This is the macOS implementation and automated-verification closeout. Physical Android, removable-card, offline-device and LAN acceptance remain in Milestone 5B.4C; no Android deployment is claimed here.

## User-facing capabilities

- Browse the configured Books, Documents, Downloads, Music, Photos, ROMs, Software and Videos roots across internal/shared/removable storage. The server returns storage IDs and status, never filesystem paths. Volume capacity, availability and read-only state are shown.
- Folder navigation, breadcrumbs, back/forward, current-folder search, folders-first sorting by name/size/type/modified time, bounded pages, list/grid views, multi-selection, folder creation, rename, copy, move, individual download and confirmed permanent deletion.
- Multiple raw-stream uploads, drag-and-drop, browser-supported folder upload, per-file progress, cancellation, and retry from the beginning. Uploads are ordinary and non-resumable. Incomplete uploads use hidden exclusive temporary files and are removed on failure/cancellation.
- The responsive page uses the shared OFFGRID app shell and semantic components. The storage navigation collapses on narrow screens; list view may scroll inside its table on small viewports.

## Safety and storage behavior

- Every operation re-reads current configured storage assignments. Only the eight authorized category roots can be selected; unavailable assignments stay visible and return an unavailable response instead of falling back to internal storage.
- Relative paths and names are validated. Traversal, reserved upload temporary names, symbolic links and canonical paths outside the assigned category root are rejected. Downloads use no-follow file handles, attachment disposition, `nosniff`, private no-store caching and no inline rendering.
- Mutations use per-path in-process locks and repeat conflict checks before publication. Uploads are streamed with backpressure and bounded buffers. Cross-volume copies are copied through a hidden temporary destination and SHA-256 verified before publication; a cross-volume move removes the original only after verification.
- The existing authenticated route middleware, origin validation and CSRF protection apply. No Copyparty configuration, binary, service, proxy route, storage assignment, database schema, user file or new dependency was changed.

## Verification

On macOS:

- `npm run typecheck` — passed.
- `npm run build` — passed. Existing warnings remain for unresolved topographic SVG references and large Vite chunks.
- Focused Japa service tests — 5/5 passed: multi-megabyte upload and cross-volume copy/move integrity, traversal/symlink/unavailable-storage/delete confirmation, sorting/search/pagination, file/folder rename and cross-volume directory copy, and concurrent same-name upload conflict handling with temporary-file cleanup.
- Isolated production HTTP integration test — 1/1 passed. It starts the built app and Redis on loopback with disposable HOME/config/database/storage, verifies protected access and authenticated page/API use, reports a disconnected removable assignment without internal fallback, streams an 8 MiB upload and verifies its download SHA-256, cancels a partial upload and confirms cleanup, checks folder creation and conflict rejection, and blocks a symlink escape. Temporary test services and files are removed by the test.

The focused Adonis test runner and isolated production test required local listener permission; both listeners were restricted to loopback/test ports. This does not verify Android scoped-storage behavior, physical touchscreen layouts, offline radio operation or LAN access; those are acceptance items for 5B.4C.

## Deferred to 5B.4C

Deploy and verify the page on the Moto; confirm real internal/SD categories, large-file and interrupted transfers, offline use, LAN access policy, physical responsive behavior, unavailable-card recovery and persistence across a normal application restart. Copyparty remains available as the advanced interface and its existing integration is not replaced or modified.
