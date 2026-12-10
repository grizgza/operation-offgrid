# N.O.M.A.D. modernization plan

Audit date: 2026-12-08. Fork baseline: `d64f511`. Scope: Milestone 1. Implementation begins after approval.

## Current execution status — 2026-12-09

Milestone 4D is complete through user acceptance testing. Milestones 4E Performance and Resource Optimization, 4F Document Intelligence and RAG, and 4G Final Android AI Verification are deferred. Preserve the outstanding physical Android force-kill/crash-recovery check for 4G and the uninduced low-storage device condition noted in the 4C verification record. No working AI feature has been removed or disabled.

Milestone 5A is implemented, tested on macOS, and deployed to the Moto G Power (2026). The Command Center now stores custom dashboard service cards in SQLite, supports safe URL/icon management and ordering, and provides a configurable Plex link template. The Android build, additive migration, startup, health and feature routes passed; profile, credentials, SQLite integrity, models, maps and ZIM were preserved. See [Milestone 5A verification](MILESTONE_5A_SERVICE_CARDS.md).

Milestone 5B.1 Copyparty compatibility assessment is complete on the physical Moto G Power (2026). Copyparty v1.20.29 ran under the existing Termux Python 3.14 ARM64 runtime, served an isolated disposable volume on loopback, and passed HTTP upload/download, range, media fixture, basic UI file/folder operations and symlink-boundary checks. The temporary listener, port forward, and test directory were removed. See [Milestone 5B.1 assessment](MILESTONE_5B1_FILE_SHARING_ASSESSMENT.md).

Milestone 5B.2 native Copyparty integration is complete on macOS and physical Android. Commits `23080bd`, `23000c1` and `6406b37` bundle the hash-pinned portable SFX, reuse Termux Python, manage service lifecycle through the native adapter, provide a dedicated shared storage root, and proxy the upstream UI through the protected Command Center gateway with streaming transfers. The up2k body-consumption regression is fixed. Mac build, typecheck, 16 unit tests and 13 production tests passed. The Android test fixture dynamically isolates web, Redis and Copyparty ports and tests authenticated API access from its LAN interface; the complete suite passed 13/13 in a clean temporary environment. The six earlier failures came from the suite inheriting live Termux paths, selecting the installed llama-server, and colliding with the production Copyparty port; assertions were retained. Physical browser upload acceptance was completed by the user. Service controls, restart persistence, live LAN refusal/restoration, offline up2k transfers, SQLite integrity, process counts, Kiwix, both map schemas, CyberChef and native AI chat passed. The final device configuration is LAN enabled/authentication disabled with Wi-Fi and mobile data enabled. Removable SD card access and advanced media playback/transcoding remain future work. See [Milestone 5B.2 verification](MILESTONE_5B2_FILE_SHARING.md).

Milestone 5C.1 EmulatorJS compatibility and architecture assessment is complete; see [MILESTONE_5C1_EMULATORJS.md](MILESTONE_5C1_EMULATORJS.md). Official EmulatorJS v4.2.3 was checksum-verified and the unmodified local distribution rendered an MIT-licensed homebrew NES title in Mac Chrome and Android Chrome over LAN. Android Chrome did not render the same page with Wi-Fi and mobile data disabled, so offline playback remains an explicit 5C.2 gate. No EmulatorJS runtime was permanently integrated. Milestone 5C.2 has not started.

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

- Block LAN release until first-run admin enrollment and authorization cover setup, settings, uploads, downloads, service controls and stream endpoints. The kernel has no named auth middleware, session middleware is commented out, Shield CSRF is disabled, CORS is wide and the Termux installer binds to all interfaces. FlatNotes is seeded with authentication disabled. Use loopback by default, enforce origin/CSRF checks for state changes and document LAN transport and pairing choices.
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
