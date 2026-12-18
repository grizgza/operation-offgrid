# Project status

Milestone 6A.3/6A.3A optional provisioning remains **CONDITIONAL PASS**. Milestone 6A.4 is **CONDITIONAL PASS**: current source revision `85f4c82d27f029b8990f8556a549f9def9fd72f2` produced an Android ARM64 archive on the Moto; its manifest, checksum, archive safety and Android native modules passed independent validation. The archive includes the Easy Setup `IconCpu` correction and simplified isolated installer. It measures 143.5 MiB compressed, 528.7 MiB logical payload and 710.5 MiB allocated extraction; recommend 2 GiB free for the core install. This exact archive was not installed or deployed. Production remains unchanged at `a35452f499538117374483e21d0d40764a9324a6`. Optional Maps, Translation, EmulatorJS/ROM, AI and Kolibri fresh provisioning, true offline installation, and optional-service interruption/failure checks remain outstanding. See [6A.4 footprint report](docs/MILESTONE_6A4_FINAL_INSTALLATION_FOOTPRINT.md), [storage requirements](docs/OFFGRID_INSTALLATION_STORAGE_REQUIREMENTS.md), and [Android installation guide](docs/ANDROID_INSTALLATION_GUIDE.md).

Milestone 6B.1 update architecture audit is complete. The Android prebuilt installer remains fresh-runtime-only and cannot update production's source-based layout. The 6B.3A/6B.3B read-only inspection confirmed production key resolution at `$HOME/nomad-m2b/config/app-key` (mode `0600`), the `adonis_schema` ledger (33 entries), production SQLite integrity, and health HTTP 200. Production remains source-based and update is NO-GO; the production source-to-prebuilt adapter, real source/migration transition, paired restore after failure, auth/CSRF/storage/optional-service compatibility, production signing trust and separate deployment approval remain outstanding. See [6B.1 audit](docs/MILESTONE_6B1_UPDATE_ARCHITECTURE.md), [6B.3A report](docs/MILESTONE_6B3A_ANDROID_UPDATE_COMPATIBILITY.md), [6B.3B report](docs/MILESTONE_6B3B_PHYSICAL_STAGED_UPGRADE.md), and [update/migration design](docs/OFFGRID_UPDATE_AND_MIGRATION_DESIGN.md).

Milestone 6B.2 remains **CONDITIONAL PASS for disposable fixtures**. Its 18 focused tests established signed package and transaction behavior. Milestone 6B.3A is **CONDITIONAL PASS for isolated Android Termux staging**. Milestone 6B.3B is **CONDITIONAL PASS for signed build-identity activation and restart in the isolated Android runtime**: transaction `26a0ef2f-dd82-4ac8-944d-88ed58f57213` activated test identity `6b3b-test-a9c10d2` using the same application payload as `85f4c82d27f029b8990f8556a549f9def9fd72f2`; no real source transition or migration occurred. Health, SQLite/logical state, config/key source and synthetic fixture comparisons, paired checkpoint, previous-release retention, managed restart/stop, no-orphan scan, and Android Chrome Command Center/custom card/Easy Setup AI Models `IconCpu` rendering passed. Notes storage and an authorized File Manager content root were unavailable in the isolated storage configuration; optional-service metadata survived but engines were not exercised. The focused updater suite passed 20/20. Production was read-only verified healthy with SQLite integrity `ok` and remains unchanged at recorded revision `a35452f499538117374483e21d0d40764a9324a6`. The isolated updated runtime, prior release, transaction, test fixtures, disposable signing key and paired checkpoint remain retained for 6B.3C. Production update remains NO-GO; no recovery/restore or failure injection was attempted. See [6B.2 report](docs/MILESTONE_6B2_STAGED_UPDATE_ENGINE.md), [6B.3A report](docs/MILESTONE_6B3A_ANDROID_UPDATE_COMPATIBILITY.md), [6B.3B report](docs/MILESTONE_6B3B_PHYSICAL_STAGED_UPGRADE.md), and [update/migration design](docs/OFFGRID_UPDATE_AND_MIGRATION_DESIGN.md).

Updated December 18, 2026. **Current production application revision: `a35452f499538117374483e21d0d40764a9324a6`**, deployed through the source-based 5J.4B procedure. Production runtime remains `$HOME/nomad-m2b`; the optimized llama.cpp 1.2.0 ARM64/KleidiAI runtime is preserved. Milestone 6A.1 clean-install acceptance is **conditional PASS**: the validated ARM64 package initialized and ran in a physically isolated Termux runtime; offline startup remains unverified because a safe WAN-isolated test was unavailable. Production remains unchanged. Milestone 6A.2 simplified installation is **PASS for focused acceptance**: the local-package installer, explicit prerequisite consent, private/shared storage choice, target refusal and cancellation passed automated checks and isolated physical Moto verification. Managed restart, application health, SQLite integrity and Android Chrome Command Center/File Manager rendering passed; the isolated test runtime is stopped and production remains healthy and unchanged. Offline startup was not tested because radios-off testing would interrupt production LAN; missing prerequisites still require the user-approved Termux package repository. See [6A.2 report](docs/MILESTONE_6A2_SIMPLIFIED_INSTALLATION.md) and [Android installation guide](docs/ANDROID_INSTALLATION_GUIDE.md). Consolidated 5J acceptance remains partial; see [6A.1 report](docs/MILESTONE_6A1_CLEAN_INSTALLATION_ACCEPTANCE.md) and [5J.4B report](docs/MILESTONE_5J4B_FINAL_FUNCTIONAL_ACCEPTANCE.md). Milestone 4D is complete through user acceptance testing. Milestone 4E.4 is deployed to production revision `d29d3cb` with the llama.cpp v1.2.0 ARM64/KleidiAI engine installed in the managed runtime. Health, SQLite integrity, checksum, LAN Qwen3 streaming, diagnostics, warm reuse and intentional idle unload passed. Android offline inference, production Qwen2.5, embeddings, cancellation, remaining timing metrics, sustained/thermal behavior and Qwen3.5-2B are deferred to consolidated acceptance. The saved default/model data and one-thread, 512-token profile are preserved. See [4E.4 production report](docs/MILESTONE_4E4_OPTIMIZED_AI_PRODUCTION.md). Milestones 4F (Document Intelligence and RAG) and 4G (Final Android AI Verification) remain deferred. The physical Android force-kill crash recovery check remains outstanding for 4G; the 4C low-storage device condition was not induced, while deterministic insufficient-storage handling passed automated tests. Milestone 5A custom local service cards and Plex linking passed macOS automated verification and are deployed on the physical Moto G Power (2026). The follow-up availability fix correctly checks the configured Plex server's local `/identity` endpoint; unified global card order is stored in SQLite and survived browser refresh and an application restart. See [Milestone 5A verification](MILESTONE_5A_SERVICE_CARDS.md). Milestone 5B.1 Copyparty compatibility assessment passed on the physical Moto G Power (2026). Milestone 5B.2 is complete on macOS and physical Android. The upload-handshake fix is accepted; the user completed browser uploads, progress, download/usability and deletion acceptance. The final production integration fixture isolates Copyparty's port from the pre-existing listener; the Android suite passed 13/13 in a clean temporary environment, including an authenticated request over the fixture's LAN interface. No production credentials were changed. Physical checks confirmed service controls and browser-initiated restart persistence; LAN-disabled restart refused remote connections, and LAN/authentication settings were restored to enabled/disabled respectively. Offline protocol uploads/downloads, a live symlink escape rejection, both map schemas, Kiwix, local CyberChef, native AI chat, SQLite integrity, and a clean managed-process count were verified. Advanced media playback/transcoding remain deferred. Milestone 5C.1 is approved and complete; its Mac empty-cache/blocked-external and Android offline NES checks passed. Milestone 5C.2 is approved and complete on the physical Moto G Power (2026): hash-pinned EmulatorJS 4.2.3 persisted across normal restart; offline gameplay was confirmed for NES, SNES, Genesis and GBA, with GB/GBC screens and touch controls rendered. The Start Game overlay clipping issue was fixed in `135f114`. See [the 5C.2 report](MILESTONE_5C2_EMULATORJS.md). The user has deferred 5C.4 and 5C.5; preserve all existing Retro Gaming functionality. The dedicated fullscreen/portrait-handheld extension passed physical Android verification; physical iPhone acceptance remains outstanding and is recorded separately. Broad service regressions remain deferred to final service verification in 5J. Milestone 5B.3 external SD and multi-storage implementation and targeted physical verification are approved and complete. The Moto exFAT card (`FF72-BBDE`) is available through Termux app-specific storage. Settings, Copyparty, and EmulatorJS use centralized category assignments; gateway transfer SHA-256, offline SD-ROM gameplay, browser restart persistence, health, and SQLite integrity passed. Physical card eject/reinsert and device reboot were not tested. See [5B.3 report](MILESTONE_5B3_STORAGE.md) and [Android verification report](ANDROID_VERIFICATION_REPORT.md). Milestone 5C.3 is deployed and targeted physical verification is complete. The unified library, internal/SD discovery, filtering, search, favorites/history, persistence, pagination, local fallback artwork and responsive Android/Mac views passed. Android Chrome browsed offline and played a disposable NES title from the original SD location; the internal F-Zero launch route loaded the ROM and Start Game UI but produced a black canvas, so visible gameplay is not claimed for that title. Test ROMs and fixtures were removed, the original ROM and storage assignments remain, and SQLite integrity passed. See [the 5C.3 report](MILESTONE_5C3_RETRO_LIBRARY.md) and [Android verification report](ANDROID_VERIFICATION_REPORT.md). Milestones 5D.1–5D.4 are complete. The six English↔Spanish/French/German packs are installed on the Moto's removable SD card. Android Chrome passed all six direct directions with radios off, the French→German English pivot, swap/copy/clear, and a fresh cache-disabled localhost load with no external requests. Mac Chrome over LAN passed all six direct directions and the pivot; pack progress, cancellation, retry, persistence, and storage reporting were checked against the Android service. Android/macOS production builds, typecheck, 13 focused tests, health, and SQLite integrity passed. Translation history/favorites remain deferred; Milestone 5E has not started. See [5D.4 verification](MILESTONE_5D4_TRANSLATION_ANDROID.md).

