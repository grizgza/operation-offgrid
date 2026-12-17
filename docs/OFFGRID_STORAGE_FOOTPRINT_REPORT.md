# OFFGRID Storage Footprint Audit

**Milestone:** 6.0  
**Audit date:** 2026-12-17  
**Production application revision:** `d29d3cb`  
**Scope:** Read-only inventory of the Moto G Power (2026) and local development checkout.

## Executive summary

The phone has two physical storage volumes. Android internal data has **53.65 GiB used and 52.46 GiB available** (51% used); the removable `FF72-BBDE` card has **408.57 GiB used and 52.55 GiB available** (89% used). `/storage/emulated/0` is a logical FUSE view of the same internal data volume and must not be added to it.

The current Termux production home `~/nomad-m2b` occupies **10.19 GiB** by allocated blocks, including 5.37 GiB of application data, 3.94 GiB of retained backups, and 0.81 GiB for Kolibri. Its data contains **2.50 GiB of PMTiles, 2.15 GiB of GGUF models, and 316 MiB of ZIM archives**. Those are user-selected content and model files, not disposable runtime overhead. The shared Termux package prefix occupies another **0.99 GiB**. Termux source-release directories occupy about **7.3 GiB**, and package caches about **0.79 GiB**; these are the strongest future space review candidates, but no cleanup was performed.

The removable card is dominated by **405.00 GiB of Music**. It also contains **2.43 GiB of Books** and **0.81 GiB of ROMs**. The current internal shared-storage root had no `Books` directory during this scan, whereas earlier user confirmation placed the populated library on internal storage. This is an inventory discrepancy to reconcile in a later storage review; this audit did not move or alter books.

Exact clean-install, per-service exclusive dependency, content file-count and apparent-byte totals are not all available from a live installation. Profile and installer figures below are explicitly estimates for planning, not measured clean installs. Milestone 6A should measure those on an isolated fresh profile.

## Physical storage inventory

Capacity is reported by Android `df -k`; sizes below use binary units (1 GiB = 1,048,576 KiB, 1 MiB = 1,024 KiB). The shared internal directory is an alias, not a separate volume.

| Physical volume / logical view | Total | Used | Available | Use | Notes |
| --- | ---: | ---: | ---: | ---: | --- |
| Internal `/data` (also `/storage/emulated`) | 106.67 GiB | 53.69 GiB | 52.46 GiB | 51% | Android private app data and shared internal storage share these blocks. |
| Shared internal `/storage/emulated/0` | 106.67 GiB | 53.69 GiB | 52.46 GiB | 51% | FUSE view of `/data`; **do not add** to the row above. |
| Removable SD `FF72-BBDE` | 461.17 GiB | 408.57 GiB | 52.55 GiB | 89% | exFAT removable volume exposed to Termux through its scoped storage alias. |

Capacity values are filesystem-wide and include Android, other applications and user data beyond OFFGRID. `du` reports allocated directory-tree blocks for scoped paths; these totals can differ from logical file lengths due to filesystem allocation, sparse files, hard links and traversal permissions.

## Core platform and Termux footprint

