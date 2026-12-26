# Operation OFFGRID modernization plan

## v1.0.0 closeout

The planned development roadmap is implementation-complete and frozen.
Production deployment of `3a9bd83` passed at `430c83c`. Final physical
acceptance is conditional on the remaining owner-operated checks documented
in the [consolidated closeout](docs/OFFGRID_RELEASE_CLOSEOUT.md). Full offline
disaster recovery remains deferred to a genuinely isolated Android environment.
No additional development milestone is planned.

The roadmap records below are historical acceptance evidence. They do not
authorize deployment, restart, restoration, rollback or cleanup.

## Release closeout

The planned development roadmap is implementation-complete and the feature
freeze remains in force. Milestone 8 is accepted as CONDITIONAL PASS at
`3a9bd83`. Production remains `a35452f` and the approved migration candidate
remains `39032f8`. The final release is separately packaged from `a48a287`.
Production migration remains NO-GO pending the protection, trust, verification
and authorization gates in the [consolidated release closeout](docs/OFFGRID_RELEASE_CLOSEOUT.md).

Audit date: 2026-12-08. Fork baseline: `d64f511`. Scope: Milestone 1. Implementation begins after approval.

## Milestone 5L — Data Tools visual integration

Complete. The consolidated 5L.1–5L.3 scope delivers local OFFGRID styling and theme synchronization for the existing CyberChef workspace, with focused desktop and Moto offline verification. See the [5L report](docs/MILESTONE_5L_DATA_TOOLS_VISUAL_INTEGRATION.md).

## Milestone 5M — Maps and Data Tools section templates

Complete. Maps and Data Tools now use shared OFFGRID section components and state-preserving fullscreen workspaces. Desktop and Moto offline checks passed. See the [5M report](docs/MILESTONE_5M_SECTION_TEMPLATE_INTEGRATION.md).

## Current execution status — 2026-12-23

The selected candidate `39032f8` passed the isolated Moto source-to-managed migration rehearsal, including paired checkpoint creation, persistent-state comparison, one managed restart, browser display and clean managed stop. Current candidate recovery readiness remains conditional on the validated pair and the unchanged physically tested restore implementation. Production remains on `a35452f`; no production migration was run. The source-side read-only trust/path validator is implemented and its focused suite passed 9/9, but no production key exists or is installed, and the validator is not integrated into the browser activation path. The external 5TB encrypted vault is unmounted, so the independent backup copy and private-key custody are pending. Exact approved cleanup partially progressed: the first root is partially removed and now lacks its isolated identity marker; the renewed attempt refused before further changes, while the second root remains untouched. Current Moto internal shared storage reports 10 GiB available (`df`; Termux home calculation 9.67 GiB), below the 20 GiB warning and around the 10 GiB large-operation threshold. Candidate runtime and prior recovery roots remain protected. The five-milestone final roadmap below remains active; detailed outcome is in the [6B Final preflight](docs/MILESTONE_6B5B0_FINAL_MIGRATION_PREFLIGHT.md).

## Final roadmap — five consolidated milestones

Routine work stays in internal task checklists. Keep one consolidated acceptance report for each major milestone. Reuse valid prior evidence, preserve the feature freeze, and test only changed functionality and open requirements.

### 1. 6B Final — Production Migration

**Status: in progress; production migration NO-GO.** Candidate `39032f83a24bffdc21ccaec3dfd79b0011860a84` and its package remain unchanged and hash-valid. The source-to-candidate physical rehearsal and candidate recovery evidence are accepted without repetition. The read-only source trust/path validator has 9/9 focused tests; this does not yet integrate trust into the browser activation flow. The exact approved cleanup encountered read-only `legacy-source/admin` directories: one root is partially removed and one remains; automatic review blocked a retry, so renewed authorization is required before any further removal. The external encrypted vault is unmounted; no production key was generated or installed. The verified microSD backup remains `/storage/FF72-BBDE/OFFGRID-Backups/offgrid-state-6407349042dbf853bea0139dac117431.ogb` (56,915,659 bytes, SHA-256 `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`). Current Moto shared internal available storage is 10 GiB (`df`) / 9.67 GiB in Termux, close to the 10 GiB limit. Next gates are renewed direction on cleanup, vault availability and independent backup copy, production signing custody/trust installation approval, production updater integration/revalidation, and final production preflight/authorization. See the [6B Final preflight](docs/MILESTONE_6B5B0_FINAL_MIGRATION_PREFLIGHT.md).

Cleanup update: after the earlier read-only-directory failure, the renewed retry stopped before further mutation because the first root no longer contained `.offgrid-isolated-test.json`. That root is now markerless and partially removed; the second exact root was not touched by the retry. Owner direction is required before either is acted on again. Latest evidence is in the [6B Final preflight](docs/MILESTONE_6B5B0_FINAL_MIGRATION_PREFLIGHT.md).

Latest continuation: the owner subsequently authorized removal of only the intact second root, which was removed after identity and dependency checks. The markerless first root remains untouched. Temporary owner write/search was applied to 4,234 directories inside the removed second root, which exceeded the no-broad-permission instruction and is disclosed. The source-side validator passed tests but has no production activation path; the browser updater remains isolated-only. Moto available storage is now 12 GiB shared / 11.5 GiB Termux. Production remains NO-GO; see the linked 6B Final report.

**Latest 6B Final status (supersedes earlier summaries above):** The separate local Termux migration driver is implemented, with 6/6 focused disposable tests passing; trust validation remains 9/9. It pins the approved source/candidate pair and gates signed package validation, target binding, paired checkpoints, transaction state and managed activation. It has not been copied to or run on the Moto. Browser activation remains disabled. The encrypted vault is unavailable; production signing/trust and the independent backup copy are pending. Current ADB storage measurement was blocked by sandbox permissions, so the prior 11.5 GiB Termux reading is stale. Production remains **NO-GO** pending vault-dependent work, live preflight and separate migration authorization. Full details: [6B Final report](docs/MILESTONE_6B5B0_FINAL_MIGRATION_PREFLIGHT.md).

### 2. 6C Final — Browser-Based Backup Management

**Status: CONDITIONAL PASS for local implementation; Android and complete service capture remain open.** Settings now provides encrypted core backup creation, authorized destinations, operation history, import, authentication, export and read-only compatibility planning. Browser restoration and migration remain disabled. Kolibri and Redis require the existing managed quiescence procedure for complete coverage; browser creation reports partial coverage. See the [6C Final report](docs/MILESTONE_6C_FINAL_BROWSER_BACKUP_MANAGEMENT.md).

