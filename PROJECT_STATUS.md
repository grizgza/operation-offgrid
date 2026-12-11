# Project status

Updated December 10, 2026. Milestone 4D is complete through user acceptance testing. Milestones 4E (Performance and Resource Optimization), 4F (Document Intelligence and RAG), and 4G (Final Android AI Verification) are deferred. The physical Android force-kill crash recovery check remains outstanding for 4G; the 4C low-storage device condition was not induced, while deterministic insufficient-storage handling passed automated tests. Milestone 5A custom local service cards and Plex linking passed macOS automated verification and are deployed on the physical Moto G Power (2026). The follow-up availability fix correctly checks the configured Plex server's local `/identity` endpoint; unified global card order is stored in SQLite and survived browser refresh and an application restart. See [Milestone 5A verification](MILESTONE_5A_SERVICE_CARDS.md). Milestone 5B.1 Copyparty compatibility assessment passed on the physical Moto G Power (2026). Milestone 5B.2 is complete on macOS and physical Android. The upload-handshake fix is accepted; the user completed browser uploads, progress, download/usability and deletion acceptance. The final production integration fixture isolates Copyparty's port from the pre-existing listener; the Android suite passed 13/13 in a clean temporary environment, including an authenticated request over the fixture's LAN interface. No production credentials were changed. Physical checks confirmed service controls and browser-initiated restart persistence; LAN-disabled restart refused remote connections, and LAN/authentication settings were restored to enabled/disabled respectively. Offline protocol uploads/downloads, a live symlink escape rejection, both map schemas, Kiwix, local CyberChef, native AI chat, SQLite integrity, and a clean managed-process count were verified. Advanced media playback/transcoding remain deferred. Milestone 5C.1 is approved and complete; its Mac empty-cache/blocked-external and Android offline NES checks passed. Milestone 5C.2 is approved and complete on the physical Moto G Power (2026): hash-pinned EmulatorJS 4.2.3 persisted across normal restart; offline gameplay was confirmed for NES, SNES, Genesis and GBA, with GB/GBC screens and touch controls rendered. The Start Game overlay clipping issue was fixed in `135f114`. See [the 5C.2 report](MILESTONE_5C2_EMULATORJS.md). The user has deferred 5C.4 and 5C.5; preserve all existing Retro Gaming functionality. Dedicated fullscreen physical acceptance remains outstanding and is recorded separately. Broad service regressions remain deferred to final service verification in 5J. Milestone 5B.3 external SD and multi-storage implementation and targeted physical verification are approved and complete. The Moto exFAT card (`FF72-BBDE`) is available through Termux app-specific storage. Settings, Copyparty, and EmulatorJS use centralized category assignments; gateway transfer SHA-256, offline SD-ROM gameplay, browser restart persistence, health, and SQLite integrity passed. Physical card eject/reinsert and device reboot were not tested. See [5B.3 report](MILESTONE_5B3_STORAGE.md) and [Android verification report](ANDROID_VERIFICATION_REPORT.md). Milestone 5C.3 is deployed and targeted physical verification is complete. The unified library, internal/SD discovery, filtering, search, favorites/history, persistence, pagination, local fallback artwork and responsive Android/Mac views passed. Android Chrome browsed offline and played a disposable NES title from the original SD location; the internal F-Zero launch route loaded the ROM and Start Game UI but produced a black canvas, so visible gameplay is not claimed for that title. Test ROMs and fixtures were removed, the original ROM and storage assignments remain, and SQLite integrity passed. See [the 5C.3 report](MILESTONE_5C3_RETRO_LIBRARY.md) and [Android verification report](ANDROID_VERIFICATION_REPORT.md). Milestone 5D.1 assessment is complete; 5D.2 awaits review.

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
| 4E Performance and Resource Optimization | Deferred. | Preserve as future work. |
| 4F Document Intelligence and RAG | Deferred. | Preserve as future work; production RAG remains unimplemented. |
| 4G Final Android AI Verification | Deferred. | Physical force-kill/crash-recovery check remains open. |
| 5A Custom Local Service Cards and Plex Integration | Complete; Plex `/identity` availability and persistent unified ordering for built-in and custom dashboard cards deployed to Android and verified in Mac Chrome over LAN. Mixed ordering survived refresh and browser-initiated restart; default order restored. | Touch-drag was verified in browser viewport at desktop size; physical Android touchscreen drag was not separately exercised. |
| 5B.1 Native File Sharing Compatibility Assessment | Complete; Copyparty v1.20.29 passed native Termux ARM64 execution, localhost serving, disposable file operations, 64 MiB HTTP upload/download, and symlink boundary checks. | Android Chrome large upload/resume acceptance was completed in 5B.2. Physical storage scope/access details are in 5B.3. |
| 5B.2 Native File Sharing Integration | Complete on macOS and physical Android. Mac build/typecheck and 16 unit/13 production tests passed; isolated Android production suite passed 13/13. User browser upload acceptance, service lifecycle/restart persistence, LAN refusal/restoration, offline up2k transfers, SQLite/content preservation and fresh Kiwix/maps/CyberChef/AI checks passed. | Removable-SD and advanced media playback/transcoding checks were deferred into 5B.3 and future enhancements respectively. |
| 5B.3 External SD Card and Multi-Storage Support | Approved and complete. Moto exFAT SD `FF72-BBDE` is 461.2 GiB total/55.6 GiB available through Termux's scoped app-specific external alias. | Physical reboot/eject/reinsert and read-only-card checks were not performed. Replaced/disconnected storage behavior is covered by focused tests. See [report](MILESTONE_5B3_STORAGE.md). |
| 5C.1 EmulatorJS Compatibility and Architecture Assessment | Complete and approved. Android fresh-query/empty-cache offline NES and Mac empty-cache/external-HTTPS-blocked NES, Genesis and GBA passed. SNES core loaded but remained black. | See [assessment](MILESTONE_5C1_EMULATORJS.md). The pinned release has only `snes9x`; test another redistributable SNES ROM before claiming compatibility. WAN-isolated LAN was assigned to 5C.5 and is deferred. |
| 5C.2 Native EmulatorJS Installation and Offline Browser Player | Approved and complete on macOS and physical Android. Hash-pinned release persisted across normal restart; offline Android gameplay was confirmed for NES, SNES, Genesis and GBA, with GB/GBC rendered. | WAN-isolated LAN is deferred with 5C.5; audible-output acceptance remains unverified. Broad service regressions are deferred to 5J. See [5C.2 report](MILESTONE_5C2_EMULATORJS.md). |
| 5C.3 Retro Gaming Library, ROM Discovery, Artwork and Search | Deployed and targeted verification complete on macOS and physical Android. The 402-game SD collection has 201 SNES and 201 Genesis entries. Artwork improved from 57/402 (14.2%) to 324/402 (80.6%): 178 SNES and 146 Genesis, with strategy counts and the 78 remaining titles recorded in the report. The dedicated fullscreen toolbar has been deployed: Back to Library on the left, Fullscreen/Exit Fullscreen on the right, with the entire emulator shell in fullscreen. Focused player tests (2/2), production build and typecheck passed. | Android manual fullscreen acceptance is pending. WAN-isolated LAN, SD removal/reboot, and 5C.4 remain deferred. See [5C.3 report](MILESTONE_5C3_RETRO_LIBRARY.md). |
| 5C.4 Retro Gaming follow-on | Deferred by user. Existing implemented functionality remains available. | No further work until rescheduled. |
| 5C.5 WAN-isolated LAN acceptance | Deferred by user. | Keep outstanding acceptance item recorded; no router or unrelated network was changed. |
| 5D.1 Offline Language Translation Compatibility Assessment | Complete; physical Moto localhost/offline tests passed for EN↔ES, EN↔FR and EN↔DE. Static translatasm/Bergamot is recommended; packs were served from internal shared storage and the app-specific SD alias. | Assessment only; no permanent integration. See [report](MILESTONE_5D1_TRANSLATION.md). |
| 5D.2 Offline Translation Integration | Not started; awaiting review of 5D.1. | Do not begin until approved. |

[Modernization plan](MODERNIZATION_PLAN.md) · [Dependency audit](DEPENDENCY_AUDIT.md) · [Android compatibility and checks](ANDROID_COMPATIBILITY.md)

Milestone 5B.2 implementation and final physical results are documented in [MILESTONE_5B2_FILE_SHARING.md](MILESTONE_5B2_FILE_SHARING.md). Copyparty remains installed, enabled and operational. See [5B.3 storage assessment and implementation](MILESTONE_5B3_STORAGE.md) for SD support status. See the [5C.1 assessment](MILESTONE_5C1_EMULATORJS.md) and [5C.2 implementation report](MILESTONE_5C2_EMULATORJS.md) for EmulatorJS validation. 5C.5 WAN-isolated LAN acceptance is deferred by the user; fullscreen user acceptance remains outstanding separately in the 5C.3 report. See [5D.1 translation compatibility results](MILESTONE_5D1_TRANSLATION.md).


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