| Measured path | Allocated size | Classification / interpretation |
| --- | ---: | --- |
| `~/nomad-m2b` | 10.19 GiB | Active production runtime root; includes the data and subtrees listed below. Do not add its children again. |
| `~/nomad-m2b/data` | 5.37 GiB | Databases, content, models, maps, logs and service data. |
| `~/nomad-m2b/backups` | 3.94 GiB | Retained recovery snapshots; preservation required until their scope and restore validity are reviewed. |
| `~/nomad-m2b/kolibri` | 0.81 GiB | Kolibri runtime and data; three virtual environments are present. Which environments remain active versus retained is not established here. |
| `~/nomad-m2b/bin` | 12.6 MiB | Managed native executables; includes the optimized `llama-server` (about 12.6 MiB). |
| `~/nomad-m2b/config` | 12.6 MiB | Runtime configuration. Sensitive values were not inspected or recorded. |
| `~/nomad-m2b/redis` | 5.6 MiB | Redis runtime data. |
| `~/nomad-m2b/run` | 3.3 MiB | Runtime state and transient files. |
| `$PREFIX` (`.../files/usr`) | 0.99 GiB | Shared Termux packages, libraries, headers, Python and native dependencies. It cannot be apportioned to services without double counting. |
| `~/.npm` | 690.8 MiB | npm package cache; possible cache candidate, but online re-fetch is not guaranteed offline. |
| `~/.cache` | 110.8 MiB | Mixed application/tool cache; exact package ownership is not assigned. |
| `~/nomad-ai-candidate-v120` | 18.3 MiB | Retained candidate runtime; purpose/recovery status requires review before any cleanup. |
| `~/nomad` | 0.45 MiB | Unused default runtime directory; preserved. Do not confuse it with production `~/nomad-m2b`. |
| `~/nomad-src-*` | About 7.3 GiB | Accumulated application source/release trees. Active release directory `nomad-src-ai-4e4-d29d3cb` is about 91.4 MiB. Individual directories include prior releases and larger build trees; ownership and rollback value vary. |

The production database is about 45.6 MiB, with a 32 KiB shared-memory file and a 104 KiB WAL at measurement time. The data-tree `logs` path was 1.1 MiB and `tmp` in the runtime root was about 36 MiB. Small live values can change during normal operation; no service was restarted for this snapshot.

## Per-service footprint

The table distinguishes measured, service-exclusive data from shared runtime dependencies. Service rows can overlap with the production data total and **must not be summed to estimate total phone use**.

| Service | Measured exclusive path/data | Shared or bundled footprint | Optional content / limits |
| --- | --- | --- | --- |
| Information Library / Kiwix | `data/zim`: **316.4 MiB** | Kiwix executables and libraries are in shared `$PREFIX`; package-exclusive size was not isolated. | ZIM archives are optional; archive-by-archive size/count was not collected. |
| Offline Maps | `data/maps`: **2.496 GiB** | MapLibre/frontend code is part of application assets; not separately attributable on device. | PMTiles are user-selected content; count and per-file sizes were not collected. |
| AI Assistant / Model Manager | `data/models`: **2.152 GiB** | Model manager, API and runtime adapter are in the application; shared inference dependencies are in `$PREFIX`. | GGUF chat and embedding files share this directory; exact per-model split was not collected in this audit. Existing models preserved. |
| Optimized llama.cpp 1.2.0 / KleidiAI | Managed server binary about **12.6 MiB** in `bin` | Supporting shared libraries/build dependencies reside in `$PREFIX`; exclusive allocation unknown. | Build/candidate source is not required runtime and is measured separately where known. |
| CyberChef / Data Tools | `data/cyberchef`: **80.0 MiB** | UI integration and some vendor files are bundled with the application. | No content library separate from the application was identified. |
| Retro Gaming | `data/emulatorjs`: **296.4 MiB** | ROM library/metadata and UI are split across assigned storage and application data. | ROMs on SD: **0.813 GiB**. Artwork was not independently measured; EmulatorJS data likely includes cores/runtime assets but no per-core inventory was taken. |
| Native File Manager | No exclusive engine directory identified | Part of OFFGRID app; authorized roots point to internal/SD content already counted at the volume level. | Do not add authorized root sizes again. |
| Copyparty | Runtime SFX under `nomad-m2b/services`: **about 1.16 MiB** | Python executable/modules in shared `$PREFIX`; package-exclusive dependencies not isolated. | No file-sharing user content inventory was performed. |
| Offline Translation | No runtime language-pack directory confidently attributed | Translation worker source assets in checkout: about **5.1 MiB**; Termux shared runtime dependencies. | Language packs reside on removable SD according to prior accepted 5D.4 verification; this read-only pass did not enumerate or recount them. |
| Books and Documents | No current internal `Books` directory visible | Reader/PDF.js frontend assets are in application bundle; checkout native document assets about 11.5 MiB. | SD `Books`: **2.430 GiB**. Earlier user confirmation described internal shared storage; reconcile path/assignment without moving files. PDF/EPUB split and file counts not collected. |
| Notes | No separate data tree; records are in application SQLite | Database already counted; editor code in app bundle. | Per-note attachments/count were not separated. |
| Education Platform / Kolibri | `kolibri`: **0.807 GiB**, including three venvs; `kolibri/data`: **38.4 MiB** | Python packages and native libraries may be shared or duplicated across venvs. Active venv ownership not verified. | Assigned educational-content directory was not safely traversed/attributed in this snapshot; no content file inventory is claimed. |
| Custom applications / Plex shortcuts | No service-owned runtime data identified | Shortcut metadata is stored with OFFGRID settings/database. | Plex media is not hosted by OFFGRID; the server shortcut adds no media storage here. |