### 3. 6D — Complete Disaster Recovery

**Status: PARTIAL.** The source-matched package, signed Termux closure and public service artifacts are locally verified. Physical offline compatibility, independently encrypted backup copying and separately approved synthetic restoration remain open. See the [6D report](docs/MILESTONE_6D_COMPLETE_DISASTER_RECOVERY.md).

### 4. 7 — Operational Reliability

**Status: PARTIAL, isolated development.** Runtime guards, native diagnostics, bounded core and Kolibri recovery, and persistent revocable sessions passed focused local checks. Physical Android boot, battery, network, removable-storage and low-storage checks remain open. Use the consolidated [Milestone 7 checklist](docs/MILESTONE_7_OPERATIONAL_RELIABILITY.md). Preserve the feature freeze and defer the full 6D recovery exercise until a genuinely isolated Android environment is available.

### 5. 8 — Final Release

**Status: deferred.** Complete consolidated cross-platform functional, offline/LAN, security, storage and recovery acceptance; resolve or explicitly accept residual known issues; verify the versioned Android distribution and signing/recovery instructions; update user/admin documentation; and prepare a final release and support handoff. Preserve all earlier evidence and publish one consolidated Milestone 8 acceptance/release report.

Historical 6B, 6C and 6D records below and in `docs/` remain unchanged evidence. They are not separate future roadmap milestones. No work in this roadmap authorizes production migration, rollback, restore, destructive cleanup, or external-content changes.

## Milestone 6.0 — Storage footprint audit

Complete. The read-only Moto inventory measured internal capacity, removable SD, Termux production/runtime trees, major offline content, backups, source-release accumulation and local checkout assets. The SD is 89% used, largely by Music; internal has 52.46 GiB free. The 10.19 GiB production runtime home includes 3.94 GiB retained backups and 5.37 GiB application data. Clean-install and peak-update figures remain planning estimates pending isolated measurement in Milestone 6A. No cleanup, deployment, package changes, content migration or service restart occurred. See [the storage footprint report](docs/OFFGRID_STORAGE_FOOTPRINT_REPORT.md).

Milestone 5O — Easy Setup Modernization (`16af862`) is included in the Moto release `f5137e5`. It adds editable Core, Essential, Digital Basecamp, Expedition and Custom profiles; native service state; catalog-backed content choices; unified physical storage information and confirmed assignment changes; and truthful progress/error handling through existing APIs. Four focused tests, typecheck and production build passed at implementation. Production provisioning acceptance remains open; see the [5O report](docs/MILESTONE_5O_EASY_SETUP_MODERNIZATION.md) and [5J.2 acceptance](docs/MILESTONE_5J2_FUNCTIONAL_ACCEPTANCE.md). Keep AI acceptance consolidated and deferred; do not start another AI optimization effort.

## Milestone 6.0A.4 — Production installer and runtime integration

Complete as an isolated physical Moto prototype. The Android ARM64 prebuilt installer now installs immutable revision directories behind an active `current` selector, creates persistent runtime configuration/data/log paths, migrates and seeds only a fresh runtime, and starts the application through the native Termux supervisor. Runtime discovery fails closed when configuration or database paths are missing. Start/stop/restart, SQLite integrity, native module loading, File Manager and Command Center delivery, and a radio-off startup/restart passed on the final package revision `75aac4c`. The production installation remains `d29d3cb`; no active release or user data was changed. Source-based install remains the development/recovery path. The automated update/rollback system is deferred to Milestone 6B. See the [6.0A.4 report](docs/MILESTONE_6_0A4_PRODUCTION_INSTALLER_INTEGRATION.md).

## Historical 6B.5A and migration design evidence

6B.5A is **CONDITIONAL PASS** for the read-only production inventory and disposable fixtures. It confirmed the source-based runtime root and identified production migration gates; the planner does not mutate state. The selected candidate and physical rehearsal are recorded in the 6B Final section above and in [6B.5A](docs/MILESTONE_6B5A_PRODUCTION_COMPATIBILITY.md), [6B.5B.1](docs/MILESTONE_6B5B1_PRODUCTION_RELEASE_CANDIDATE.md), [6B.5B.2](docs/MILESTONE_6B5B2_PHYSICAL_MIGRATION_REHEARSAL.md), and [update design](docs/OFFGRID_UPDATE_AND_MIGRATION_DESIGN.md). Historical reports remain unchanged.

Milestone 5A is implemented, tested on macOS, and deployed to the Moto G Power (2026). Service Cards now checks Plex reachability through its saved local `/identity` endpoint and stores a unified order for all installed services, built-in destinations and custom cards in SQLite. Mixed ordering persisted across refresh and browser-initiated restart, and default ordering was restored. The Android build, additive migration, startup, health and feature routes passed; profile, credentials, SQLite integrity, storage assignments and installed content were preserved. See [Milestone 5A verification](MILESTONE_5A_SERVICE_CARDS.md).

Milestone 5B.1 Copyparty compatibility assessment is complete on the physical Moto G Power (2026). Copyparty v1.20.29 ran under the existing Termux Python 3.14 ARM64 runtime, served an isolated disposable volume on loopback, and passed HTTP upload/download, range, media fixture, basic UI file/folder operations and symlink-boundary checks. The temporary listener, port forward, and test directory were removed. See [Milestone 5B.1 assessment](MILESTONE_5B1_FILE_SHARING_ASSESSMENT.md).

Milestone 5B.2 native Copyparty integration is complete on macOS and physical Android. Commits `23080bd`, `23000c1` and `6406b37` bundle the hash-pinned portable SFX, reuse Termux Python, manage service lifecycle through the native adapter, provide a dedicated shared storage root, and proxy the upstream UI through the protected Command Center gateway with streaming transfers. The up2k body-consumption regression is fixed. Mac build, typecheck, 16 unit tests and 13 production tests passed. The Android test fixture dynamically isolates web, Redis and Copyparty ports and tests authenticated API access from its LAN interface; the complete suite passed 13/13 in a clean temporary environment. The six earlier failures came from the suite inheriting live Termux paths, selecting the installed llama-server, and colliding with the production Copyparty port; assertions were retained. Physical browser upload acceptance was completed by the user. Service controls, restart persistence, live LAN refusal/restoration, offline up2k transfers, SQLite integrity, process counts, Kiwix, both map schemas, CyberChef and native AI chat passed. The final device configuration is LAN enabled/authentication disabled with Wi-Fi and mobile data enabled. Milestone 5B.3 now provides scoped removable SD storage; advanced media playback/transcoding remain future work. See [Milestone 5B.2 verification](MILESTONE_5B2_FILE_SHARING.md).