Milestone 5E — Offline Music Player remains deferred. Milestone 5F.1–5F.4 are complete through targeted Android verification; known limitations remain in [MILESTONE_5F4_DOCUMENTS.md](MILESTONE_5F4_DOCUMENTS.md). Milestone 5G — Offline HTML5 Games is deferred by the user. Milestone 5H.1 — Native Kolibri compatibility assessment is complete for review. Milestone 5I.1 confirmed FlatNotes is incompatible with the current Termux Python/native dependency path; its findings remain valid, but FlatNotes integration was superseded by the user-approved native N.O.M.A.D. Notes direction. Milestone 5I.2 architecture/editor assessment is complete: MDXEditor 4.3.4 passed focused Android localhost/offline and Mac Chrome LAN prototype checks, and FTS5 worked in the current Android SQLite build. Milestones 5I.3 and 5I.4 are complete. Milestone 5I.5 maintenance and the approved fullscreen/portrait-handheld extension are implemented and verified on the physical Moto and Mac Chrome. Android verified native fullscreen, offline SD-hosted SNES gameplay, the portrait control layout, settings access, landscape rotation and simultaneous D-pad/A event delivery. Direct-launch maintenance passed Android one-tap launch from grid artwork and titles, Recently Played and Favorites with return-view restoration; category highlighting follows the selected view. Focused tests, build and typecheck pass. Physical iPhone Safari/Chrome and Home Screen installation remain pending because no iPhone is available; the standalone metadata does not hide browser chrome in regular tabs. See [5I.3 report](MILESTONE_5I3_NOTES.md), [5I.4 report](MILESTONE_5I4_NOTES.md), and [5I.5 report](MILESTONE_5I5_MAINTENANCE.md). Milestone 5H.4G Kolibri 0.20.0-beta1 integration and upgrade readiness assessment is complete in an isolated environment. The three-origin preview, LAN browser access, live light/dark theme, SD-hosted offline video and exercise, learner activity persistence, populated disposable migration and full snapshot restore passed. Production remains on Kolibri 0.19.5 and OFFGRID `a92ceb4`; beta adoption is not recommended until authenticated LAN, production gateway/CSRF and OFFGRID-initiated restart are verified. See [5H.4G report](docs/MILESTONE_5H4G_KOLIBRI_BETA_INTEGRATION_READINESS.md). Milestone 5H.4G.1 final integration is blocked for review: the actual OFFGRID gateway and lifecycle could not be isolated alongside production because Kolibri ports are fixed and occupied, and native Kolibri version reporting is pinned to 0.19.5. No production changes were made. The focused actual gateway policy suite passed 7/7 but does not establish runtime auth/CSRF/LAN/lifecycle acceptance. Beta1 remains unapproved. See [5H.4G.1 report](docs/MILESTONE_5H4G1_KOLIBRI_FINAL_INTEGRATION.md). Milestone 5H.4C gateway correction `a92ceb4` is deployed to the Moto. Seven focused tests, typecheck, Android/macOS builds, HTTP 200 health, and SQLite integrity passed. Same-origin content-path forwarding and rejection of writes/cross-site requests were verified. The microSD assignment is available, but the current learner Library has no downloaded items, so local lesson playback, progress persistence, and cold-cache offline verification remain open.

## Milestone 1 macOS baseline

Apple Silicon macOS, Darwin 25.6.0. Tested from a temporary `git archive` checkout with a disposable database and loopback listeners. System Node 26.13.1 triggered engine mismatches for better-sqlite3 and node-libzim. The initial sandboxed registry request failed DNS resolution. Network-approved retry with Node 24.23.0 and npm 11.20.0 completed installation.

| Check | Observed result |
| --- | --- |
| Root `npm test` | Exit 1, explicit placeholder in the root manifest. |
| Admin `npm ci` | Succeeded, 1,183 packages installed on this platform. npm warned about deprecated packages and uncovered install scripts. |
| Admin `npm run build` | Passed. Adonis compiled TypeScript and Vite produced the frontend, with a large-chunk warning. |
| Admin `npm run typecheck` | Passed. |
| Admin `npm test` | Without env, boot rejected required settings. With explicit env and Redis 7.2.13, Japa reported `NO TESTS EXECUTED` and exit 1 with an ioredis connection-closed error and a Vite WebSocket port warning while an earlier, stalled baseline invocation was still holding that port. The temporary process was stopped. Only the Japa bootstrap exists in the tree. |
| Native module imports | better-sqlite3 opened an in-memory database and reported SQLite 3.51.2. Sharp and node-libzim imported. |
| Production migration, seed and HTTP | Migration and seed exited 1. Server exited before answering the loopback health request. All three logs showed failure to create `/app` for the hardcoded production logger. |
| Development migration, seed and HTTP | /api/health returned `{"status":"ok"}`. SQLite integrity check returned `ok` with 26 migrations and six seeded services. Both CLI operations applied their changes but exited 1 on ioredis shutdown. Diagnose queue teardown before relying on their exit status in installers. |
| Shell syntax | `bash -n` passed for installer, lifecycle and sidecar shell scripts. |
| npm security audit | 74 affected package records, 4 critical and 31 high. Full inventory and remediation priorities are in the dependency audit. |

## Milestone 1 Linux and Android

Linux runtime verification was outside this host baseline. Upstream explicitly supports a containerized Linux deployment. No claim is made about the fork's Linux runtime.

ADB started with local listener permission and enumerated zero devices. No service has passed a native Android test. Official Termux recipes exist for Node LTS, Redis, Kiwix, Ollama and llama.cpp, among other dependencies. Android startup remains blocked in part by containers in the service-management path and the hardcoded production logger. The command center scripts can print success without HTTP readiness. Pending device checks cover clean installation and updates, database/queue persistence, Kiwix and maps offline, LAN isolation, resource limits, reboot, and backup/restore.

## Milestones

| Milestone | Status |
| --- | --- |
| 1 Audit and plan | Documentation and baseline evidence ready for review. |
| 2 Core modernization | Implemented. See current verification below. |
| 3 Native offline services | Complete for Kiwix, offline maps and CyberChef; physical Android verification passed. |
| 4 Installation and updates | Pending. |
| 5 Android lifecycle | Pending. |
| 6 Web UI and LAN | Pending. |
| 7 Security hardening | Pending. |
| 8 Testing and release | Pending. |

## Current milestone status