Other measured internal shared-storage top-level allocations include `Android` **2.22 GiB**, `Download` **1.50 GiB**, `Plex Media Server` **0.89 GiB**, and `Pictures` **6.6 MiB**. These are Android/user-data locations, not included in the Termux service totals. The phone showed about 600 files under the shared internal root, but this was not a privacy-filtered OFFGRID content count and is not a service inventory.

## Actual content inventory

| Content category | Observed location | Allocated size | Count / inventory status |
| --- | --- | ---: | --- |
| PMTiles maps | Internal `nomad-m2b/data/maps` | 2.496 GiB | File count and names not collected. |
| GGUF chat/embedding models | Internal `nomad-m2b/data/models` | 2.152 GiB | Aggregate only; exact chat-versus-embedding split not collected. |
| ZIM archives | Internal `nomad-m2b/data/zim` | 316.4 MiB | Aggregate only; individual archive names/count not collected. |
| ROMs | Removable SD `ROMS` | 0.813 GiB | Aggregate only; names/count not collected. |
| EmulatorJS runtime/artwork | Internal `nomad-m2b/data/emulatorjs` | 296.4 MiB | Not separated by cores, metadata or artwork. |
| Books | Removable SD `Books` | 2.430 GiB | Aggregate only. Current internal root has no `Books` folder; earlier confirmed internal path is a discrepancy. |
| Music | Removable SD `Music` | 405.003 GiB | Dominant SD usage; no filenames or file count inspected. |
| Videos | Internal shared `Download` and other directories may contain user files | Not classified | No media-level scan; unknown. |
| Photos | Internal shared `Pictures` | 6.6 MiB in the visible top-level folder | Other camera/app paths not classified. |
| Documents / Downloads | Internal shared storage | `Download` aggregate 1.504 GiB | Mixed files; no content listing or type classification. |
| Education content | Kolibri assignment/storage | Not measured | Runtime data is 38.4 MiB, but this does not establish the size or accessibility of assigned content. |
| Translation packs | Removable SD per earlier verification | Not remeasured | Pack count and aggregate size not collected in this pass. |
| Notes and attachments | OFFGRID database / assigned locations | Database 45.6 MiB; attachments not separated | No content inspection. |
| Software and install archives | Termux source releases, package caches, backups | See development/recovery section | Individual archives/wheels were not exhaustively enumerated. |

No files, content records, model files, books, ROMs, maps, archives, settings or assignments were modified.

## Development, package and recovery overhead