Milestone 5C.1 assessment is approved and complete; see [MILESTONE_5C1_EMULATORJS.md](MILESTONE_5C1_EMULATORJS.md). Offline Android NES playback and Mac empty-cache/external-request-blocked NES, Genesis and GBA launches passed. The pinned release catalog contains only the `snes9x` SNES core; the tested homebrew ROM remained black, and SNES gameplay is not claimed. WAN-isolated LAN verification was assigned to 5C.5 and is now deferred by the user.

Milestone 5B.3 External SD Card and Multi-Storage Support is complete. The Moto's removable exFAT volume at `/storage/FF72-BBDE` is available to Termux through its app-specific external alias (461.2 GiB total; about 55.6 GiB free). Settings assigns ROMs independently to internal and removable storage; Copyparty exposes only the configured SD category, and EmulatorJS reads and range-streams the original SD ROM without copying it. A 64 MiB gateway transfer matched SHA-256, offline Android gameplay from the SD ROM passed, and a browser-initiated restart retained the setting and service. Mac build/typecheck and focused storage, Copyparty and EmulatorJS tests passed. Physical reboot/eject tests remain deferred; details are in [MILESTONE_5B3_STORAGE.md](MILESTONE_5B3_STORAGE.md).

Milestones 5B.4A and 5B.4B are complete, and the focused 5B.4C.1 navigation and microSD correction has been deployed to the Moto. The native React/Inertia interface and scoped AdonisJS streaming API reuse centralized storage assignments and existing auth/CSRF/origin middleware. The dashboard File Sharing destination opens `/files`; Copyparty remains available through Advanced File Manager. Revision `155b11572fd086653053a60fac5ebd3eb2c16036` groups 12 authorized roots under three locations and exposes only the existing, verified removable `/ROMS` directory. Physical Moto and Mac LAN browsing, SNES enumeration, disposable SD upload/download SHA-256, health HTTP 200, SQLite integrity, and unchanged storage assignments passed. The removable volume root remains hidden, configured Books roots were empty, and radio-off/card-removal/full-device-reboot checks were not performed. See the [5B.4A assessment](docs/MILESTONE_5B4A_NATIVE_FILE_MANAGER.md), [5B.4B implementation report](docs/MILESTONE_5B4B_NATIVE_FILE_MANAGER.md), and [5B.4C.1 physical verification](docs/MILESTONE_5B4C1_FILE_MANAGER_STORAGE.md).

The read-only 5B.4C.2 audit confirmed that the Moto has two physical storage volumes but three logical roots. Milestone 5B.4C.3 implemented a shared registry on macOS, and 5B.4C.4 now adds physical-volume navigation, authorized-root Quick Access, a shared directory picker, explicit storage assignments and an acknowledged File Manager authorization flow. Capacity appears once per physical volume. The legacy removable `/ROMS` directory remains a visible assignment with its stable ID; it can be removed and reassigned without moving files, and removal stops hidden scanning. Copyparty's existing scope remains unchanged. Focused service tests (16/16), typecheck, production build and isolated production HTTP passed. Live desktop screenshots could not be captured because the local dev server was blocked from binding by the workspace sandbox; physical deployment remains deferred to 5B.4C.5. See the [5B.4C.2 audit](docs/MILESTONE_5B4C2_UNIFIED_STORAGE_AUDIT.md), [5B.4C.3 report](docs/MILESTONE_5B4C3_UNIFIED_STORAGE_IMPLEMENTATION.md) and [5B.4C.4 report](docs/MILESTONE_5B4C4_STORAGE_INTERFACES.md).

### Simplified native file manager track

| Milestone | State | Gate |
| --- | --- | --- |
| 5B.4A — Architecture and feasibility | Complete; native React/Inertia plus a scoped AdonisJS streaming API is recommended. | Architecture review before production implementation. |
| 5B.4B — Native file manager implementation | Complete on macOS; focused production and service tests pass. | Native File Sharing dashboard route is active; Copyparty is retained as Advanced File Manager. Physical Android/offline acceptance is 5B.4C. |
| 5B.4C — Physical Android and offline verification | Partial; 5B.4C.1 storage navigation and targeted physical checks are complete. | A dedicated radio-off/offline session, card removal/reinsertion and full-device reboot have not been performed. |
| 5B.4C.1 — Storage navigation and microSD access | Complete on macOS and the physical Moto. | Targeted fix deployed at `155b11572fd086653053a60fac5ebd3eb2c16036`; see report for capacity, ROM-folder, transfer, integrity and assignment results. Radio-off, card-removal and full-reboot checks remain unperformed. |
| 5B.4C.2 — Unified storage architecture audit | Complete; read-only audit of live assignments, paths, source and physical mount data. | Review the proposed directory registry, explicit ROM assignment, File Manager scope and staged implementation before authorizing 5B.4C.3. |
| 5B.4C.3 — Unified storage resolution and explicit service assignments | Complete on macOS; no Android deployment. | Explicit ROM migration, physical-volume grouping, separate File Manager authorization roots and centralized service resolution are implemented and focused checks pass. Review [implementation report](docs/MILESTONE_5B4C3_UNIFIED_STORAGE_IMPLEMENTATION.md). |
| 5B.4C.4 — Simplified File Manager and Storage Settings interface | Complete on macOS; no physical deployment. | Physical-volume navigation, directory picker, Quick Access, explicit assignments and authorization confirmation implemented. Typecheck, build and focused tests passed. Live screenshots remain pending because the workspace blocked the local listener. See [implementation report](docs/MILESTONE_5B4C4_STORAGE_INTERFACES.md). |
| 5B.4C.5 — Focused physical verification | Complete on the Moto G Power. | Revision `30a377a` passed migration, storage browsing, authorization, 32 MiB cross-volume transfer, offline launch, browser restart, health and SQLite checks. Physical SD eject/reinsert and full-device reboot remain deferred to Milestone 7. See [verification report](docs/MILESTONE_5B4C5_UNIFIED_STORAGE_VERIFICATION.md). |
| 5B.4C.6 — Unified mapping and Quick Access | Complete. | The user confirmed the populated Books collection is on Android internal shared storage through MacDroid. Canonical-volume mapping and grouped shortcuts were verified on the Moto. Accepted revision `eb2503f`. See [correction report](docs/MILESTONE_5B4C6_BOOKS_STORAGE_CORRECTION.md). |