| Milestone | Status | Outstanding items |
| --- | --- | --- |
| 4D | Complete through user acceptance testing. | None reported for the accepted scope. |
| 4E.4 Optimized Native AI Production Integration | Deployed to production revision `d29d3cb`; implementation-complete; production acceptance items deferred to consolidated acceptance testing. | llama.cpp v1.2.0 ARM64/KleidiAI is installed at the managed runtime path with SHA-256 `f7895ad85ae9c0f3454b726a7a7db00bb79afea0c49f417443199ccef4e4067d`. Production health, SQLite, checksum, LAN Qwen3 streaming, warm reuse and idle unload passed. Android offline inference, production Qwen2.5, embeddings, cancellation, remaining timing metrics, sustained/thermal behavior, and Qwen3.5-2B are deferred to consolidated acceptance. The optimized engine and lifecycle fixes remain deployed; no new AI optimization milestone is planned. See [4E.4 report](docs/MILESTONE_4E4_OPTIMIZED_AI_PRODUCTION.md) and [4E.3 candidate report](docs/MILESTONE_4E3_OPTIMIZED_ANDROID_INFERENCE.md). |
| 6.0 Storage Footprint Audit | Complete; read-only Moto and Mac checkout inventory. | Internal storage has 52.46 GiB available; SD has 52.55 GiB available and is 89% used, dominated by 405 GiB Music. Production Termux home is 10.19 GiB, including 3.94 GiB backups and 5.37 GiB data. Exact fresh-install sizing, some per-service shared dependencies, Kolibri content and SD translation packs remain unmeasured; profile figures are estimates for planning. No files, packages, settings or services changed. Follow with isolated clean-install/update sizing in 6A. See [storage footprint report](docs/OFFGRID_STORAGE_FOOTPRINT_REPORT.md). |
| 6.0A.4 Production Installer and Runtime Integration | Complete as an isolated Moto prototype on package revision `75aac4c`; no production deployment. | Fresh prebuilt install, managed start/stop/restart, HTTP health, Command Center/File Manager delivery, SQLite integrity/persistence, native module loading, fail-closed checks, and offline startup/restart passed. Production remains `d29d3cb`; staged upgrades and rollback remain future work. See [6.0A.4 report](docs/MILESTONE_6_0A4_PRODUCTION_INSTALLER_INTEGRATION.md). |
| 6A.2 Simplified Installation and Prerequisite Management | **PASS for focused acceptance; ready for 6A.3.** | On the physical Moto G Power (2026), the local Android ARM64 package installed into a private isolated Termux runtime without changing production. Node 24/ABI 137, archive checksum, native modules, 33 migrations, seed data, SQLite integrity, managed startup/restart/stop, HTTP 200, Android Chrome Command Center/File Manager, 8 isolated storage roots with zero removable roots, existing-target refusal and final-confirmation cancellation passed. The previous 6A.1 isolated runtime and all production/user data remain. Offline startup was not tested to avoid disrupting production LAN; missing prerequisite installation still requires the user-confirmed Termux package repository. See [6A.2 report](docs/MILESTONE_6A2_SIMPLIFIED_INSTALLATION.md) and [installation guide](docs/ANDROID_INSTALLATION_GUIDE.md). |
| 6A.1 Clean Android Installation Acceptance | **Conditional PASS** on the physical Moto using package `a35452f` (SHA-256 `caf7fff8f0d5b2fbf2ca29626c9647587af7696bc9d62de4478318e6013c7411`). | Fresh isolated runtime passed checksum/extraction, native module loading, migrations and seed, SQLite integrity, managed Redis/web/worker, health, local frontend assets, Command Center, Settings and File Manager rendering. Runtime HOME/storage roots were isolated after a read-only root-discovery check; no removable-storage roots remained visible. Existing-target refusal left the test DB unchanged. Production stayed source-based at the same revision, health HTTP 200; isolated processes are stopped. Offline startup was not tested to avoid disrupting production LAN. See [6A.1 report](docs/MILESTONE_6A1_CLEAN_INSTALLATION_ACCEPTANCE.md). |
| 6A.4 Final Installation Footprint and Distribution | **CONDITIONAL PASS; ready for 6B planning.** | Built current source `85f4c82` on the Moto using Termux Node 24.23.0/ABI 137. The 143.5 MiB archive passed independent checksum, manifest, safe-path and Android ELF validation; logical payload 528.7 MiB, allocated extraction 710.5 MiB. It includes the `IconCpu` correction. Recommended 2 GiB free for core installation. The exact archive was not freshly installed; production remains `a35452f` unchanged. Fresh optional Maps/Translation/EmulatorJS/AI/Kolibri, true offline install, and optional failure/interruption checks remain outstanding. Fresh installer is not a production upgrade path. See [6A.4 report](docs/MILESTONE_6A4_FINAL_INSTALLATION_FOOTPRINT.md), [storage requirements](docs/OFFGRID_INSTALLATION_STORAGE_REQUIREMENTS.md), and [installation guide](docs/ANDROID_INSTALLATION_GUIDE.md). |
| 5O Easy Setup Modernization | Implemented in `16af862` and included in the Moto release `f5137e5`; production provisioning acceptance remains open. | Profiles, native service states, catalog-backed content selection, explicit review, unified physical storage/capacity, existing API provisioning and sequential progress are implemented. Helper tests passed 4/4; production build/typecheck passed at implementation. 5J.2 did not run a real content provision. See [5O report](docs/MILESTONE_5O_EASY_SETUP_MODERNIZATION.md) and [5J.2 report](docs/MILESTONE_5J2_FUNCTIONAL_ACCEPTANCE.md). |
| 5J.1 Acceptance Release Preparation | Deployed to the Moto at `f5137e5`; previous source retained. Plex availability checker and modernized login page are user-accepted. | Device build, LAN login response, HTTP 200 health, managed Redis/web/worker status and SQLite integrity passed; no migrations were run and the production environment file was preserved. The Android ARM64 archive (`143.4 MiB`, SHA-256 `b1f3fb69eacedba000d6b9285bf35b26820d4866b74ca2de23c3f73609cbbf48`) passed isolated online/offline startup and responsive desktop Chrome checks. Easy Setup production provisioning remains open; Android archive is an isolated-install prototype, and recovery is retained but not restore-test verified. See [5J.1 report](docs/MILESTONE_5J1_ACCEPTANCE_RELEASE_PREPARATION.md) and [acceptance matrix](docs/OFFGRID_CONSOLIDATED_ACCEPTANCE_MATRIX.md). |
| 5J.2 Consolidated Functional Acceptance | Partial; ready to proceed to 5J.3 with carryover items. | Focused tests passed for themes, Easy Setup helpers, AI API contracts with fake inference, Notes, File Manager special characters, PDF.js policies/ranges, Kolibri gateway policies and Retro Gaming. The Moto health check returned HTTP 200. Chif 5 Downloads failure remains unresolved; real production Easy Setup provisioning/AI, scanned PDF through the integrated route, and iPhone gameplay remain unverified. The narrow mobile header correction is in source only and is not deployed. See [5J.2 report](docs/MILESTONE_5J2_FUNCTIONAL_ACCEPTANCE.md) and [acceptance matrix](docs/OFFGRID_CONSOLIDATED_ACCEPTANCE_MATRIX.md). |
| 5J.3 Offline, LAN, Security and Storage Acceptance | Partial; accepted to proceed to 5J.4. | On the live `f5137e5` Moto, cache-disabled Chrome rendered twelve local routes with Wi-Fi/mobile data off and no active network; local MapLibre canvas rendered. Health and SQLite integrity passed. The registry showed internal and microSD assignments available/writable with deduplicated capacity; 51 focused tests passed. One explicitly approved managed Kolibri restart restored gateway listeners on `192.168.50.54`; native backends remained loopback-only. The patched Kolibri `0.20.0-beta1` runtime and helper match were verified, databases remained intact, and the owner confirmed Education loads in Mac Chrome. The exposed OFFGRID session's configured two-hour TTL is known, but token-specific invalidation was not independently verified; the owner confirmed Kolibri logout/login. True WAN-isolated LAN is deferred for lack of a test network; automatic network-change listener recovery is deferred to 7C; remaining physical playback/security checks carry to 5J.4. See [5J.3 report](docs/MILESTONE_5J3_OFFLINE_LAN_SECURITY_STORAGE_ACCEPTANCE.md). |
| 5J.4A / 5J.4A.1 Final Blocker Remediation | Release preparation complete; consolidated acceptance remains partial; **NO-GO** for package deployment. | 5J.4A.1 read-only checks confirmed Chif 5's completed microSD MP4 is 4,343,637 bytes, matches its content-addressed checksum and serves native ranges as HTTP 206 `video/mp4`. The Downloads-versus-Library playback defect remains user-confirmed but its authenticated failure path was not captured; root cause is unknown and no speculative fix was made. Previously exposed OFFGRID session invalidation remains unverified; TTL is not proof, and no sessions/secrets were changed. The `.git/index.lock` issue was the execution filesystem restriction (no stale lock); documentation was committed/pushed as `821062f3a06dee7f200d2a0c1ae79511300db6a4`. Candidate `a35452f` and production `f5137e5` are unchanged; no deploy or rollback. See [5J.4A report](docs/MILESTONE_5J4A_FINAL_ACCEPTANCE_PREPARATION.md) and [acceptance matrix](docs/OFFGRID_CONSOLIDATED_ACCEPTANCE_MATRIX.md). |
| 5J.4B Controlled Deployment and Conditional Functional Acceptance | **Deployed; conditional GO to 6A; consolidated acceptance remains partial.** Production source revision is `a35452f499538117374483e21d0d40764a9324a6`. | Health HTTP 200, SQLite integrity, managed Redis/web/worker, internal and microSD availability, mobile header asset, Kolibri LAN gateway authentication and loopback backend isolation passed. All existing OFFGRID file-store sessions were revoked through the Adonis store API; unauthenticated protected routes reject access. A disposable cross-origin mutation returned 403 without changing settings. Chif 5 Downloads playback is explicitly user-accepted as unresolved/deferred; file integrity, native HTTP 206 and prior Library playback remain verified. Same-origin CSRF-token rejection, LAN disable/re-enable, post-revocation authenticated Android lesson playback, and release restore rehearsal remain outstanding. No Kolibri restart/upgrade, migration or rollback occurred. See [5J.4B report](docs/MILESTONE_5J4B_FINAL_FUNCTIONAL_ACCEPTANCE.md). |
| 4F Document Intelligence and RAG | Deferred. | Preserve as future work; production RAG remains unimplemented. |
| 4G Final Android AI Verification | Deferred. | Physical force-kill/crash-recovery check remains open. |
| 5A Custom Local Service Cards and Plex Integration | Complete; Plex `/identity` availability and persistent unified ordering for built-in and custom dashboard cards deployed to Android and verified in Mac Chrome over LAN. Mixed ordering survived refresh and browser-initiated restart; default order restored. | Touch-drag was verified in browser viewport at desktop size; physical Android touchscreen drag was not separately exercised. |
| 5B.1 Native File Sharing Compatibility Assessment | Complete; Copyparty v1.20.29 passed native Termux ARM64 execution, localhost serving, disposable file operations, 64 MiB HTTP upload/download, and symlink boundary checks. | Android Chrome large upload/resume acceptance was completed in 5B.2. Physical storage scope/access details are in 5B.3. |
| 5B.2 Native File Sharing Integration | Complete on macOS and physical Android. Mac build/typecheck and 16 unit/13 production tests passed; isolated Android production suite passed 13/13. User browser upload acceptance, service lifecycle/restart persistence, LAN refusal/restoration, offline up2k transfers, SQLite/content preservation and fresh Kiwix/maps/CyberChef/AI checks passed. | Removable-SD and advanced media playback/transcoding checks were deferred into 5B.3 and future enhancements respectively. |
| 5B.3 External SD Card and Multi-Storage Support | Approved and complete. Moto exFAT SD `FF72-BBDE` is 461.2 GiB total/55.6 GiB available through Termux's scoped app-specific external alias. | Physical reboot/eject/reinsert and read-only-card checks were not performed. Replaced/disconnected storage behavior is covered by focused tests. See [report](MILESTONE_5B3_STORAGE.md). |
| 5B.4A Simplified Native File Manager Assessment | Complete on macOS. Recommended a native React/Inertia UI backed by an authenticated, CSRF-protected AdonisJS streaming file API using centralized storage assignments. A disposable 32 MiB filesystem/stream exercise passed matching SHA-256 through upload-style streaming, copy and move. | Production File Sharing destination and Copyparty remain unchanged. No HTTP or Android verification was performed. 5B.4B implementation and 5B.4C physical/offline verification are pending approval. See [assessment](docs/MILESTONE_5B4A_NATIVE_FILE_MANAGER.md). |
| 5B.4B Native OFFGRID File Manager | Complete on macOS. The File Sharing dashboard card opens the native `/files` interface, backed by the existing storage assignments and protected API. Browsing, bounded listings, search/sort, folder operations, multi-select copy/move/delete, raw streaming uploads/downloads, cancellation/retry and responsive grid/list views are implemented. Copyparty and its protected gateway remain available through Advanced File Manager. Typecheck/build, four focused service tests and one isolated production HTTP test passed, including 8 MiB upload/download SHA-256, partial-upload cleanup, disconnected-SD handling, conflicts and symlink escape rejection. | Physical storage navigation corrections and focused Moto/Mac LAN verification are recorded in 5B.4C.1. See [implementation report](docs/MILESTONE_5B4B_NATIVE_FILE_MANAGER.md). |
| 5B.4C.1 File Manager storage navigation and microSD access | Complete on macOS and physical Android. Commit `155b11572fd086653053a60fac5ebd3eb2c16036` groups 12 authorized roots by three storage locations and exposes only the verified removable `/ROMS` folder through existing scoped access. Moto and Mac Chrome browsed the SNES, Genesis and NES folders; a disposable SD upload/download matched SHA-256 and was removed. Health HTTP 200, SQLite integrity, and unchanged storage assignments passed. | SD root remains intentionally hidden. Configured Books roots were empty; radio-off, removal/reinsertion and full-device reboot checks remain unperformed. See [verification report](docs/MILESTONE_5B4C1_FILE_MANAGER_STORAGE.md). |
| 5B.4C.2 Unified OFFGRID storage architecture audit | Complete; read-only source and live Moto review. Confirmed two physical volumes, three logical storage locations, and that Retro Gaming automatically scans removable `/ROMS` even though it is not in ROM assignments. The File Manager independently adds the resolver result; Copyparty does not. No assignments, files, services, permissions, or records changed. | Findings informed 5B.4C.3. See [audit](docs/MILESTONE_5B4C2_UNIFIED_STORAGE_AUDIT.md). |
| 5B.4C.3 Unified storage resolution and explicit content assignments | Complete on macOS, not deployed to Android. Physical capacity is grouped once; service directories and File Manager authorization roots are distinct; legacy removable `/ROMS` is migrated to a visible assignment preserving its stable ID, and unassignment stops hidden scans. Copyparty scope remains unchanged. Focused storage/File Manager/Copyparty suites passed 14/14, production HTTP test passed, typecheck and build passed. EmulatorJS library migration test passed; one separate style assertion failed because it expects a value absent from the preexisting user-modified Retro Gaming stylesheet. | 5B.4C.4 remains for the user-facing physical-volume navigation, explicit directory authorization picker, Quick Access and breadcrumbs. Physical Moto validation remains pending. See [implementation report](docs/MILESTONE_5B4C3_UNIFIED_STORAGE_IMPLEMENTATION.md). |
| 5B.4C.4 Unified storage, File Manager and Storage Settings interfaces | Complete on macOS; not deployed to Android. File Manager navigation groups logical roots under physical volumes, reports capacity once, adds authorized-root Quick Access and storage-aware breadcrumbs. Storage Settings shows explicit active assignments, including removable `/ROMS`, with Add/Remove/Reassign controls. A shared folder picker browses only safe directories; additional File Manager authorization is separately confirmed and revocable. Service assignments alone do not grant access, and Copyparty scope is unchanged. Focused storage/File Manager/Copyparty suites passed 16/16; production build, typecheck and isolated production HTTP passed. | Live browser screenshots at 390/768/1440 were blocked because the sandbox rejected the local app listener (`EPERM`); no screenshots or visual pass are claimed. Physical Moto verification is next in 5B.4C.5. See [interface report](docs/MILESTONE_5B4C4_STORAGE_INTERFACES.md). |
| 5C.1 EmulatorJS Compatibility and Architecture Assessment | Complete and approved. Android fresh-query/empty-cache offline NES and Mac empty-cache/external-HTTPS-blocked NES, Genesis and GBA passed. SNES core loaded but remained black. | See [assessment](MILESTONE_5C1_EMULATORJS.md). The pinned release has only `snes9x`; test another redistributable SNES ROM before claiming compatibility. WAN-isolated LAN was assigned to 5C.5 and is deferred. |
| 5C.2 Native EmulatorJS Installation and Offline Browser Player | Approved and complete on macOS and physical Android. Hash-pinned release persisted across normal restart; offline Android gameplay was confirmed for NES, SNES, Genesis and GBA, with GB/GBC rendered. | WAN-isolated LAN is deferred with 5C.5; audible-output acceptance remains unverified. Broad service regressions are deferred to 5J. See [5C.2 report](MILESTONE_5C2_EMULATORJS.md). |
| 5C.3 Retro Gaming Library, ROM Discovery, Artwork and Search | Deployed and targeted verification complete on macOS and physical Android. The 402-game SD collection has 201 SNES and 201 Genesis entries. Artwork improved from 57/402 (14.2%) to 324/402 (80.6%): 178 SNES and 146 Genesis, with strategy counts and the 78 remaining titles recorded in the report. The dedicated fullscreen toolbar has been deployed: Back to Library on the left, Fullscreen/Exit Fullscreen on the right, with the entire emulator shell in fullscreen. Focused player tests (2/2), production build and typecheck passed. | Android manual fullscreen acceptance is pending. WAN-isolated LAN, SD removal/reboot, and 5C.4 remain deferred. See [5C.3 report](MILESTONE_5C3_RETRO_LIBRARY.md). |
| 5C.4 Retro Gaming follow-on | Deferred by user. Existing implemented functionality remains available. | No further work until rescheduled. |
| 5C.5 WAN-isolated LAN acceptance | Deferred by user. | Keep outstanding acceptance item recorded; no router or unrelated network was changed. |
| 5D.1 Offline Language Translation Compatibility Assessment | Complete; physical Moto localhost/offline tests passed for EN↔ES, EN↔FR and EN↔DE. Static translatasm/Bergamot is recommended; packs were served from internal shared storage and the app-specific SD alias. | Assessment only; no permanent integration. See [report](MILESTONE_5D1_TRANSLATION.md). |
| 5D.2 Translation Engine Integration and Language Pack Management | Approved and complete on macOS and physical Android. Bergamot 0.4.9, all six verified packs, SD storage, progress/cancel/retry, management persistence, and local serving passed. | Offline ZIP import was not repeated on Android; macOS/service-level import validation and unit coverage remain recorded in [5D.2 report](MILESTONE_5D2_TRANSLATION.md). |
| 5D.3 Offline Translation Interface | Approved and complete on macOS and physical Android. Six direct directions and the English pivot, progress/cancellation, swap/copy/clear, offline readiness, and responsive layouts passed. | History/favorites remain deferred with no schema changes. See [5D.3 report](MILESTONE_5D3_TRANSLATION_INTERFACE.md). |
| 5D.4 Physical Android Deployment and Offline Translation Verification | Complete on Moto G Power (2026). Six local packs remain installed on SD; Android Chrome passed six directions with radios off, pivot, controls, cold-cache localhost loading, and manager persistence. Mac Chrome passed LAN translation and pack controls. | Wi-Fi, mobile-data setting, airplane mode and auto-rotate were restored. True WAN isolation was not performed at the router; no external request occurred in the tested browser sessions. See [physical report](MILESTONE_5D4_TRANSLATION_ANDROID.md). |
| 5E Offline Music Player | Deferred by user. | Preserve as future work. |
| 5F.1 Offline Books and Documents Compatibility Assessment | Complete and approved. | Physical compatibility assessment is in [5F.1 report](MILESTONE_5F1_DOCUMENTS.md). |
| 5F.2 Offline Books and Documents Integration | Approved and complete on macOS and physical Android. | Local PDF.js 6.5.438 and Foliate-js work offline on the Moto. See [5F.2 report](MILESTONE_5F2_DOCUMENTS.md) and [5F.4 physical report](MILESTONE_5F4_DOCUMENTS.md). |
| 5F.3 Document Library and Reading Experience | Approved and complete on macOS and physical Android. | Responsive library, local covers, filters/sorting, direct multi-volume reads and persistent PDF/EPUB positions were deployed. Focused tests passed 6/6. See [5F.3 report](MILESTONE_5F3_DOCUMENTS.md) and [5F.4 physical report](MILESTONE_5F4_DOCUMENTS.md). |
| 5F.4 Physical Android Deployment and Offline Document Reader Verification | Targeted physical verification complete on Moto G Power (2026). | Build, health, focused tests and SQLite integrity passed; cold-cache offline Android readers and Mac Chrome LAN passed. Integrated Android scanned-PDF rendering, some secondary PDF controls, physical SD disconnect and router WAN isolation remain unverified/deferred. See [5F.4 report](MILESTONE_5F4_DOCUMENTS.md). |
| 5G Offline HTML5 Games | Deferred by the user. | Preserve as future work; no implementation begun. |
| 5H.1 Native Kolibri compatibility assessment | Complete for review. | Native startup, offline navigation, SD content path and a disposable theme hook passed. Public channel import failed; lesson and exercise verification remains open. See [assessment](docs/MILESTONE_5H1_KOLIBRI_COMPATIBILITY.md) and [Easy Setup audit](docs/EASY_SETUP_COMPATIBILITY_AUDIT.md). Production integration is complete in 5H.2; see the [integration report](docs/MILESTONE_5H2_KOLIBRI_NATIVE_INTEGRATION.md). |
| 5H.4C Kolibri content rendering and cross-origin compatibility | Targeted gateway correction `a92ceb4` deployed and verified. | Seven focused tests, typecheck, builds, Moto/LAN health and SQLite integrity passed. Same-origin route forwarding and write/cross-site rejection passed. Actual local lesson playback and offline acceptance remain unverified because the learner Library is empty. See [5H.4C report](docs/MILESTONE_5H4C_KOLIBRI_CONTENT_COMPATIBILITY.md). |
| 5H.4D Kolibri remote library connectivity and content playback | Investigation complete; no application changes required. | Studio connection and catalog discovery worked. The actual Kolibri 0.19.5 importer accepts schema 5, but the tested Studio item supplied schema 6 and failed before resource transfer. The deployed app remains `a92ceb4`. Actual resource playback, SD download completion, and cold-cache offline rendering remain unverified pending a compatible Kolibri/Studio release. See [5H.4D report](docs/MILESTONE_5H4D_KOLIBRI_REMOTE_LIBRARY_COMPATIBILITY.md). |
| 5H.4E Kolibri upstream content schema compatibility | Complete; superseded by the beta1 physical evaluation. | Beta0 source review correctly identified schema 6 support; 5H.4F records physical beta1 results. Production remains on Kolibri 0.19.5. |
| 5H.4F Kolibri 0.20 beta physical compatibility | Isolated Moto evaluation complete; production adoption not approved. | Official beta1 installed natively and imported one schema 6 GDL book to SD; Android Chrome rendered it cold-cache offline. Two previously failing remote media items streamed. Other channels, offline videos/exercises/simulations, populated progress migration, OFFGRID embedding/security/theme and Mac LAN remain unverified. Testing a beta-imported DB on 0.19.5 failed a content-node query (`no such column: content_localfile.file_size`), so downgrade requires restoring the pre-upgrade DB and matching content backup. Beta and fixtures were removed; production 0.19.5 and app `a92ceb4` remain unchanged. See [5H.4F report](docs/MILESTONE_5H4F_KOLIBRI_BETA_COMPATIBILITY.md). |
| 5H.4G Kolibri beta integration and upgrade readiness | Focused isolated assessment complete; beta1 not approved for production. | Three-origin preview, Android/Mac LAN browsing, beta theme synchronization, offline SD video and exercise, learner activity persistence, populated disposable migration and snapshot rollback passed. Authenticated LAN, actual production CSRF/gateway integration, OFFGRID-initiated restart and LAN toggles remain unverified. Production Kolibri 0.19.5 and app `a92ceb4` are unchanged. See [5H.4G report](docs/MILESTONE_5H4G_KOLIBRI_BETA_INTEGRATION_READINESS.md). |
| 5H.4G.1 Final Kolibri beta integration verification | Blocked for review; no production changes. | Actual OFFGRID runtime could not be isolated because Kolibri gateway/backend ports are fixed and used by production; native install/status remain pinned to 0.19.5. Actual auth, CSRF, LAN controls and lifecycle remain unverified. Existing gateway policy tests passed 7/7. See [5H.4G.1 report](docs/MILESTONE_5H4G1_KOLIBRI_FINAL_INTEGRATION.md). |
| Production post-reboot recovery (maintenance) | Recovered on the Moto; awaiting user review. | Missing `~/.nomad_env` sent the launcher to a new empty `~/nomad` database, breaking `kv_store` readiness and Kolibri discovery. Restored the persisted production root `~/nomad-m2b`; health, both database integrity checks, Kolibri 0.19.5, offline startup, and Mac Chrome LAN rendering passed. Beta1 remains uninstalled and 5H.4H remains paused. See [recovery report](docs/OFFGRID_POST_REBOOT_RECOVERY.md). |
| 5H.4H.1 Kolibri beta content gateway compatibility | Incomplete; beta retained with no rollback. | Moto runs OFFGRID `805e59f` / Kolibri `0.20.0-beta1`; HTTP health 200 and Mac LAN channel library load. The imported “My Juffrou” H5P reader remains blank after a narrow checksum-content route allowance. Exact failing URL/headers/403 rule, Android reader, cold-cache offline, and remaining auth/CSRF/LAN/lifecycle checks are open. Original passwordless/LAN-enabled preferences restored; verified snapshot and 0.19.5 runtime retained. See [5H.4H.1 report](docs/MILESTONE_5H4H1_KOLIBRI_PRODUCTION_ADOPTION.md). |
| 5H.4H.2 Kolibri reader diagnostics | Incomplete; read-only investigation. | Frame hierarchy confirmed, but exact failing request and 403 rule remain unknown. Mac Chrome DevTools trace was unavailable through the browser control, and temporary ADB forwarding to the app health listener failed; the forward was removed. No production changes occurred. Content files/metadata and direct native rendering remain uninspected. See [5H.4H.2 report](docs/MILESTONE_5H4H2_KOLIBRI_READER_DIAGNOSTICS.md). |
| 5H.4H.3 Production content compatibility matrix | Partial; beta1 retained. | Current Mac Chrome LAN session showed Education Operational, Kolibri Home/GDL library, and a blank `My Juffrou` reader. GDL was the only installed channel; 175 remote channels were listed as requiring Internet to browse/download. No new sample resources were selected/downloaded, so video, PDF, simulation and production exercise behavior remain untested. No gateway or production changes. See [5H.4H.3 report](docs/MILESTONE_5H4H3_KOLIBRI_CONTENT_COMPATIBILITY_MATRIX.md). |
| 5H.4H.4 Prefixed content gateway | Acceptance open | [H5P and thumbnail results](docs/MILESTONE_5H4H4_KOLIBRI_PREFIXED_CONTENT_GATEWAY.md) |
| 5H.5 Education Platform final acceptance | Incomplete | User confirmed Mac Chrome LAN PASS for My Juffrou, Listen, Watch, Practice and Create. Android browser and cold-cache offline verification, session invalidation and remaining security/lifecycle checks remain open. See [acceptance report](docs/MILESTONE_5H5_KOLIBRI_FINAL_ACCEPTANCE.md) and [5H.5C deployment report](docs/MILESTONE_5H5C_KOLIBRI_REMOTE_URL_PRODUCTION.md). |
| 5H.5A Content delivery | Investigation open | [Remote prefix and integrity findings](docs/MILESTONE_5H5A_KOLIBRI_CONTENT_INTEGRITY.md). All 14 available files verified. Chif 5 plays from Library. Downloads launch remains unresolved. |
| 5I.1 FlatNotes Native Termux Compatibility Assessment | Complete; FlatNotes dependency findings remain valid, but integration was superseded by native Notes. | See [5I.1](MILESTONE_5I1_FLATNOTES.md) and replacement architecture in [5I.2](MILESTONE_5I2_NOTES.md). |
| 5I.2 Markdown Editor and Native Notes Architecture Assessment | Complete; awaiting review. | MDXEditor 4.3.4 prototype passed focused Android localhost/offline and Mac Chrome LAN editing; native implementation not started. |
| 5I.3 Native N.O.M.A.D. Notes Implementation | Complete. | macOS build, typecheck and focused tests passed; Android fixes and verification are recorded in [5I.4 report](MILESTONE_5I4_NOTES.md). |
| 5I.4 Physical Android Notes Deployment and Offline Verification | Complete with limitation. | Android localhost/offline, touch editing, checklist, restart persistence, health and SQLite checks passed. Mac Chrome used USB forwarding; direct LAN access was not confirmed due VPN routing. See [report](MILESTONE_5I4_NOTES.md). |
| 5I.5 Retro Gaming Interface Consistency and AI Chat Recovery | Deployed; iPhone acceptance pending. | Pinned v4.2.3 source identifies the menu trigger as parent-level compatibility `mousemove` and non-touch `click`; the player intercepts only at `#game`, retains child controls and exposes the native menu through a dedicated toolbar button. iOS WebKit now waits for readiness and provides a trusted Tap to Play gesture that starts the upstream control and resumes audio; Android keeps automatic startup. The Moto launched an SD-hosted game on first tap; a blank-area touch left the menu closed and the explicit menu button opened/closed it. Local Safari/WebKit fake-loader testing exercised Tap to Play and the start callback, not real game audio/gameplay. Diagnostics are optional, local-only, bounded, copyable and documented for user iPhone testing. Android served `player.js` with no-store and a hash matching the Mac build; health and SQLite integrity passed. Build, typecheck, syntax and 18 focused tests passed. Physical iPhone first launch and blank-touch menu behavior remain unresolved pending user confirmation. See [report](MILESTONE_5I5_MAINTENANCE.md). |