| Item | Measured size | Classification | Audit treatment |
| --- | ---: | --- | --- |
| Active app release `nomad-src-ai-4e4-d29d3cb` | 91.4 MiB | Required production support / active source tree | Preserve. The current production runtime root is `nomad-m2b`, not the default `nomad`. |
| Accumulated `nomad-src-*` directories | About 7.3 GiB | Mixed recovery, optional development and unknown purpose | Largest identifiable candidate for a reviewed retention policy. Do not delete without a per-release dependency/rollback map. |
| Duplicate Android `node_modules` trees | Not separately measured | Optional development / potentially redundant | Included in release-tree aggregate where present; an exact per-directory dependency inventory was not produced. |
| `nomad-m2b/backups` | 3.94 GiB | Required recovery until validated/aged by policy | Preserve all snapshots in this audit. No restore drill or snapshot deletion was attempted. |
| Kolibri virtual environments | Three directories totaling about 0.77 GiB (within Kolibri total) | Active-versus-retained status unknown | Preserve; determine service-selected interpreter and rollback ownership in a later read-only inventory. |
| Previous Kolibri versions and migration snapshots | Not separately attributed | Recovery/unknown | The three environments and backup tree were measured, but their version labels and Kolibri-specific snapshot sizes were not mapped. No version removal is recommended. |
| Optimized engine candidate directory | 18.3 MiB | Candidate/recovery artifact; purpose uncertain | Preserve. Production engine is the managed binary under `nomad-m2b/bin`. |
| Unused default `~/nomad` | 0.45 MiB | Potentially redundant but potentially contains a prior empty DB/config | Preserve; production environment discovery must not be changed. |
| npm cache | 690.8 MiB | Optional development/cache | Re-fetch may require internet and may be unavailable offline; retain for now. |
| Generic cache | 110.8 MiB | Ownership uncertain | No cleanup. |
| Python/pip caches, downloaded wheels/installers and temporary deployment archives | Not separately attributed | Optional development or recovery; ownership unknown | Not enough evidence to classify or reclaim safely. The APT archive-cache path was absent. |
| `$PREFIX` packages | 0.99 GiB | Required shared runtime plus possible development tooling | No package-level remove list was generated; preserve. |
| Accidental 5H.4H archive extraction | Up to 50.6 MiB of singly linked file allocation; 1,317 archive members | Unknown preexisting ownership/overlap | Prior inventory matched extracted-file hashes to archive members (1,098 regular files, 219 directories, 51 top-level paths). No pre-extraction baseline exists; active references were not found, but dormant references/overwrites cannot be ruled out. Preserve. See the 5H.4H inventory. |
| Temporary deployment/build artifacts | Not comprehensively attributable | Mixed recovery / unknown | No cleanup was performed. |

The local development checkout occupies **886.9 MiB** allocated, including `admin/node_modules` **763.1 MiB**, `admin/build` **36.1 MiB**, `admin/public` **11.1 MiB**, `.git` **30.9 MiB**, and `install` **8.7 MiB**. These are Mac development measurements, not Android production requirements. The Mac npm cache is about **1.19 GiB**. No additional Android build toolchain installation was performed.

## Clean installation profiles (planning estimates)

These estimates are based on the measured current installation and known optional service/content classes. They are not clean-install measurements and do not imply that all services can be toggled independently today. Internal figures include the application, shared runtimes and an update/recovery reserve where noted; SD figures are optional content capacity. Downloads depend heavily on chosen maps, reference archives, language packs and books.

| Profile | Internal storage low / typical / high | SD content low / typical / high | Example scope |
| --- | --- | --- | --- |
| **A — OFFGRID Core** | 1.2 / 1.8 / 2.5 GiB | 0 / 0 / 0 GiB | Command Center, settings, storage management, native File Manager, core web/runtime dependencies. |
| **B — Complete Platform** | 2.0 / 2.7 / 4.0 GiB | 0 / 0 / 0 GiB | All implemented optional service engines, without substantial offline content or user-selected AI models. |
| **C — Essential Offline** | 3.5 / 5 / 8 GiB | 10 / 25 / 60 GiB | Core platform, one small AI model, language packs, practical books/reference material, a region map and modest educational/retro content. |
| **D — Digital Basecamp** | 6 / 10 / 18 GiB | 50 / 200 / 450 GiB | Broad reference library, multiple regional maps, books, education, several models and fuller translation/retro collections. |
| **E — Expedition** | 12 / 24 / 48 GiB | 250 / 450 / 900 GiB | Extensive libraries, broad/national map coverage, several AI models and large educational/media collections. |