Milestone 5C.2 native EmulatorJS integration is implemented and targeted physical verification is complete on the Moto G Power (2026), commit `135f114`. The official 4.2.3 archive hash was verified during installation, and the installation persisted across the normal lifecycle restart. The local Copyparty ROM player rendered NES, SNES, Genesis, GBA, GB and GBC fixtures; real offline Android game scenes were confirmed for NES, SNES, Genesis and GBA. Genesis and SNES black screens were traced to the clipped in-player Start Game overlay and fixed in `135f114`; no alternative core or version change was required. Mac Chrome loaded the LAN ROM share and rendered a Genesis title/menu. Audio gesture, muted/volume state and the ROM sound indicator were verified, but audible output was not independently listened to. See [MILESTONE_5C2_EMULATORJS.md](MILESTONE_5C2_EMULATORJS.md) for measured results, build/typecheck/targeted test outcomes and limitations. Broader Kiwix, maps, CyberChef, Copyparty and native AI checks, plus separate browser-restart regression, are deferred to final service verification in Milestone 5J. WAN-isolated LAN verification is deferred with 5C.5; audible-output acceptance remains unverified.

Milestone 5C.3 is deployed to the Moto G Power (2026) and targeted verification is complete on macOS and physical Android. Comparison with the correct Libretro `Named_Boxarts` trees and staged matching lifted the actual 402-game SD library from 57 covers (14.2%) to 324 (80.6%): 178/201 SNES and 146/201 Genesis. Region-aware header reads, compound metadata normalization and confirmed title aliases produced 267 new covers; 77 still-ambiguous games expose same-console manual choices, and one title has no suitable safe catalog match. Existing artwork and ROMs remain intact. A newly matched cover was served from the phone with airplane mode enabled; Wi-Fi was restored. The EmulatorJS settings menu passed five viewport sizes. The dedicated fullscreen toolbar has been deployed; its physical user acceptance remains outstanding. Focused tests, production build and typecheck passed. Android build/type compilation, health and SQLite integrity passed. The existing uppercase `/storage/FF72-BBDE/ROMS` tree is still discovered without changing storage assignments. SD eject/reinsert and full reboot remain assigned to Milestone 7. The user deferred 5C.4 and 5C.5, including WAN-isolated LAN acceptance. See [the physical verification report](ANDROID_VERIFICATION_REPORT.md) and [the milestone report](MILESTONE_5C3_RETRO_LIBRARY.md).

The user has elected to defer Milestones 5C.4 and 5C.5. Preserve all existing Retro Gaming features; this decision does not imply rollback or disablement. Record the dedicated fullscreen control's physical acceptance as outstanding separately (see [PROJECT_STATUS.md](PROJECT_STATUS.md) and [MILESTONE_5C3_RETRO_LIBRARY.md](MILESTONE_5C3_RETRO_LIBRARY.md)). Milestone 5D.1 recommended a static browser translator using Bergamot WASM and local Mozilla packs after physical Moto prototype tests. Milestone 5D.2 implemented protected local asset/model routes, the Offline Translator card, configurable Translation Models storage, engine/language-pack management, and in-browser translation on macOS. Milestone 5D.3 adds the translation workspace, six direct English↔Spanish/French/German directions, and disclosed English-pivot routes. Milestone 5D.4 is now complete on the physical Moto: all six directions passed with Wi-Fi/mobile data off, all packs are installed on the removable SD card, Mac Chrome LAN access passed, and the Android manager and responsive layouts were verified. The translator's chat launcher was moved into document flow on that page to avoid covering controls; other pages retain their launcher. Build, typecheck, 13 focused tests, application health and SQLite integrity passed. Translation history/favorites remain deferred with no database tables. Milestone 5E has not started. See [5D.1 assessment](MILESTONE_5D1_TRANSLATION.md), [5D.2 implementation report](MILESTONE_5D2_TRANSLATION.md), [5D.3 interface report](MILESTONE_5D3_TRANSLATION_INTERFACE.md), and [5D.4 physical verification](MILESTONE_5D4_TRANSLATION_ANDROID.md).

Milestone 5E — Offline Music Player is deferred. Milestone 5F.1–5F.4 are complete through targeted Android verification; known limitations remain in [5F.4](MILESTONE_5F4_DOCUMENTS.md). Milestone 5G — Offline HTML5 Games is deferred by the user; 5H.1 — Native Kolibri compatibility assessment is complete, with production integration completed in 5H.2. See [5H.1](docs/MILESTONE_5H1_KOLIBRI_COMPATIBILITY.md) and the [Easy Setup audit](docs/EASY_SETUP_COMPATIBILITY_AUDIT.md). Milestone 5I.1 confirmed FlatNotes cannot use the current Termux Python/native dependency path and its findings remain documented in [5I.1](MILESTONE_5I1_FLATNOTES.md). The user approved replacing FlatNotes with native N.O.M.A.D. Notes. Milestone 5I.2 — Markdown Editor and Native Notes Architecture Assessment is complete; MDXEditor was validated in an Android localhost/offline and Mac Chrome LAN prototype. Milestones 5I.3 and 5I.4 are complete. The 5I.5 Retro Gaming refresh and its approved iOS fullscreen/portrait-handheld extension are implemented and verified on Android and Mac Chrome. Android passed native fullscreen, offline SD-hosted SNES gameplay, full-width portrait play with spaced controls, landscape side placement for Select/Start/Fast/Slow, settings access, landscape rotation and simultaneous D-pad/action event delivery; Mac Chrome passed the simulated fullscreen fallback. Focused tests, production build and typecheck pass. Physical iPhone Safari/Chrome and Home Screen installation verification remain pending because no iPhone is available. See [5I.3](MILESTONE_5I3_NOTES.md), [5I.4](MILESTONE_5I4_NOTES.md), and [5I.5](MILESTONE_5I5_MAINTENANCE.md). Native Kolibri integration is documented in [5H.2](docs/MILESTONE_5H2_KOLIBRI_NATIVE_INTEGRATION.md).

## Execution status update — 2026-12-08