[Modernization plan](MODERNIZATION_PLAN.md) · [Dependency audit](DEPENDENCY_AUDIT.md) · [Android compatibility and checks](ANDROID_COMPATIBILITY.md)

Milestone 5B.2 implementation and final physical results are documented in [MILESTONE_5B2_FILE_SHARING.md](MILESTONE_5B2_FILE_SHARING.md). Copyparty remains installed, enabled and operational. See [5B.3 storage assessment and implementation](MILESTONE_5B3_STORAGE.md) for SD support status. See the [5C.1 assessment](MILESTONE_5C1_EMULATORJS.md) and [5C.2 implementation report](MILESTONE_5C2_EMULATORJS.md) for EmulatorJS validation. 5C.5 WAN-isolated LAN acceptance is deferred by the user; fullscreen user acceptance remains outstanding separately in the 5C.3 report. See [5D.1 translation compatibility results](MILESTONE_5D1_TRANSLATION.md).

Milestone 5E (Offline Music Player) remains deferred. Milestones 5F.2–5F.4 are complete through targeted physical Android verification. The Moto runs local PDF.js and Foliate-js readers with storage-backed discovery, local cover/metadata caching, protected streamed/range delivery, searchable library controls and persisted PDF/EPUB positions. Commit `9997309` deployed using reused Android dependencies. Fresh cache-disabled Android Chrome loaded the library, PDF.js and illustrated EPUB over localhost with radios off; the 103 MiB PDF used byte ranges; Android fullscreen worked; Mac Chrome over LAN reopened an SD EPUB after application restart. Fixture files/metadata were removed, Books/Documents assignments were restored, SQLite integrity returned `ok`, and network/rotation settings were restored. Build, typecheck and six focused tests passed. Integrated Android scanned-PDF rendering, selected secondary controls, physical SD disconnect and router-level WAN isolation remain explicitly unverified/deferred in [5F.4 report](MILESTONE_5F4_DOCUMENTS.md). Do not begin 5G until reviewed.


