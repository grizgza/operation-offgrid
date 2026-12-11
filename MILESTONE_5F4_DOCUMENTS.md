# Milestone 5F.4 — Physical Android Deployment and Offline Document Reader Verification

**Baseline:** `c21c937` on `modernize-termux`
**Deployed source:** `9997309` (`fix: route PDF search through the viewer event bus`), including the PDF.js runtime asset packaging fix from `348d014`
**Status:** Targeted deployment and physical verification complete; remaining limits are listed below.

## Deployment and integrity

- Deployed to the Moto G Power (2026), Android 16 / ARM64, through the existing Termux update workflow. Existing Android-built dependencies were reused because manifests and lockfiles matched. No system packages were upgraded.
- The Android production build completed in 38.23 seconds. HTTP health returned `{"status":"ok"}`, the PDF.js core and worker returned HTTP 200, and the deployment check found one web-server process.
- The deployment's read-only `PRAGMA integrity_check` returned `ok`. After the physical tests, a guarded foreground Termux cleanup removed exactly the six task-generated fixture records and their reading state; it reported zero remaining 5F.4 fixture rows, `SQLite integrity: ok`, and healthy application status.
- The active profile remained `~/nomad-m2b`; the absent `~/nomad-m2b/verification.env` path was retained. The database, credentials, existing content, installed services and runtime profile were not replaced.
- Settings → Apps reported PDF.js 6.5.438 (10,701,318 bytes) and Foliate-js snapshot `f2752fb8754f` (191,903 bytes). The Books & Documents dashboard card was available and remained part of the saved global card order.

## Storage and library

- Settings reported removable volume `FF72-BBDE` as exFAT, mounted through Termux's app-specific external-storage alias, with 461.2 GiB total and 55.2 GiB available. Internal storage reported 68.2 GiB available.
- With temporary Books and Documents assignments to both internal storage and the SD card, the library discovered generated PDF and EPUB fixtures from both volumes, including same-named documents on different volumes. It showed separate storage labels and covers, and read each source from its original path. No documents were copied.
- Mac Chrome over the phone's LAN exercised search, format/storage filters, sorting, grid/list views, pagination and manual refresh. Android Chrome loaded the library and local covers with cache disabled. Disconnected-volume records were retained and labeled unavailable; their reading positions remained associated with the SD location.
- No physical SD eject was performed. The SD remained mounted; unavailable-volume behavior is covered by the focused automated service test rather than by removing the user's card.
- After testing, generated files and folders were removed from internal and SD test locations. The six exact task-created document rows and their reading state were deleted. Original assignments were restored and confirmed in Settings → Storage: Books and Documents use internal shared storage only; ROM, translation-model and other assignments retain their prior values. No task-prefixed files or ADB forwards remain.

## Android Chrome reader checks

All requests in the radio-off cold-cache session were served from the phone's localhost origin. Wi-Fi and mobile data were disabled, Chrome used a fresh incognito context with its cache disabled, and the app did not use external runtime resources or a service worker.

- **PDF.js:** Opened the SD-hosted three-page `Field Notes.pdf`; text search highlighted the requested phrase and page navigation reached page 2. The internal 103 MiB image-heavy PDF rendered three pages. Captured responses included `Accept-Ranges: bytes`, a `206` response for a 65,536-byte range and a 31,165-byte final range, confirming range delivery without sending the entire file in those requests. The reader entered and exited browser fullscreen through trusted device input; the control changed to “Exit Fullscreen,” and reader dimensions stayed within the viewport.
- **Foliate-js:** Opened the SD-hosted illustrated EPUB with chapter text and an embedded illustration visible. Chapter navigation, table of contents and reading progress worked. The reader's policy restricts scripts and external resource origins; the physical request capture showed only local N.O.M.A.D. resources.
- **Reading state:** PDF page/progress and EPUB CFI/progress were saved. Mac Chrome over LAN reopened the SD EPUB after a normal browser-initiated N.O.M.A.D. restart and showed its retained reading location. Internal PDF page state and SD storage association remained in the database.
- **Layout:** Android portrait width was 443 CSS pixels with no horizontal overflow. A physical landscape session measured 933×334 CSS pixels; reader width stayed within the viewport. Original auto-rotate settings were restored.

## Mac Chrome over LAN

Mac Chrome connected to `http://192.168.50.54:8080` and opened the library and both integrated readers. PDF.js search worked after the event-bus fix; the SD PDF loaded over the LAN route. The SD EPUB rendered locally and its progress persisted through restart. The document interface was checked at 360, 390, 768, 844, 1024, 1280 and 1920 CSS-pixel viewport widths; document width did not exceed the viewport. Desktop grid/list, filters, sort and cover rendering remained usable.

The LAN session used ordinary Wi-Fi and was not a router-level WAN-isolation test. WAN isolation remains deferred to Milestone 5J; no external runtime requests were observed in the cold-cache offline capture.

## Focused software verification

- `npm run build` — passed on macOS (existing large-chunk advisory only).
- `npm run typecheck` — passed.
- `npm run test -- --files=tests/unit/native_documents.spec.ts` — 6 passed. Coverage includes multi-root discovery, safe EPUB processing, symlink isolation, byte ranges, local asset/policy checks, pagination/filter/sort, unavailable-storage recovery and persisted reading state.
- Physical Android build and startup — passed using the current source and existing dependencies.
- Android SQLite integrity after fixture cleanup — `ok`; application health — `{"status":"ok"}`.

## Remaining limits

- A scanned PDF was present and indexed on Android but was not separately opened in the integrated Android reader during this milestone. Scanned-PDF rendering was verified in the earlier 5F.1 compatibility assessment; this report does not claim a new integrated Android scanned-PDF render.
- Fit-to-width/page, document-outline navigation, PDF text selection and Clear Progress were not each repeated as separate Android acceptance actions. This report claims only the physical actions described above.
- The removable volume was not physically disconnected and router-level WAN isolation was not attempted. Neither would require changing the primary router or disturbing user data.
- Fullscreen worked in Android Chrome through the browser Fullscreen API. The Mac Chrome automation surface did not grant fullscreen capability, so Mac fullscreen was not independently tested.

No source changes were needed during physical acceptance. Do not begin Milestone 5G until this report is reviewed.