Milestones 2, 3B, 3C, browser restart controls and 4C are physically verified as recorded in [PROJECT_STATUS.md](PROJECT_STATUS.md) and [ANDROID_VERIFICATION_REPORT.md](ANDROID_VERIFICATION_REPORT.md). On the Moto G Power (2026), five browser-initiated restarts passed, including Save & Restart LAN changes, Mac and Android Chrome reconnection, and an offline restart. CyberChef, SQLite, Kiwix and both map schemas persisted. Milestones 4A.1, 4A.2 and 4B—including physical Android deployment, offline inference, active-stream restart recovery, embeddings, context protection and regression tests—are complete. Milestone 4C now also includes browser local-file import, a 491 MB upload with Android memory sampling, real imported-model inference, active-model unloading/removal, restart persistence, offline CyberChef operation and fresh Kiwix/map checks. Available-storage reporting passed; a low-storage condition was not induced by filling the phone, and deterministic rejection is covered by tests. The final authorized device policy remains LAN enabled with authentication disabled. The Android force-kill crash recovery check remains open for Milestone 4G.

Milestone 4A.1's architecture audit and 4A.2's physical Moto G Power (2026) evaluation are documented in [MILESTONE_4A_AI_COMPATIBILITY.md](MILESTONE_4A_AI_COMPATIBILITY.md). Milestone 4B's native inference adapter is implemented and verified on macOS and physical Android with llama.cpp 1.1.1, Qwen2.5-1.5B Q4_K_M and Nomic 768-dimensional embeddings. Milestone 4C's native catalog, download/import, validation, selection and removal are verified on macOS and Android. Fresh Android checks confirmed local browser import, 491 MB upload, real imported-model inference, active unload/removal, restart persistence, offline inference, and Kiwix, map and CyberChef regressions. The existing UI/API/persistence and Docker path are retained; see [NATIVE_AI_RUNTIME.md](NATIVE_AI_RUNTIME.md) and the physical report for results.

## Current architecture

- The root npm manifest holds release metadata and a placeholder test. The application lives in `admin/`: AdonisJS boots the HTTP server and Ace CLI, Lucid/Knex read SQLite via better-sqlite3, and Inertia renders the React/Vite UI. Transmit provides server-sent events for progress. Routes cover setup, health, downloads, ZIM, maps, chat, knowledge base, services and settings.
- BullMQ and ioredis connect the web app and background workers to Redis for downloads, model operations, embedding and benchmarks. The database stores services, chat, settings, collections and map markers. Files, Redis state and Qdrant embeddings live separately. Preserve all four during upgrades.
- `DockerService` manages service installation, lifecycle, discovery and configuration. Registry and update services assume OCI images and sidecars. The seeder and migrations put Docker image, command, bind mounts, port and dependency metadata into SQLite. Native shell scripts launch Redis, the worker and web server only.
- Kiwix integration covers catalog, downloads, library XML and ZIM management. Maps use local PMTiles, MapLibre, sprites and glyphs. Chat retains the Ollama facade and can use Docker Ollama, a configured remote compatible API, or the native llama.cpp supervisor. Native embedding generation and GGUF model management are available; native Qdrant/RAG remains deferred. See [verification status](PROJECT_STATUS.md) for execution results.
- Online setup and optional integrations include GitHub, openZIM/Kiwix, Protomaps, model and image registries, hosted release and resource metadata, the internet probe, optional subscription and benchmark submission. Review background calls before release. Bundle a usable local catalog snapshot, preserve an explicit refresh flow and keep outbound submission opt-in.

## Installation and operational review

| Scope | Observation | Modernization |
| --- | --- | --- |
| `setup_termux.sh` | Writes a fresh APP_KEY and overwrites `~/.nomad_env`; listens on all interfaces; pipelines to tee can mask failure; attempts production-only install before build; reuses existing build; prints success without HTTP readiness. Redis check can accept an existing server. | Create config atomically with private permissions, retain existing secrets, separate artifact build from production installation, check configured Redis and app endpoints, stage and validate before activation. |
| `start_termux.sh`, `stop_termux.sh` | PID existence drives decisions; missing identity checks, lock and health checks; Redis uses configured server port but default CLI probe port; graceful timeout followed by unconditional force attempt. | Track process identity and start time, serialize operations, verify stop, use bounded readiness/restart, retain diagnostics. |
| `install_nomad.sh`, `management_compose.yaml`, `Dockerfile`, `entrypoint.sh` | Root/sudo, Docker socket, Debian packages, NVIDIA setup, /app, /storage, /opt/project-nomad; Compose supplies MySQL and Redis, Dozzle and sidecars. Dockerfile builds with Node 22. Compose still provisions MySQL after the fork switched to SQLite, and its environment must be reconciled with the required DB_FILENAME. | Isolate legacy deployment assets and CI. Document migration/export from legacy MySQL where needed. Use package-managed Termux runtimes and supported native artifacts. |
| `start_nomad.sh`, `stop_nomad.sh`, `update_nomad.sh`, `uninstall_nomad.sh` | Legacy Compose lifecycle tied to /opt, image pulls and privileged cleanup. | Provide native install, update, start, stop, restart, status, diagnostics, backup, restore and confirmed uninstall. Keep data deletion separate and explicit. |
| `collect_disk_info.sh`, `migrate-disk-collector.sh`, `run_updater_fixes.sh`, `sidecar-*` | Linux host collection and container update workflows, sidecar files and Docker control. | Measure the actual writable data filesystem locally. Replace sidecar updater with staged releases and rollback. |
| Paths and ports | Termux launcher defaults to `~/nomad`, `~/.nomad_env`, 8080 and 6379. Code still uses `/storage/maps`, `/storage/nomad-disk-info.json`, relative `storage/kb_uploads`, production logger hardcoded to `/app/storage/logs/admin.log`, Docker socket, root service homes and seeded service ports. Shell paths assume standard Termux prefix. | Centralize runtime directories, listener addresses, public URL and service endpoints. Keep app-private files in private storage and route browser-facing services intentionally. |
| Remote sources | Moving GitHub main URLs for scripts, collections and a bundled-ZIM fallback, Kiwix catalog points at browse host, Protomaps build metadata, mutable image tags and version pins in seed/migrations. | Pin release manifests, verify integrity and source provenance, distinguish source catalog refresh from binary update and handle rename/redirect safely. Import bundled mini ZIMs with metadata where licensing permits. |

## Security priorities