## Milestone 2 verification

Apple Silicon macOS with Node 24.23.0, npm 11.20.0 and Redis 7.2.13. Clean install and native SQLite compilation passed with an empty Node headers cache. Build and TypeScript check passed. Japa ran four tests with four passes. The separate production suite ran four tests with four passes. The suite uses a disposable database, private temporary directories and loopback Redis. Docker was absent. All four production tests also passed against a standalone bundle installed with `npm ci --omit=dev`, with outbound connections blocked and only loopback allowed. The real terminal enrollment command completed without echoing the password.

Production migrations and seeding completed with Redis stopped. SQLite integrity returned `ok`. The suite checked local assets, first-run enrollment gating, login, CSRF rejection, API authorization, session invalidation and login throttling. HTTP and worker SIGINT/SIGTERM checks passed. Restarting the HTTP process retained its application key and SQLite fixture. Legacy installed rows were preserved while native mode reported the matching services as unavailable. A real existing user installation was not migrated during the tests.

npm audit moved from 74 to 19 affected package records (190 to 28 distinct advisory URLs). No critical records remain. The three remaining high records concern the Lucid factory dependency and Node-gyp's nested tar. See [dependency audit](DEPENDENCY_AUDIT.md) for production and development breakdowns, blockers and upgrade decisions.

