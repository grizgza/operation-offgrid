# Milestone 5D.2 — Translation Engine Integration and Language Pack Management

**Status:** Approved and complete. The macOS implementation and verification are recorded here; the physical Android deployment and device acceptance are recorded in [Milestone 5D.4](MILESTONE_5D4_TRANSLATION_ANDROID.md). Milestone 5D.3 is documented separately.

## Implementation

The translator uses Bergamot Translator WebAssembly 0.4.9, pinned to npm integrity `sha512-bNuuCwM/JnsIYQCKXcYKFT4Qc5vLMoB8Nbvz8ReIgs7xzebK8Sa+R8iEK8mLvNBe/WaZ6zrPaUQilLsRT/ea8Q==` and upstream git head `8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98`. Runtime JavaScript, worker scripts and WASM are bundled locally, verified by SHA-256, and installed into the selected **Translation Models** storage location. Engine license: MPL-2.0; the upstream license notice ships with the assets.

Translation runs in a browser worker using the pinned single-thread-compatible engine path. N.O.M.A.D. serves model assets from their configured volume and does not run a translation daemon. The translator page has a restrictive same-origin Content Security Policy; engine, model registry and packs are loaded through authenticated same-origin routes. The browser client rejects non-local model URLs. No CDN or external translation API is used. Model downloads are the only feature requiring network access; after installation, translation works offline.

Settings → Apps links to a translation manager with install, update, removal, version, storage and operation status. The dedicated page provides individual direction downloads, progress and cancellation, resumable retries for sources that honor Range requests, SHA-256/size validation, ZIP export/import, confirmed removal, and confirmed verified reinstallation. Failed or cancelled downloads remain in hidden staging files where safe to resume; verified replacements activate atomically and preserve the working copy if activation or database recording fails. Offline ZIP import is restricted to a 50 MiB package with the exact pinned manifest and three expected artifact names; archive paths, sizes and hashes are checked before activation.

Translation Models is a new independent category in centralized storage. It supports configured internal, shared and removable locations. The service checks writability and available capacity, retains records when a volume disconnects, and never redirects a write to another volume. The UI shows the volume, capacity, read-only/unavailable state and total recorded model footprint. Application databases and credentials remain in internal application storage. Models are served from their configured volume without copying into the application runtime.

The Offline Translator card participates in the shared dashboard ordering system. It links to management when the engine or packs are missing. The settings page and translator use the shared responsive layouts. Browser route requests remain authenticated and inherit the application's host, LAN, CSRF and session middleware.

## Engine and language packs

The engine bundle is **5,303,101 bytes (5.06 MiB)**. The six initially supported directional packs come from Mozilla Firefox Translations Remote Settings. Each artifact is pinned by URL, byte size and SHA-256 in `admin/resources/native/translation/official-pack-catalog.json`; model files are MPL-2.0. Install only the directions needed. One direction is about 35–36 MiB; all six directions total **221,576,992 bytes (211.2 MiB)**. Bidirectional English/Spanish, French or German needs both directions. No other language directions are offered until their sources and quality are reviewed.

| Direction | Pack size | Pack revision |
| --- | ---: | ---: |
| English → Spanish | 36,576,277 bytes | 2.1 |
| Spanish → English | 37,014,089 bytes | 2.0 |
| English → French | 36,749,127 bytes | 2.0 |
| French → English | 37,200,311 bytes | 2.0 |
| English → German | 36,719,532 bytes | 2.1 |
| German → English | 37,317,656 bytes | 2.0 |

Model downloads require a user action. The pinned catalog supplies the expected digest and size; a downloaded package is not activated until all artifacts pass verification. Mozilla attribution and license metadata are retained with exported packages. Upstream and model redistribution terms must be reviewed when adding or changing catalog entries.

## Verification performed

All tests below used an isolated macOS N.O.M.A.D. runtime and temporary database/storage under `/private/tmp`; no production application data, phone, ROMs, maps or other installed content were modified. One disposable service-level acceptance used official model artifacts downloaded and SHA-256-verified during this task, then removed all generated test data.

- The bundled engine installed into the configured storage category and persisted in SQLite. A tampered bundle update was rejected while the prior verified engine remained available.
- The integrated page installed Bergamot 0.4.9 and downloaded the verified English → Spanish pack (36,576,277 bytes) from the pinned Mozilla source into the selected temporary location.
- Actual integrated browser inference translated “The book is on the table.” to “El libro está sobre la mesa.” The result page reported local browser processing. Engine, worker, registry and model artifact requests used only same-origin N.O.M.A.D. routes. A separate cold local harness also completed the same translation with external requests blocked.
- The translator's local registry and pack routes returned correct metadata, MIME type and byte sizes. The pack route streams a file from the configured storage location; SHA-256 is checked before serving and by the browser when Web Crypto is available.
- An unavailable configured volume is retained as unavailable and writes fail with an actionable message rather than falling back to internal storage. A symlink escape is rejected. Invalid ZIP input is rejected.
- A one-off service-level acceptance using the exact verified English→Spanish artifacts imported the offline ZIP into a fresh configured location, exported it, removed it, re-imported the package on a second volume, and verified its persisted location. The same isolated acceptance installed and removed the engine. No model archive or fixture was committed.
- Automated cancellation/retry coverage aborts a language-pack operation, confirms the operation lock is released, then starts another attempt. The simulated retry failure is intentional; successful pack download is covered by the production browser installation above.
- Dashboard registration and settings navigation were checked in the production app. The manager rendered at 360px mobile and 1280px desktop; document width equaled the viewport at both sizes, without horizontal overflow. On desktop, sidebar and content occupied separate regions.
- `npm run typecheck`, `npm run build`, and the focused `native_translation.spec.ts` suite passed (7/7). The suite covers pinned engine installation/persistence, failed-update preservation, cancellation and retry state, disconnected-storage behavior, capacity preflight, path isolation and invalid package rejection.

The six language directions are catalogued, but this integration session only translated English → Spanish. Cancellation/retry state handling is automated; a browser-driven cancellation during a live Mozilla download was not performed. Resume is available only when the upstream source advertises byte ranges; the downloader restarts safely when it does not. No Android deployment or physical Android verification is claimed in 5D.2; the 5D.1 assessment contains the earlier prototype's separate Moto offline results.

## Limitations and follow-up

- Browser model memory is proportional to the selected direction; only requested models load on first use. This implementation does not load all installed packs together. The 5D.4 acceptance did not include a device-memory benchmark, so no physical translation-memory measurement is claimed.
- The browser import is deliberately capped at 50 MiB. JSZip stages the compressed ZIP in memory for central-directory validation, then streams individual artifacts to disk; this bounded import path should be revisited if larger packages are introduced.
- Automatic language detection is not part of the UI; users choose an installed direction. Translation quality was checked with one simple sentence on macOS, not a corpus or domain benchmark.
- Model updates are pinned catalog revisions. The manager exposes verified engine updates and a confirmed pack re-download/replacement flow; no upstream update is silently selected.
- Physical Android deployment and six-direction acceptance are complete in 5D.4. A device-memory benchmark remains unperformed and is not claimed.

## 5D.2 exit

Mac production build, typecheck, focused tests and a real integrated offline-capable browser translation passed. The integrated Android deployment and the physical verification now pass; the device results are detailed in [Milestone 5D.4](MILESTONE_5D4_TRANSLATION_ANDROID.md).