- Block LAN release until first-run admin enrollment and authorization cover setup, settings, uploads, downloads, service controls and stream endpoints. The kernel has no named auth middleware, session middleware is commented out, Shield CSRF is disabled, CORS is wide and the Termux installer binds to all interfaces. Native Notes must use the existing authenticated gateway; passwordless LAN mode grants connected clients the Notes access allowed by that policy. Use loopback defaults, enforce origin/CSRF checks for state changes and document LAN transport and pairing choices.
- Keep service and Redis listeners loopback-only by default. Eliminate Docker socket access in the native runtime. Use fixed executable mappings and validated argument arrays for process control. Review legacy shell/exec paths and avoid building commands from HTTP input.
- Constrain file paths to approved directories after resolution, including symlinks. Apply size/type limits and bounded OCR/extraction. For archives, validate members, reject escaping links and enforce expanded-size/file-count limits before publication.
- Review URL-driven downloads, internet probes and remote AI settings for SSRF. Use explicit policy for approved local backends, redirects and destinations, finite request bounds and credential redaction. Cover malformed input, unauthorized actions and offline behavior with regression tests.
- Persist APP_KEY across retries and upgrades, generate it once with private permissions and reject sample secrets in production. Redact tokens, paths where sensitive, and request headers in diagnostics. Use verified releases and review the [dependency findings](DEPENDENCY_AUDIT.md).

## Upstream comparison