Profile E's high case exceeds this phone's **461 GiB** SD volume and cannot fit on this card alone. Large music/video collections also dominate quickly. Profiles should be presented as configurable estimates and should never silently promise that an entire country or library fits. The internal profile high cases include room for service data and updates; an actual user-data collection may exceed them.

## Installation and update overhead

The currently measured production app release tree is about 91 MiB; the checked-out production build output is about 36 MiB, while a full Mac development `node_modules` tree is 763 MiB. The Android production source history is about 7.3 GiB, demonstrating accumulated release/build overhead rather than the size of a single clean release.

Until a fresh install is measured in Milestone 6A, plan around these estimates:

| Operation | Estimated storage |
| --- | --- |
| Core compressed distribution download | 0.6–1.2 GiB |
| Core extracted installation | 1.2–2.5 GiB |
| Complete Platform compressed distribution | 1.2–2.5 GiB, depending on optional engines |
| Complete Platform extracted installation | 2–4 GiB before substantial user content |
| On-device source/build temporary peak | Allow 2–4 GiB free internal headroom; exact peak unmeasured |
| Atomic update overlap | Active release + staged new release + retained rollback; budget at least 1–3 GiB beyond ordinary runtime, subject to installed profile |
| Recovery snapshot | Measure from selected database/config/content scope; current retained backup directory is 3.94 GiB |

Future production distributions should build frontend assets and native artifacts before delivery, install only runtime Node dependencies, validate the staged artifact, and retain the current release until health checks pass. This can avoid shipping development dependencies and compiling Vite on Android. A package manifest should state compressed size, installed size, optional content size, checksums and peak update space. Clean-install and true peak-build measurements belong in 6A; do not infer them from this live device.

## Prioritized optimization opportunities

Estimates are directional, not guaranteed additive. Several options overlap (for example, production-only dependencies and prebuilt releases), so savings must not be summed.

| Priority / opportunity | Potential savings | Complexity | Risk | Functionality impact | Suggested milestone |
| --- | --- | --- | --- | --- | --- |
| 1. Versioned release retention policy for old `nomad-src-*` trees and backups | Several GiB; up to about 7.3 GiB of source trees plus 3.94 GiB backups exists, but much is recovery-critical | Medium | High if rollback lineage is wrong | None when retaining active + validated known-good snapshots; otherwise recovery loss | 6A artifact manifest/retention design; later explicit cleanup approval |
| 2. Prebuilt production release, avoid on-device frontend/development build | About 0.5–1.5 GiB temporary/install overlap per update is plausible; not measured | Medium–high | Medium | None if artifact provenance and rollback are preserved | 6A |
| 3. Production-only Termux package composition | Roughly 0.2–0.6 GiB estimate within 0.99 GiB `$PREFIX` | Medium | Medium–high | Could remove tools required by optional services if dependency graph is wrong | 6A dependency manifest, then staged validation |
| 4. Separate development/test dependencies from shipped app | Roughly 0.1–0.5 GiB estimated; Mac checkout has 763 MiB `node_modules`, Android release directories vary | Medium | Medium | Must preserve runtime packages; `dockerode` is directly used by retained Docker/benchmark service code and is not currently safe to remove blindly | 6A package audit |
| 5. Optional service engines and lazy installation | Kolibri alone is measured at 0.81 GiB; EmulatorJS 0.29 GiB and CyberChef data 0.08 GiB. Shared dependencies make marginal savings smaller/unknown. | Medium | Medium | Those services unavailable until installed | 6A Easy Setup profiles |
| 6. Selective emulator core/content installation | Potential 0.15–0.25 GiB estimate against 0.296 GiB EmulatorJS tree | Low–medium | Low–medium | Only unselected console cores unavailable | 6A/Retro Gaming follow-up |
| 7. Cache retention policy | Up to 0.79 GiB observed in npm + generic cache, not all necessarily reclaimable | Low–medium | Medium offline recovery risk | May require re-download/rebuild | 6A package-aware cache policy |
| 8. External SD placement for large user content | Internal reclaim equals each migrated file; current examples 2.50 GiB maps, 2.15 GiB models, 0.31 GiB ZIM, if those categories are safely assignable | Medium | Medium–high due card disconnect/performance and card already 89% full | Content unavailable while card is absent; SD has only 52.55 GiB free | Existing storage architecture; user-controlled assignments only |
| 9. Deduplicate bundled frontend/native assets | 5–20 MiB estimate; checkout has 36.1 MiB build and 18.4 MiB native resources, but overlap unverified | Low–medium | Low | Risk of missing offline asset if dedupe is incorrect | 6A bundle analysis |
| 10. Keep optional ZIM and large media out of default installation | Current ZIM data 316 MiB; SD Music 405 GiB shows content can dwarf software | Low | Low | User selects content after setup | Easy Setup UI |