## Pending platform verification

ADB enumerated no Android devices. Native Termux compilation, physical LAN access and screen-off behavior remain open. The preliminary bootstrap and [exact Termux test procedure](ANDROID_TESTING.md) are available. Linux runtime and the legacy Docker adapter were not exercised. Full optional service integration belongs to Milestone 3 and awaits approval.

## Milestone 2B device checkpoint

An authorized Motorola Moto G Power (2026), Android 16 and ARM64, was discovered over USB ADB. The committed source archive was transferred and its checksum matched on the device. Installation from the Termux app context and production acceptance checks are pending. See the [Android verification report](ANDROID_VERIFICATION_REPORT.md).

The first physical install confirmed Node.js 24.23.0 after a full Termux package upgrade and revealed a missing Android ARM64 SWC artifact during Ace bootstrap. The loader now uses TypeScript on every host, with a runtime decorator metadata preflight. The corrected build and all eight tests passed on macOS. Physical acceptance awaits the corrected Termux run.

The `8738e9e` production build passed on physical ARM64 Android. An `EACCES` hard-link failure then blocked initialization. The credential fix is ready for a repeat run using the existing data profile. Milestone 2B remains open.

The core now defaults to passwordless loopback on fresh installs and retains authentication on existing enrolled profiles. **Settings → Access** controls passwords, authentication and LAN exposure; passwordless LAN access requires confirmation. The dependency manifests are unchanged, and the Termux `rebuild` command can reuse existing native dependencies. The macOS compiler preflight, build and eleven tests passed. The physical runtime checkpoint is still open.

The operator confirmed the `e79fd43` lightweight update and dashboard on physical Android. USB HTTP health, unauthenticated dashboard/API, locally served assets, unsupported-service indicators and default Wi-Fi refusal passed. A USB disconnect interrupted remaining runtime tests. See the [physical verification matrix](ANDROID_VERIFICATION_REPORT.md). Milestone 3 remains paused.


## Milestone 2B complete

The physical `e79fd43` Termux core passed SQLite integrity and restart persistence, Redis operation, authentication off and on, graceful shutdown and restart, offline startup and local assets, explicit passwordless LAN and restoration to loopback. Device and resource measurements are recorded in the [physical verification report](ANDROID_VERIFICATION_REPORT.md). All eleven macOS regression tests passed. Milestone 3 is awaiting approval.

## Milestone 3A verification checkpoint

The native Termux Kiwix adapter, Command Center controls, persistent ZIM integration, optional LAN reader, and download validation are implemented. The macOS typecheck, production build, and eleven existing regression tests passed. A checksum-verified archive is ready for the connected phone. The existing verified core still responds while the phone is locked. Physical Kiwix package installation, lifecycle, browsing, search, offline/LAN behavior and resource checks remain open. Maps and CyberChef follow the physical Kiwix gate. See the [Kiwix guide](NATIVE_KIWIX.md).

## Milestone 3B physical verification