Compared common base `9cbf8c2`, fork `d64f511`, latest published stable tag `v1.35.2` (`932d2a5`), and checked upstream default head `b53d07f`. Its three post-release commits update ZIM builds, a Discord link and release notes. The fork adds three native scripts, swaps DB/env to SQLite and updates docs across eight files. Upstream changed 522 files from that common base to its release. Upstream still documents Compose and MySQL. A wholesale merge would compound container assumptions and data migration risk. [Upstream release](https://github.com/Crosstalk-Solutions/project-nomad/releases/tag/v1.35.2)

- Port platform-independent fixes first where fixtures confirm behavior. Priorities include ioredis connection sharing (`fe6735f`), lazy reconnect (`f4af81e`), bounded Redis readiness (`5e69350`), map asset CORS (`9bf4916`), catalog endpoint and ZIM rename handling, and abandoned AI stream cancellation. Keep map CORS scoped separately from admin CORS.
- Evaluate multilingual ZIM browsing, link tiles, retry UX, RAG improvements and offline translation after baseline parity. Upstream log-size limits and update preflight are useful behavioral references for the Termux supervisor. Defer Docker log/stat UI, container self-updates and desktop GPU container patches. Keep upstream fixes in distinct commits with attribution.

## Proposed design and sequence

Keep AdonisJS, Inertia/React and Lucid initially. Introduce a service interface for install, start, stop, status, log and update. Persist native service state alongside existing records until migrations are proven. Centralize data and paths, keep SQLite and Redis initially, and gate optional functionality by declared capabilities and health. Build static frontend assets in CI if Android-only build tools block onboarding. Build or source runtime native addons for Bionic and confirm loadability on device. Require app and migration checks before switching an active release. Maintain rollback with a pre-migration database snapshot and versioned state manifest.

| Milestone | Complexity and estimated effort | Exit condition |
| --- | --- | --- |
| 1 Audit | Medium, 2–4 engineer-days | Reviewable audit, baseline evidence and explicit device gaps. |
| 2 Core | High, 1–3 weeks | Node 24 Android core boot, migrations and fixture parity. Upgrade coordinated Adonis/Inertia/Vite groups in small commits. |
| 3 Native services | Very high, 3–6 weeks | Kiwix, maps and static tools first. Add optional AI, vectors, education and notes after individual acceptance. |
| 4 Install/update | High, 1–2 weeks | Verified artifacts, atomic install/update, retries and restore drill; test clean and legacy paths. |
| 5 Android lifecycle | High, 1–2 weeks | Supervisor with health/backoff, log caps, Termux:Boot, process and resource limits. Start its lifecycle interface during milestones 2–3. |
| 6 UI and LAN | Medium–high, 1–2 weeks | Responsive offline UI, live metrics and controls, auth before LAN opt-in. |
| 7 Hardening | High, 1–2 weeks | Regression coverage for security boundaries, advisory triage and update integrity. Start P0 controls before anything binds to LAN. |
| 8 Release | High, 1–2 weeks | Reproducible builds, release notes and physical-device matrix with verified backup/restore. |

Estimates assume one engineer and access to representative ARM64 devices. Native Rust/Python compatibility and conversion of existing databases are the largest schedule variables. Run tests throughout each change and update PROJECT_STATUS.md at each milestone.

## Approved Operation OFFGRID rebranding track — 2026-12-13

The project identity is now **Operation OFFGRID**, descriptor **Digital Basecamp**, tagline **Always Operational.** The approved source mark is Master Logo v1.0; preserve its `OPERATION` / `OFFGRID` / `DIGITAL BASECAMP` stack and exact supplied details. Rebranding is a presentation-only track. Keep runtime paths, Termux identifiers, APIs, services, schemas, storage assignments, local/offline behavior and user content unchanged.

| Milestone | Status | Scope / gate |
| --- | --- | --- |
| RB.1 Branding audit and asset preparation | Complete | Audit recorded. User-supplied opaque and transparent dark/light lockups plus transparent compass icons are preserved byte-for-byte with hashes. |
| RB.2 Global design system and dark/light themes | Complete on macOS; Android deployment deferred to RB.6 | Existing `app.css` now provides semantic light/dark palettes, contrast-safe actions/status/focus, pre-hydration preference handling, reduced motion and optional local contours. Focused tests/build/typecheck and Chrome review at six widths passed. See [RB.2 report](docs/MILESTONE_RB2_DESIGN_SYSTEM.md). |
| RB.3 Command Center, navigation and service cards | Complete on macOS; Android deployment deferred to RB.6 | Theme-aware supplied lockups, responsive dashboard intro, shared service card surfaces/status presentation, and navigation/footer/loading/error branding. Existing global order, URLs, custom colors/icons, lifecycle and availability actions remain. See [RB.3 report](docs/MILESTONE_RB3_COMMAND_CENTER.md). |
| RB.4A First-party service interfaces | Complete on macOS; Android deferred to RB.6 | Shared service page components and OFFGRID semantic styling applied to Retro Gaming, Books & Documents, Notes, and Offline Translator. Focused tests, typecheck, production build and visual review completed; existing service behavior and upstream integration boundaries preserved. See [RB.4A report](docs/MILESTONE_RB4A_SERVICE_INTERFACES.md). |
| RB.4B AI, maps, settings and documentation interfaces | Complete on macOS; Android deferred to RB.6 | OFFGRID styling and responsive shared shells applied to AI chat, maps, Settings and Documentation. Focused tests, typecheck, production build, and six-width/two-theme static responsive review passed. Live integrated-app review remains outstanding because the local app server was unavailable. See [RB.4B report](docs/MILESTONE_RB4B_SYSTEM_INTERFACES.md). |
| RB.4C Third-party interface integration | Complete on macOS; Android deferred to RB.6 | Remaining checklist review extended Copyparty's protected CSS/JS browser skin with dark/light sync and file/upload controls, and completed MDXEditor editor/portal palettes. PDF.js same-origin viewer sync and other native/scoped integrations remain. The pinned Copyparty SFX UI was launched locally; integrated visual checks remain RB.6. Focused tests, typecheck and production build passed. See [RB.4C report](docs/MILESTONE_RB4C_THIRD_PARTY_INTERFACES.md). |
| RB.5 Project identity, documentation and attribution | Complete on macOS; Android rollout remains RB.6 | Public and in-app copy, About/Legal, contribution and core docs, display titles and manifest were updated. Apache-2.0 and Crosstalk copyright remain. Supplied transparent lockups/icons now replace the legacy badge in first-party app metadata. Internal identifiers and historical records remain. See [RB.5 report](docs/MILESTONE_RB5_IDENTITY.md). |
| RB.6 Android deployment and visual verification | Deployed; integrated acceptance in progress | `9fdab0d` and focused mobile Copyparty correction `d307af0` are running on the Moto. Android health/SQLite, local offline launch, LAN Command Center, saved settings/storage, and Copyparty mobile layout were checked. Remaining service interactions, post-fix Mac width measurement, dark/light persistence and iPhone acceptance are explicitly pending. See [RB.6 report](docs/MILESTONE_RB6_ANDROID_DEPLOYMENT.md). |
| RB.7 Repository and public release identity | Deferred | Consider repository/release branding separately; do not rename compatibility-sensitive internal identifiers. |

RB.1–RB.4C findings and execution details: [brand guide](docs/OPERATION_OFFGRID_BRAND_GUIDE.md), [plan](docs/REBRANDING_PLAN.md), and the [RB.1](docs/MILESTONE_RB1_BRANDING.md), [RB.2](docs/MILESTONE_RB2_DESIGN_SYSTEM.md), [RB.3](docs/MILESTONE_RB3_COMMAND_CENTER.md), [RB.4A](docs/MILESTONE_RB4A_SERVICE_INTERFACES.md), [RB.4B](docs/MILESTONE_RB4B_SYSTEM_INTERFACES.md), and [RB.4C](docs/MILESTONE_RB4C_THIRD_PARTY_INTERFACES.md) reports. RB.2–RB.4C are deployed to Android as part of RB.6; some integrated acceptance checks remain pending.

## Test strategy

Use isolated fixtures for migrations, state upgrades, concurrent lifecycle changes and failing downloads. On host CI run lockfile install, build, typecheck, lint, app HTTP smoke tests, shell checks and dependency audit. Add Linux coverage separately. On Android verify original paths and service isolation, screen-off/Doze, restart after reboot, disconnected browser resources, another device over LAN and recovery under constrained storage. Run backups against a live fixture and restore to a clean profile, checking media hashes, settings and DB integrity. See [device checkpoints](ANDROID_COMPATIBILITY.md).

## Milestone 2 implementation decisions

- The core now uses one path resolver. Legacy Termux env files and explicit SQLite/content paths are retained. New secrets and credentials are stored in a private configuration directory, with immutable first-run enrollment and server-side sessions.
- The native core has a separate service-management boundary. Docker remains an explicit legacy adapter. Native service operations return unavailable while the UI displays the service catalog. Status comes from runtime inspection for Docker and capability declarations for native mode, and native listing leaves stored legacy service state intact.
- SQLite and Redis remain independent. Console migrations and seeding do not start Redis transports. HTTP and workers use bounded connection policies. Workers wait for active jobs during shutdown and optional service update schedules stay disabled in native mode.
- Milestone 3 should implement a Kiwix adapter and on-device storage/range verification for the existing offline maps first. Bring up additional services independently after the core passes [physical Android checks](ANDROID_TESTING.md). Preserve the [security requirements](SECURITY.md) through service integration.

## Proposed Milestone 3 implementation

Begin after Milestone 2B closes and the operator approves.

1. Establish a native service adapter contract for package discovery, start/stop, runtime health and unavailable state. Keep process identity and data paths consistent with the core. Keep child listeners on loopback by default.
2. Integrate Kiwix first using the Termux package. Reuse the existing ZIM catalog and metadata where practical. Test import, search, archive replacement, restart, and browser access with an offline fixture. Keep the core usable when Kiwix is missing or fails.
3. Verify offline maps with a small PMTiles fixture on the physical device. Check byte ranges, sprites, glyphs, marker persistence and constrained storage. Audit archive entry handling before enabling downloaded bundles.
4. Add a static CyberChef bundle, then evaluate education and notes separately. Keep optional AI and vector dependencies behind capability checks and produce an on-device compatibility report before expanding their scope.
5. Rerun the core baseline and add a physical smoke check for each enabled adapter. Treat loopback binding, authentication mode, genuine offline use, graceful restart and incremental process/storage impact as acceptance checks.

## Milestone 5N — Books reader and storage picker

Complete. The dedicated reader preserves library navigation state and exposes EPUB and PDF navigation. The shared picker now distinguishes verified card-root folders from the existing OFFGRID-managed area, with independent authorization. The final Moto deployment and focused offline checks passed. See the [5N report](docs/MILESTONE_5N_READER_AND_STORAGE_PICKER.md).

## Milestone 5N.1 — Library index reconciliation

Complete. Books & Documents and Retro Gaming now restrict visible records to
current storage assignments while retaining user state. Complete document
scans reconcile missing files, and inaccessible sources retain their records.
The final Moto deployment is `6c4b8a1`. See the
[5N.1 report](docs/MILESTONE_5N1_LIBRARY_INDEX_RECONCILIATION.md).

## Milestone 5H.1 — Native Kolibri compatibility assessment

Complete for review. Kolibri 0.19.5 started natively on the Moto in an isolated Termux environment, including a disposable SD content-path test. The theme hook was prototyped; real lesson and exercise verification remains blocked by public channel import errors. Production integration is recorded in 5H.2; Easy Setup remains unchanged. See the [assessment](docs/MILESTONE_5H1_KOLIBRI_COMPATIBILITY.md) and [Easy Setup audit](docs/EASY_SETUP_COMPATIBILITY_AUDIT.md).

## Milestone 5H.2 — Production native Kolibri

Implemented and deployed to the Moto. Optional native lifecycle, isolated browser origins, initial Education Platform workspace and persistent content assignment passed focused verification. The full content management interface and visual refinements remain for 5H.3 and 5H.4. See the [integration report](docs/MILESTONE_5H2_KOLIBRI_NATIVE_INTEGRATION.md).

## Milestone 5H.4C — Kolibri content rendering and cross-origin compatibility

Correction deployed as `a92ceb4` to the Moto. Focused tests (7/7), typecheck,
macOS and Android ARM64 production builds, health and SQLite integrity passed.
A same-origin checksum-file request reaches Kolibri; a write and cross-site
request remain blocked. The microSD assignment is available, but the current
learner Library has no downloaded items, so local lesson and cold-cache offline
playback remain unverified. See the [5H.4C report](docs/MILESTONE_5H4C_KOLIBRI_CONTENT_COMPATIBILITY.md).

## Milestone 5H.4D — Kolibri remote library connectivity and content playback

Investigation complete; no gateway correction was justified. The Moto's pinned
Kolibri 0.19.5 supports content schema 5, while the tested Studio catalog
provided schema 6; the accepted download request failed during metadata import
before resource transfer. The deployed application remains `a92ceb4`. Real
resource playback, completed SD downloads and cold-cache offline playback
remain unverified pending a reviewed Kolibri/Studio schema-compatible release.
See the [5H.4D report](docs/MILESTONE_5H4D_KOLIBRI_REMOTE_LIBRARY_COMPATIBILITY.md).

## Milestone 5H.4E — Kolibri upstream content schema compatibility

Upstream schema review complete; superseded by the beta1 physical test in 5H.4F.
Production remains on 0.19.5. See the
[5H.4E report](docs/MILESTONE_5H4E_KOLIBRI_SCHEMA_COMPATIBILITY.md).

## Milestone 5H.4F — Kolibri 0.20 beta physical compatibility

Official Kolibri 0.20.0-beta1 installed and ran natively in an isolated Termux
environment. It imported one schema 6 Global Digital Library book to a
disposable microSD location, rendered online, then rendered with Wi-Fi/mobile
data off and browser cache disabled. Two previously failing remote media items
streamed. Overall acceptance is partial: other requested channels and offline
video/exercise/simulation tests, populated learner-progress migration, OFFGRID
embedding/security/theme checks, and Mac Chrome LAN integration remain
unverified. A 0.19.5 runtime could not query beta-imported content metadata
because its schema expects `file_size`, while beta uses
`content_localfile.file_size_bigint`; rollback requires restoring the prior DB
and matching content backup. Test instances and fixtures were removed. No
production changes or deployment occurred. See the
[5H.4F assessment](docs/MILESTONE_5H4F_KOLIBRI_BETA_COMPATIBILITY.md).

## Milestone 5H.4G — Kolibri beta integration and upgrade readiness

Focused assessment complete; production adoption is **not recommended**. In a
disposable three-origin preview, Kolibri 0.20.0-beta1 worked with the Education
Platform template, theme prototype, LAN browsing, SD-hosted offline video and
exercise, and a populated 0.19.5-to-beta migration rehearsal. A consistent
pre-upgrade snapshot was restored into a separate 0.19.5 instance and passed
health, account/progress/content and SQLite checks. Beta1 remains isolated;
production stays on OFFGRID `a92ceb4` and Kolibri 0.19.5. Authenticated-LAN,
production CSRF/gateway, OFFGRID-initiated restart and LAN-toggle behaviors
were not verified by the assessment harness, so acceptance criteria are not
complete. See the [5H.4G readiness report](docs/MILESTONE_5H4G_KOLIBRI_BETA_INTEGRATION_READINESS.md).

## Milestone 5H.4G.1 — Final Kolibri beta integration verification

Blocked for review. Source inspection found that production and isolated OFFGRID
instances cannot run Kolibri side by side: the Kolibri gateway/backend ports
are fixed, and the running 0.19.5 service owns them. The native installer is
pinned to 0.19.5 and status reports that constant rather than a staged
runtime's actual version. The actual Adonis gateway, auth/CSRF middleware and
service lifecycle were therefore not exercised against beta1; production was
left untouched. Existing OFFGRID Kolibri policy tests passed 7/7, but they are
not runtime acceptance. Beta1 remains unapproved. See the
[5H.4G.1 report](docs/MILESTONE_5H4G1_KOLIBRI_FINAL_INTEGRATION.md).

## Milestone 5H.4H — Controlled Kolibri production upgrade

The Moto retains beta1 in `~/nomad-m2b`, the original 0.19.5 runtime and the
pre-upgrade snapshot. Production acceptance remains open. Rollback requires
explicit approval. See the [upgrade](docs/MILESTONE_5H4H_KOLIBRI_PRODUCTION_UPGRADE.md)
and [adoption](docs/MILESTONE_5H4H1_KOLIBRI_PRODUCTION_ADOPTION.md) records.

### 5H.4H.4 — Prefixed content gateway

Moto release `f6d878a` preserves the required H5P prefix and handles local
hexadecimal thumbnail paths. Both H5P package GETs passed over LAN and the
user confirmed the reader works. Full production acceptance remains open.
The [gateway report](docs/MILESTONE_5H4H4_KOLIBRI_PREFIXED_CONTENT_GATEWAY.md)
covers the forwarding correction, separate PNG failures, staging inventory
and remaining browser checks.


### Milestone 5H.5 — Education Platform final acceptance

The user confirmed Mac Chrome LAN PASS for My Juffrou, Listen, Watch, Practice
and Create. The 5H.5C remote URL correction is deployed. Android and cold-cache
offline playback, session invalidation and remaining security/lifecycle checks
remain open. Chif 5 passes from Library but fails from Downloads. The staging
extraction inventory remains untouched for later storage assessment. See
[5H.5 acceptance](docs/MILESTONE_5H5_KOLIBRI_FINAL_ACCEPTANCE.md) and
[5H.5C deployment](docs/MILESTONE_5H5C_KOLIBRI_REMOTE_URL_PRODUCTION.md).

### Milestone 5H.5B — Kolibri remote content URL compatibility

The shared beta1 remote-content builder incorrectly carried local `/kolibri/`
into canonical upstream checksum URLs. The version-pinned correction passed
isolated tests and was deployed under 5H.5C. See
[5H.5B](docs/MILESTONE_5H5B_KOLIBRI_REMOTE_URL_COMPATIBILITY.md) and
[5H.5C](docs/MILESTONE_5H5C_KOLIBRI_REMOTE_URL_PRODUCTION.md).