No optimization or cleanup was implemented as part of this audit.

## Easy Setup recommendations

Offer **Core**, **Essential**, **Digital Basecamp**, **Expedition**, and **Custom** presets, but show each as a selection of independently installable services and content rather than a fixed image. Before installation, show:

- Required internal space for core/runtime and temporary update overlap.
- Optional removable-storage space, with selected card name, total and available capacity.
- Estimated download size and installed size separately.
- Per-service engine size, each content item/library size, and whether it can be assigned to SD.
- Current available internal/SD space and post-install free-space estimate.
- A clear warning when estimated content exceeds available card capacity.
- A verification step for writable/accessible selected storage, without silently redirecting data to internal storage.
- A staged install plan that preserves the active release and rollback snapshot until readiness succeeds.

Use measured manifests for pinned software artifacts and observed file sizes for already downloaded content. Mark estimates as ranges when content selection or compression varies. Do not count logical aliases or overlapping authorized roots twice. Explain that removing an optional service does not necessarily reclaim shared runtime dependencies.

The existing Easy Setup compatibility audit records that the inherited flow uses inaccurate primary disk estimates and includes a destructive Wikipedia selection behavior. Replace those assumptions in a dedicated Easy Setup milestone; this storage audit did not modify that interface.

## Measurement method and limitations

- Physical capacity: read-only Android `df -k` via ADB. The internal shared-storage FUSE mount and `/data` report the same underlying block counts.
- Android path allocation: read-only `du -sk` inside the already-open Termux session for private app paths, and ADB-visible shared-storage paths. Values were converted from KiB to MiB/GiB. The audit did not enumerate private content filenames.
- Mac checkout: `du` path totals for repository, build, public assets, `.git`, install fixtures, `node_modules`, and npm cache.
- Earlier accepted records were referenced only for the existing 5H.4H staging archive member count and 5D.4 language-pack location; those paths were not changed.
- No service was restarted; no package or content was installed; no model benchmark was run; no file was moved/deleted; no production code or settings were changed.
- `du` path values are allocated blocks, not a complete logical-byte inventory. Apparent sizes, file counts, checksum inventories and service-exclusive shared dependency sizes were unavailable for several private paths.
- SD Education content, translation-pack allocation, map/model/archive counts, photos outside the visible `Pictures` folder, and file-type distribution in Downloads were not independently measured.
- Kolibri venv ownership and version mapping, Kolibri-specific migration snapshot size, duplicate Android `node_modules` paths, Python/pip cache and wheel retention, exact previous release rollback lineage, deployment archive retention and any content overlap with the accidental extraction remain unresolved.
- The stale MacDroid view was not treated as authoritative for current phone inventory. The Books path discrepancy must be reconciled before future migration or storage assignment changes.
- Exact clean installation and peak update space require an isolated new profile; defer to Milestone 6A.

## Closeout

Milestone 6.0 establishes a measured baseline and a prioritized storage-aware setup plan. It does not authorize cleanup or migration. Preserve the current production release, all model/content files, backups, staging-extraction paths, storage assignments and runtime settings. Continue paused AI work only as consolidated acceptance later; 4E.4 remains implementation-complete with its listed checks deferred.