The phone built and ran `e0d9b37` in the existing Termux profile using the existing Android dependencies. Legacy and v4 Florence maps rendered online and offline on Android. Kiwix continued serving local content, map and ZIM checksums matched across restarts, and SQLite integrity passed. Direct Mac Wi-Fi rendering, authentication, explicit passwordless LAN and a restart back to loopback each passed. The [physical verification report](ANDROID_VERIFICATION_REPORT.md#milestone-3b-physical-android-verification) records the final access policy and device measurements.

## Milestone 3C macOS verification

The Command Center installs and serves the verified static CyberChef 11.7.0 release. Both the GitHub download and offline ZIP import passed on macOS. Chrome completed Base64, URL and hexadecimal conversions, SHA-256, JSON formatting, gzip compression and decompression, and a multi-operation recipe with external requests blocked. [CyberChef installation and offline use](NATIVE_CYBERCHEF.md)

## Browser restart and Milestone 3C Android verification

Milestone 3C and browser restart controls are complete. On December 8, 2026, five consecutive browser-initiated restarts passed on the Moto G Power (2026): two Save & Restart access changes, Mac Chrome restart and reconnection, Android Chrome restart and reconnection, and restart with Wi-Fi/mobile data disabled. Final settings were LAN enabled and authentication disabled; the LAN-enabling Save & Restart included explicit passwordless access confirmation. The active socket was `0.0.0.0:8080`, Mac Chrome reached the Command Center over Wi-Fi, and there was no pending restart. The single web, worker, Redis and Kiwix processes remained healthy without duplicates or an orphan restart helper. Fresh SQLite integrity returned `ok`; Kiwix, legacy and Protomaps v4 archives, and CyberChef 11.7.0 remained available. Detailed observations and test results are in the [physical verification report](ANDROID_VERIFICATION_REPORT.md#browser-restart-controls-final-physical-verification). At the time of that checkpoint, Milestone 4A compatibility audit was documented and native AI implementation had not started.


## Milestone 4A AI compatibility audit

Milestone 4A.1 architecture audit and 4A.2 physical runtime evaluation are complete for the `modernize-termux` baseline at `03f5c4c`, using upstream Project N.O.M.A.D. `v1.35.2` as the feature parity baseline. The [Milestone 4A report](MILESTONE_4A_AI_COMPATIBILITY.md) contains the source inventory, feature gates and Android ARM64 benchmark evidence. The Android runtime profile and application data remained unchanged by 4A.

## Milestone 4B native inference integration

The native llama.cpp adapter is implemented and verified on macOS. It preserves the current chat UI, API response/SSE shapes, SQLite conversations, Docker Ollama path and configured remote backend. The Mac run used llama.cpp 1.1.1, the benchmark-recommended 1.5B Q4_K_M model and Nomic 768-dimensional embeddings from a temporary profile. Chat streaming, cancellation recovery, loopback binding, context checks, idle unload, process serialization and shutdown are covered by production integration tests. Build, typecheck, unit tests and the complete production suite pass. Full results and operating instructions are in [NATIVE_AI_RUNTIME.md](NATIVE_AI_RUNTIME.md); 4A measurements and the updated feature parity matrix are in [MILESTONE_4A_AI_COMPATIBILITY.md](MILESTONE_4A_AI_COMPATIBILITY.md).

Milestone 4B is complete on macOS and physical Android. On the Moto G Power (2026), native llama.cpp 1.1.1 ran Qwen2.5-1.5B Q4_K_M at the recommended 512-token context and two CPU threads, completed offline chat, streaming, cancellation recovery, persisted chat and 768-dimensional Nomic embeddings, and rejected oversized prompts without truncation. Idle unload and serialized requests passed. A restart during an active stream exposed and then verified a fix that interrupts the managed inference child before web shutdown. Android Node 24 production build/typecheck passed; all four unit and 13 production tests passed. Existing Kiwix, both PMTiles schemas, CyberChef, SQLite integrity and installed-content preservation passed regression checks. LAN remains enabled and authentication disabled under the existing authorization; Wi-Fi and mobile data were restored. Native RAG/vector storage, vision/tool calls and production document ingestion remain deferred. No runtime profile, credentials or existing app data were reset or replaced.

## Milestone 4C native AI model management — macOS and physical Android complete

Milestone 4C is implemented and verified on macOS on `modernize-termux`, based on the existing 4B native inference adapter. The original Models settings page is reused: native mode adds an upstream-pinned GGUF catalog, local import, installed model discovery and metadata, full SHA-256 verification, streaming downloads with progress/cancel and range resume, free storage/memory reporting, default chat/embedding selection, context/thread controls, and confirmed removal. Docker and remote backend workflows remain on their existing paths. The browser uses authenticated, CSRF-protected Command Center endpoints; model inference stays loopback-only and this feature introduces no persistent service.

The official pinned Nomic Embed Text v1.5 Q4_K_M file (84,106,624 bytes) downloaded in 59 seconds in an isolated temporary directory and matched SHA-256 `d4e388894e09cf3816e8b0896d81d265b55e7a9fff9ab03fe8bf4ef5e11295ac`. The default unit suite passed 9 tests; with the optional network-dependent pinned-source download smoke test enabled, all 10 passed. The production integration suite passed 13 tests, and the production build and typecheck passed. Tests cover resumable/canceled transfers, atomic install, insufficient storage, invalid/corrupt imports, metadata, selected embedding model, inference using an imported model, active-model unloading on removal, and the protected API. Detailed behavior and reproducible verification are documented in [NATIVE_AI_RUNTIME.md](NATIVE_AI_RUNTIME.md); the feature parity matrix is updated in [MILESTONE_4A_AI_COMPATIBILITY.md](MILESTONE_4A_AI_COMPATIBILITY.md).

The physical Android verification was completed on December 9, 2026. Commit `c147ae8` is running in the existing Termux profile. In addition to model discovery, catalog metadata, download cancel/resume and checksum, 0.5B/1.5B chat, Nomic 768-dimensional embeddings and offline inference, Mac Chrome completed a 491 MB local GGUF upload and the original chat UI returned real model output. A 300-sample Android memory window showed 3.0–3.3 GiB available and a 224.5 MiB peak Node RSS; the sample overlaps subsequent inference, so it is not an isolated upload peak. A browser-initiated restart preserved the uploaded model and defaults. While the imported model was active, confirmed removal succeeded; it disappeared from the inventory and the inference process unloaded. Fresh Kiwix, legacy/v4 Florence maps, offline CyberChef Base64, SQLite integrity and content hashes passed. A low-storage state was not artificially created on the phone; deterministic insufficient-storage rejection is covered in the automated unit suite. LAN is enabled and authentication disabled; Wi-Fi and mobile data are restored. The Android force-kill crash recovery check remains for Milestone 4G. Milestone 4D and production RAG have not started. See the [physical verification report](ANDROID_VERIFICATION_REPORT.md#milestone-4c-native-model-management-physical-android-verification-december-9-2026).

## Shared sidebar layout correction (December 10, 2026)

The shared Settings and Docs layouts now reserve the fixed 288px desktop sidebar and allow content to shrink with `min-w-0`; page-specific duplicate offsets were removed. This resolves the Service Cards overlap and aligns modernization pages with the original N.O.M.A.D. sidebar behavior. Mac Chrome over LAN audited 20 routes at six viewport widths (120 combinations) with no horizontal overflow; the mobile drawer opened and dismissed correctly. A narrow installed-model table and long model revisions are contained at mobile widths. Mac focused test, typecheck and production build passed. The update was deployed to the Moto using its existing Termux dependencies; Android build, health and SQLite integrity passed. The Retro Gaming fullscreen implementation and all service data/settings were left unchanged.

## Copyparty multi-storage startup correction (December 13, 2026)

The Moto's Books category had both Android shared storage and removable SD assigned. N.O.M.A.D. mounted both at `/External/books`, which Copyparty v1.20.29 rejects in `AuthSrv._map_volume()` as multiple filesystem paths at one destination. Both source directories were accessible and writable; the failure was a duplicate virtual mount path. Commit `d21d736` gives each location a distinct stable mount path, reports unavailable volumes without changing their assignments or falling back internally, and retains Copyparty stdout diagnostics. It is deployed and verified on the Moto: health/SQLite passed, SD and Android-shared mounts responded through the LAN gateway, a disposable SD upload/download matched SHA-256 and was deleted, the browser-initiated restart recovered with File Sharing still running, and one loopback-bound Copyparty process remained. Full evidence is in [the Copyparty volume initialization report](admin/docs/native-copyparty-volume-initialization.md).

## Operation OFFGRID rebranding (December 14, 2026)

The approved identity is **Operation OFFGRID — Digital Basecamp**, tagline **Always Operational.** RB.1–RB.5 are complete on macOS; Android deployment and visual acceptance remain in RB.6. RB.4A styled Retro Gaming, Books & Documents, Notes, and Offline Translator. RB.4B styled AI chat, maps, Settings and Documentation. RB.4C used supported/scoped theme hooks for Copyparty, MDXEditor and PDF.js while other integrations retain their upstream-native themes or scoped wrappers. For RB.5, the shared logo component and browser/PWA identity now use the user's supplied transparent lockups and compass icons. Public README, in-app About & Legal, contribution, installation, security and help docs identify the independent fork and current capabilities. The original Apache 2.0 license and Crosstalk copyright remain; package names and Termux/database/storage identifiers were not renamed. The update/release and mailing-list screens explicitly identify their upstream Project N.O.M.A.D. endpoints. Focused tests, typecheck and production build results are in [RB.5 report](admin/docs/MILESTONE_RB5_IDENTITY.md). Physical Android acceptance and service-level visual review remain deferred to RB.6; no Android deployment was made for RB.5. See [RB.1](docs/MILESTONE_RB1_BRANDING.md), [RB.2](docs/MILESTONE_RB2_DESIGN_SYSTEM.md), [RB.3](docs/MILESTONE_RB3_COMMAND_CENTER.md), [RB.4A](docs/MILESTONE_RB4A_SERVICE_INTERFACES.md), [RB.4B](docs/MILESTONE_RB4B_SYSTEM_INTERFACES.md), [RB.4C](docs/MILESTONE_RB4C_THIRD_PARTY_INTERFACES.md), [brand guide](docs/OPERATION_OFFGRID_BRAND_GUIDE.md), [rebranding plan](docs/REBRANDING_PLAN.md) and [roadmap](MODERNIZATION_PLAN.md#approved-operation-offgrid-rebranding-track--2026-12-13).


Operation OFFGRID RB.6 is deployed to the Moto as `d307af0` after the RB.5 baseline `9fdab0d`; the focused Copyparty mobile uploader correction is separately committed. Android health, SQLite integrity, offline localhost branding, LAN Command Center, preserved settings/storage, and physical uploader rendering passed. Integrated checks for service actions, dark/light persistence and iPhone acceptance remain pending, so RB.7 has not started. See [RB.6 deployment report](docs/MILESTONE_RB6_ANDROID_DEPLOYMENT.md).

## Milestone 5B.4C.5 — Unified storage physical acceptance

The Moto G Power (Android 16) runs `30a377a` with the existing Termux dependencies. The explicit microSD ROM assignment, physical storage grouping, File Manager permissions, cross-volume transfers, offline browsing and SD game launch passed. A browser restart preserved the migrated configuration, health and SQLite integrity. LAN remains enabled and authentication disabled. See the [verification report](docs/MILESTONE_5B4C5_UNIFIED_STORAGE_VERIFICATION.md) for screenshots, rollback details and deferred physical reliability tests.


## Milestone 5B.4C.6 — Unified mapping and Quick Access

Complete. The user confirmed through MacDroid that the populated Books
collection resides on Android internal shared storage at
`/storage/emulated/0`. This agrees with the physical audit and the
Internal Storage breadcrumb. The configured microSD Books folder was empty.
The accepted application revision remains `eb2503f`. The library indexed
2,753 of 2,756 EPUBs, and the grouped Quick Access and restart checks passed.
See the [correction report](docs/MILESTONE_5B4C6_BOOKS_STORAGE_CORRECTION.md)
for the audit, screenshots and verification results.

## Milestone 5L — Data Tools visual integration

Complete. CyberChef follows the shared OFFGRID theme without reloading its workspace. Desktop and physical Moto offline operations passed, and the final deployment `b1de67b` passed health and SQLite integrity checks. The mobile workspace stacks its existing panes. See the [verification report](docs/MILESTONE_5L_DATA_TOOLS_VISUAL_INTEGRATION.md) for screenshots, revision details and limits.

## Milestone 5M — Maps and Data Tools section templates

Complete. The shared section layouts and fullscreen workspaces are deployed to the Moto at `0d8e76a`. Desktop and physical offline checks passed, along with health and SQLite integrity. See the [5M report](docs/MILESTONE_5M_SECTION_TEMPLATE_INTEGRATION.md) for screenshots and limitations.

## Milestone 5N — Books reader and storage picker

Complete. Revision `7de5349` is deployed on the Moto. Dedicated EPUB/PDF reading, library return state, card-folder selection, offline reading, restart persistence, health and SQLite checks passed. Original assignments and network settings were restored. See the [5N report](docs/MILESTONE_5N_READER_AND_STORAGE_PICKER.md) for screenshots and remaining limitations.

## Milestone 5N.1 — Library index reconciliation

Complete. The Moto runs `6c4b8a1`. Disposable SD tests confirmed document
assignment removal, restoration of reading progress, unavailable-directory
recovery, missing-file reconciliation and Retro Gaming favorite restoration.
Health and SQLite integrity passed after fixture cleanup. See the
[5N.1 report](docs/MILESTONE_5N1_LIBRARY_INDEX_RECONCILIATION.md).

## Map archive deletion correction

Deployed to the Moto as `8ceb5db`. Map deletion now decodes filenames
once, reports failures, and refreshes the inventory and capacity. Focused
browser, security, health and SQLite checks passed. The original
`firenze copy.pmtiles` was preserved. See the
[verification report](docs/MAP_ARCHIVE_DELETION_FIX.md).

## Information Library routing correction

Deployed `17c5ef1` to the Moto. The native card now opens the Kiwix catalog and reader through the protected OFFGRID gateway, with management still in Settings. Mac LAN browsing, search, article navigation, Android localhost reading without internet, restart, health and SQLite checks passed. The report records the mobile-data verification limitation and archive-script console errors. See [the routing correction report](docs/INFORMATION_LIBRARY_ROUTING_FIX.md).

## Content Explorer HTTP 500 correction

Deployed `e48f159` to the Moto. The remote catalog now uses the Kiwix OPDS
feed, with cached collection metadata and actionable offline errors.
Focused LAN, offline, health and SQLite checks passed. See the
[Content Explorer report](docs/CONTENT_EXPLORER_HTTP_500_FIX.md) for the
root cause, verification and download-testing limits.

## Notes editor list formatting

Deployed `9ff28cd` to the Moto. Scoped Notes CSS restores list markers
and task spacing. Mac and Android Chrome verification, autosave/reload,
focused tests, build, health and SQLite checks passed. See the
[fix report](docs/NOTES_EDITOR_LIST_FORMATTING_FIX.md) for screenshots.

## Notes editor headings and links

Deployed `40e04c5` to the Moto. Scoped heading typography and a native
MDXEditor link dialog restore visible headings and reliable link editing.
Focused Mac and Android Chrome checks, offline Android link persistence,
build, typecheck, health and SQLite integrity passed. See the
[Notes formatting and links report](docs/NOTES_EDITOR_FORMATTING_AND_LINKS_FIX.md)
for screenshots and the mobile test limitation.

## File Manager desktop refinement

Deployed `b37d65d` to the Moto. The desktop storage sidebar increased from
250px to 312.5px at the existing large breakpoint. The Advanced File Manager
shortcut was removed from the native interface. Copyparty and its routes and
lifecycle are unchanged.

Typecheck, production build, deployment health and SQLite integrity passed.
Mac Chrome over LAN confirmed the 312.5px sidebar, aligned file pane and absent
shortcut in both themes at 1024, 1280 and 1920px. The existing stacked layout
remains at 360, 390 and 768px. At 360px, the shared application header extends
past the viewport in desktop Chrome's narrow-window emulation. This pre-existing
header behavior is outside the File Manager grid and was left unchanged.

## File Manager authorized microSD access correction

Deployed `7cf3931` to the Moto. The native File Manager now validates direct
card folders by their authorized boundary and displays their actual names.
The existing Books folder listed 296 top-level directories in Android and
Mac LAN Chrome. Focused tests, typecheck, build, health and SQLite integrity
passed. See the [verification report](docs/FILE_MANAGER_STORAGE_AUTHORIZATION_FIX.md).

## File Manager default sorting correction

Deployed `ab71cf0` to the Moto. Name and ascending were already the initial
defaults. The directory comparator incorrectly returned a negative result
when both entries were folders, preventing alphabetical comparison. Folders
now sort before files and each group uses the selected sort direction, with
case-insensitive natural name comparison. The selected sort is retained in
the browser tab's session across navigation and reload.

Typecheck, production build and 11 focused File Manager tests passed. Mac
Chrome over LAN verified list/grid ordering, reversal, navigation, search,
refresh and both themes. All 296 microSD Books entries and the other
available test roots were checked for default ordering. Moto health returned
HTTP 200 and SQLite integrity returned `ok`.

## Milestone 5H.1 — Native Kolibri compatibility assessment

Complete for review. The isolated Moto test passed installation, startup, restart, offline interface loading and SD content-path checks. The supported theme hook changed branding and colors, with additional CSS needed for dark backgrounds and controls. Public channel import failed, so lesson rendering and learner progress remain unverified. All temporary device resources were removed and connectivity restored. See the [assessment](docs/MILESTONE_5H1_KOLIBRI_COMPATIBILITY.md) and [read-only Easy Setup audit](docs/EASY_SETUP_COMPATIBILITY_AUDIT.md).

## Milestone 5H.2 — Production native Kolibri

Deployed application revision `df88053` to the Moto. Native Kolibri 0.19.5, isolated gateways, the embedded workspace and persistent SD assignment passed focused checks. Health returned HTTP 200 and SQLite integrity returned `ok`. Android and Mac Chrome workspace checks passed. See the [integration report](docs/MILESTONE_5H2_KOLIBRI_NATIVE_INTEGRATION.md) for the security tests and remaining limitations. Content management and detailed theme work remain for 5H.3 and 5H.4.

## Milestone 5H.4C — Kolibri content rendering and cross-origin compatibility

The confirmed defect was the gateway allowlist rejecting Kolibri 0.19.5 checksum-addressed `/content/storage/` reads. The same-origin, read-only exception retains OFFGRID session authorization. Revision `a92ceb4` is deployed to the Moto. Seven focused tests, TypeScript typecheck, Android and macOS builds, HTTP 200 health, SQLite integrity, a forwarded same-origin request, and rejected writes/cross-site requests passed. The SD assignment is available, but the learner Library has no downloaded items, so local lesson rendering and cold-cache offline acceptance remain open. See [the 5H.4C report](docs/MILESTONE_5H4C_KOLIBRI_CONTENT_COMPATIBILITY.md).

## Milestone 5H.4F — Kolibri 0.20 beta physical compatibility

The official 0.20.0-beta1 was tested in an isolated Termux ARM64 environment on the Moto; production Kolibri 0.19.5 was not changed. Beta1 accepted one actual schema 6 Global Digital Library item, stored its complete H5P resource on the assigned microSD test path, and rendered it in Android Chrome with radios off and browser cache disabled. Two previously problematic remote media items also streamed. The wider acceptance remains incomplete: other source channels were not imported end-to-end; offline video, exercise and simulation playback; learner progress migration; OFFGRID three-origin/security/theme compatibility; and Mac Chrome LAN integration were not verified. A 0.19.5 runtime against a beta-imported database exposed an incompatible `file_size`/`file_size_bigint` expectation. Rollback must restore the pre-upgrade database and matching content backup; code-only downgrade is unsafe. All disposable beta instances and fixtures were removed, production stayed on 0.19.5, and the [5H.4F report](docs/MILESTONE_5H4F_KOLIBRI_BETA_COMPATIBILITY.md) records evidence and limitations. Do not adopt beta1 in production based on this partial evaluation.

## Milestone 5H.4G — Kolibri beta integration and upgrade readiness

The focused 0.20.0-beta1 assessment ran entirely in disposable Termux homes,
ports and SD directories. The three-origin Education Platform preview worked
in Android Chrome and Mac Chrome over LAN; the theme prototype switched light
and dark; an SD-backed public video and interactive exercise worked with
radios and browser cache disabled. A populated disposable 0.19.5 database,
accounts, content and learner activity migrated to beta1 and passed SQLite
integrity; restoring the consistent pre-upgrade snapshot booted under 0.19.5
and retained the test records. No in-place downgrade was attempted. Production
Kolibri 0.19.5 and app revision `a92ceb4` remain unchanged. Beta1 is not
approved for production because authenticated LAN, production gateway/CSRF and
N.O.M.A.D.-initiated restart behavior were not tested by the limited harness.
The beta, gateways, ADB forward and marked internal/SD fixtures were removed;
device radios were restored. See the [5H.4G readiness report](docs/MILESTONE_5H4G_KOLIBRI_BETA_INTEGRATION_READINESS.md).

## Milestone 5H.4G.1 — Final Kolibri beta integration verification

The final actual-application integration remains blocked for review. Source
inspection found fixed Kolibri gateway/backend ports occupied by the live
production service and runtime version reporting pinned to 0.19.5. As a result,
the actual OFFGRID gateway, auth/CSRF middleware, LAN toggles and lifecycle
were not run against beta1. The existing gateway policy suite passed 7/7; this
is source-level coverage, not runtime acceptance. No production process,
configuration, database, account, content or assignment was changed. Keep
production on Kolibri 0.19.5 and do not adopt beta1 until a safely isolated
actual-app verification passes. See the [5H.4G.1 report](docs/MILESTONE_5H4G1_KOLIBRI_FINAL_INTEGRATION.md).

## Milestone 5H.4A — Kolibri branding and icon contrast

Deployed revision `812a91d` to the Moto. Scoped drawer, compass and icon contrast corrections passed typecheck, build, Android and Mac Chrome visual checks, application health and SQLite integrity. See the [report and screenshots](docs/MILESTONE_5H4A_KOLIBRI_BRANDING_REFINEMENTS.md).


## Milestone 5H.4B — Comprehensive Kolibri theme consistency

Deployed application revision `8eb0427` to the Moto. Scoped theme corrections
pair Kolibri application surfaces and text, constrain the sign-in compass,
and fix channel headers, thumbnails and legacy dialogs. Three focused tests,
typecheck and production build passed. Moto LAN health returned HTTP 200 and
SQLite integrity returned `ok`. The [report](docs/MILESTONE_5H4B_KOLIBRI_THEME_CONSISTENCY.md)
includes screenshots, the route audit matrix and remaining verification limits.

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

### Milestone 5H.5B — Kolibri remote content URL compatibility

The beta1 shared remote URL prefix defect was corrected with a version-pinned
patch. Focused tests, backend asset/range checks, typecheck and build passed.
See [5H.5B](docs/MILESTONE_5H5B_KOLIBRI_REMOTE_URL_COMPATIBILITY.md).

### Milestone 5H.5C — Production remote content deployment

Deployed `6b9fe2c50cb75cdd065584d5fbdedfcf0875731b`, including approved patch
`8a0dfb5` and a same-version clone path that patches the managed beta1 runtime
without editing the retained original. Health and both SQLite integrity checks
passed; Kolibri remains loopback-only, and the 0.19.5 runtime and recovery
snapshot remain preserved. The user confirmed Mac Chrome PASS for Read, Listen,
Watch, Practice and Create. Android and cold-cache offline acceptance remain
pending. Chif 5 passes from Library but fails from Downloads. Session
invalidation and other outstanding security/lifecycle checks remain open.
Overall Education Platform acceptance is incomplete. See [5H.5C report](docs/MILESTONE_5H5C_KOLIBRI_REMOTE_URL_PRODUCTION.md).

### Imported native Qwen3 model availability

The imported `Qwen3-1.7B-Q4_K_M.gguf` is supported by the Moto's llama.cpp
1.1.1 runtime and is registered as an available chat model. Commit `d3a91f5`
fixes stale saved model IDs in existing conversations and requests Qwen3's
embedded non-thinking template mode by default for native chat. The correction
is deployed to the Moto; streamed replies, health HTTP 200, SQLite integrity,
typecheck and build passed. The profile remains at 512 context/two threads/one
request. Qwen3 used about 1.72 GiB RSS during a physical load, above the prior
Qwen2.5-1.5B benchmark. Thinking-enabled inference and precise Qwen3 throughput
remain unverified. See [the Qwen3 availability report](docs/IMPORTED_QWEN3_MODEL_AVAILABILITY.md).
