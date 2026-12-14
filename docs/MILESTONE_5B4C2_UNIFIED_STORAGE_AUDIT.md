# Milestone 5B.4C.2 — Unified OFFGRID Storage Architecture Audit

**Audit type:** Read-only source and physical-device audit  
**Date:** 2026-12-14  
**Repository HEAD:** `c720703` (`modernize-termux`)  
**Last deployed code revision:** `155b11572fd086653053a60fac5ebd3eb2c16036`  
**Result:** No production code, settings, database records, permissions, services, or user files were changed.

## Executive summary

The apparent three-storage design mixes two physical volumes with three logical locations. The Moto has two physical user-content volumes: internal storage and the removable `FF72-BBDE` microSD card. `OFFGRID Internal Shared Storage` and `Android Shared Storage` are different directories with different access boundaries on the same internal filesystem. Their equal capacities are real and were obtained independently through `statfs`; the File Manager keeps them as distinct logical groups, explains that they share capacity, and shows capacity once, while Settings → Storage still displays the same capacity on both location cards.

ROM discovery is inconsistent with the saved Storage Settings assignment. The saved ROM assignments are `internal-shared` and `android-shared`; the card is not selected for ROMs. However, `StorageLocationsService.snapshot()` automatically searches the top level of each detected removable volume for a directory named `ROMS` (case-insensitive). Retro Gaming appends that result to configured ROM roots on every regular scan. The game library is therefore discovering and playing from the live card directory, not merely showing stale database records. Its SQLite records cache game metadata and availability, but do not cause the directory to be scanned. The File Manager separately adds the same resolver result as an authorized root. Copyparty's external-volume plan uses configured category directories only and does not include this automatic ROM directory.

The File Manager's inability to browse other card folders is currently an OFFGRID application policy: it authorizes configured category roots plus the special ROM directory, never a physical volume root. It is not evidence that Termux cannot enumerate the card root. The running Termux Node process successfully enumerates the removable volume root to find `/ROMS`, and the ROM directory is readable and browsable. That check does not prove every other card directory is readable. Termux's removable alias is app-specific, and Android scoped storage still restricts other apps' private directories. The implementation has no Android Storage Access Framework (SAF) tree grant or general folder picker.

The recommended architecture separates physical volumes, permitted shared directories, and service assignments. Keep existing logical IDs and files, register `/ROMS` explicitly as a legacy active ROM directory, make File Manager Quick Access a convenience rather than the browsing boundary, and add only user-authorized shared directories to the File Manager allowlist. No file migration is needed. The next proposed implementation milestone is **5B.4C.3 — Unified storage resolution and explicit service assignments**; do not begin it before this audit is reviewed.

## Audit method and limits

Reviewed the current source, local Git history, previous 5B.3 and 5B.4C.1 reports, and live Moto responses. Read-only requests to `/settings/storage` and `/api/file-manager/roots` exposed the active assignments, storage IDs, paths, capacities, access states, and currently authorized roots. Android mount and `df` metadata were inspected over ADB. The live app returned HTTP 200 for Storage Settings and exposed the 5B.4C.1 root metadata shape. The app has no runtime endpoint that reports its source Git SHA; `155b115…` is the last successful deployment receipt and the current live File Manager exposes its expected root behavior.

No write probe was run. `readOnly: false` below reflects the implementation's `access(W_OK)` permission check; it is not a successful write test in this audit. The SQLite databases were not queried: the available game-library GET path can trigger a scan that updates cached rows, and several status services initialize or migrate their tables. Prior verified game counts are cited from the existing 5C.3 report instead. No scans, restarts, assignment changes, file operations, or content downloads were initiated.

The workspace already contained unrelated uncommitted Retro Gaming refinements and `PUBLIC_DOMAIN_EBOOKS_REPORT.md`; they were left unchanged.

## Physical storage inventory

| Physical volume | Android mount and filesystem | Termux/application path | Capacity and state | Access evidence |
| --- | --- | --- | --- | --- |
| Internal storage | `/storage/emulated` FUSE view over Android internal data; underlying `/data` mount is `f2fs` on `/dev/block/dm-71` | Termux home: `/data/data/com.termux/files/home`. User-visible shared-storage alias: `~/storage/shared`, which Termux maps to `/storage/emulated/0`. OFFGRID shared content: `~/nomad-shared`. | 114,535,923,712 bytes (106.7 GiB); 67,928,014,848 bytes (63.3 GiB) available. Available. | App reported both logical roots readable and writable by `access()`; the 5B.4C.1 check browsed their authorized category roots. No write probe in this audit. |
| Removable microSD `FF72-BBDE` | `/storage/FF72-BBDE` FUSE view; underlying `/mnt/media_rw/FF72-BBDE` is `exfat`. | Termux alias: `~/storage/external-1`, resolving to `/storage/FF72-BBDE/Android/data/com.termux/files`. The existing ROM folder is `/storage/FF72-BBDE/ROMS`. | 495,178,350,592 bytes (461.2 GiB); 59,194,736,640 bytes (55.1 GiB) available. Available. | App reported readable/writable access. Its live snapshot enumerated the card root and found `/ROMS`; 5B.4C.1 browsed ROM subfolders. No write probe in this audit. |

`df` reports FUSE views for the shared Android paths. The removable source is mounted exFAT; the internal device-mapper filesystem is f2fs. The physical flash-media model/partition beneath Android's internal mapper was not identified by this audit. No other removable volume was detected in the live Storage Settings response.

Android's `~/storage/shared` alias points to primary shared storage. Termux documents `~/storage/external-1` as the app-specific `Android/data/<package>/files` path on removable storage; the current storage resolver validates this boundary and the volume ID before accepting it. [Termux's installer creates the `shared` symlink from Android's primary shared directory](https://github.com/termux/termux-app/blob/master/app/src/main/java/com/termux/app/TermuxInstaller.java); [Termux documents the removable `external-1` path](https://github.com/termux/termux-tools/blob/master/doc/termux.1.md.in).

## Internal shared locations: why capacity is duplicated

The live settings response identifies these distinct roots:

| Logical ID / display label | Configured path | Physical volume | Relationship and consumer |
| --- | --- | --- | --- |
| `internal-shared` / `OFFGRID Internal Shared Storage` | `/data/data/com.termux/files/home/nomad-shared` | Internal storage | Dedicated OFFGRID/Copyparty shared directory inside Termux's private application home. The OFFGRID path default is `~/nomad-shared`; Copyparty uses it as its primary volume. |
| `android-shared` / `Android Shared Storage` | `/data/data/com.termux/files/home/storage/shared` → `/storage/emulated/0` | Internal storage | Termux's user-visible shared-storage alias. Configured category folders are under `NOMAD-Shared/<Category>`. Accessible through Android shared-storage permission and subject to scoped-storage rules. |

The roots are not the same canonical directory and neither is a subdirectory of the other. `StorageLocationsService.roots()` adds `android-shared` only when the real path of `~/storage/shared` differs from the real path of `nomad-shared`; the live response contains both. The configured directories are separate: for example, `nomad-shared/ROMs` versus `storage/shared/NOMAD-Shared/ROMs`. They share the same internal filesystem and capacity, not the same directory or permission boundary.

`nomad-shared` is separate from `NOMAD_HOME` application data (`~/nomad-m2b/data` in the recorded Termux deployment). The former is the shared content root; the latter contains the application database, service state and private data. The phrase “OFFGRID Internal Shared Storage” is a logical-root label, not a second physical disk and not an Android-public shared folder.

The dedicated `nomad-shared` path became the native Copyparty default in the 5B.2 integration (`23080bd`, 2026-12-09). The 5B.3 storage work formalized the `internal-shared` ID and discovered `android-shared` alongside removable aliases (`9f4dfe2`, 2026-12-10). Current Storage Settings renders a capacity card for each logical location, so it repeats the same total/used/available figures. The File Manager's `physicalVolumeKey` maps both IDs to `android-internal-volume` and its current sidebar explains the shared capacity and displays it once. There is no capacity sum that adds the two values, but the Settings presentation remains confusing.

This is a fork-specific model. Upstream Project N.O.M.A.D.'s Compose configuration uses a single host storage bind mount at `/app/storage` as the common store for content and child applications; its FAQ describes relocation by changing host bind mounts. The separate Termux `nomad-shared` and `NOMAD-Shared` trees are not that upstream volume model. See upstream [`management_compose.yaml`](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/install/management_compose.yaml) and the [storage FAQ](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/FAQ.md).

## Live service-content mapping

The live `/settings/storage` response contained three physical/logical location records, 13 configured category directories, and one automatically discovered ROM directory. “Available/writable” is the server's current path/access check; recursive readability was verified only where noted. Category assignments are persisted in private `NOMAD_CONFIG_PATH/storage-locations.json` (default `~/nomad-m2b/config/storage-locations.json`), not in SQLite. They identify a registered location ID; the category path is derived from that ID and category folder name. Multiple location IDs are supported per category, but arbitrary multiple directories on one volume are not.

| Category / location | Actual path | How selected or discovered | Consumers and visibility |
| --- | --- | --- | --- |
| ROMs — Internal | `/data/data/com.termux/files/home/nomad-shared/ROMs` | Explicit assignment `roms: internal-shared` (the default if absent) | Retro Gaming, File Manager, and the Copyparty primary shared volume. Appears in Storage Settings and File Manager. |
| ROMs — Android shared | `/data/data/com.termux/files/home/storage/shared/NOMAD-Shared/ROMs` (Termux `shared` alias → `/storage/emulated/0/NOMAD-Shared/ROMs`) | Explicit assignment `roms: android-shared` | Retro Gaming, File Manager, and a Copyparty external-category mount. Appears in Storage Settings and File Manager. |
| ROMs — microSD legacy | `/storage/FF72-BBDE/ROMS` | **Automatically discovered**, not in `assignments.roms`. It is a direct child of the detected removable volume named `ROMS`, matched case-insensitively. Its ID is `removable-FF72-BBDE-existing-roms-1a92d2b8`. | Retro Gaming and File Manager. Shown in Storage Settings' separate “Existing ROM folders” section, but is not selectable as a ROM assignment. **Not included by Copyparty's external volume planner.** This is the source of the unexpected discovery. |
| Books — Internal | `/data/data/com.termux/files/home/nomad-shared/Books` | Explicit `books: internal-shared` | Books & Documents scanner, File Manager, Copyparty primary volume. |
| Books — Android shared | `/data/data/com.termux/files/home/storage/shared/NOMAD-Shared/Books` | Explicit `books: android-shared` | Books & Documents scanner, File Manager, Copyparty external-category mount. |
| Books — microSD | `/data/data/com.termux/files/home/storage/external-1/NOMAD-Shared/Books` (Termux alias under `/storage/FF72-BBDE/Android/data/com.termux/files/NOMAD-Shared/Books`) | Explicit `books: removable-FF72-BBDE` | Books & Documents scanner, File Manager, Copyparty external-category mount. This is the origin of the folder label “Books · N.O.M.A.D. Shared”; the physical directory is inside Termux's app-specific card folder. The 5B.4C.1 inspection found the configured Books roots empty. |
| Music | `/data/data/com.termux/files/home/nomad-shared/Music` | Explicit `music: internal-shared` | File Manager and Copyparty primary volume. No separate native music player is registered. |
| Videos | `/data/data/com.termux/files/home/nomad-shared/Videos` | Explicit `videos: internal-shared` | File Manager and Copyparty primary volume. No separate native video player is registered. |
| Photos | `/data/data/com.termux/files/home/nomad-shared/Photos` | Explicit `photos: internal-shared` | File Manager and Copyparty primary volume. No separate native photo library is registered. |
| Documents | `/data/data/com.termux/files/home/nomad-shared/Documents` | Explicit `documents: internal-shared` | Books & Documents scanner, File Manager, Copyparty primary volume. |
| Downloads | `/data/data/com.termux/files/home/nomad-shared/Downloads` | Explicit `downloads: internal-shared` | File Manager and Copyparty primary volume. |
| Software | `/data/data/com.termux/files/home/nomad-shared/Software` | Explicit `software: internal-shared` | File Manager and Copyparty primary volume. |
| Translation Models | `/data/data/com.termux/files/home/storage/external-1/NOMAD-Shared/Translation Models` | Explicit `translation_models: removable-FF72-BBDE` | Bergamot engine/pack content; storage and pack metadata are in internal SQLite. The 5D.4 report says all six translation directions were installed on SD. Copyparty also includes assigned category directories in `/External/translation_models`; the File Manager does not list this category. |
| Notes | `/data/data/com.termux/files/home/nomad-shared/Notes` | Explicit `notes: internal-shared` | Native Notes stores Markdown files here and indexes records in internal SQLite. Copyparty's primary `nomad-shared` volume includes this subdirectory; File Manager does not list the Notes category as a shortcut. |

The current persisted assignment arrays are:

```text
roms:              internal-shared, android-shared
books:             internal-shared, android-shared, removable-FF72-BBDE
documents:         internal-shared
downloads:         internal-shared
music:             internal-shared
notes:             internal-shared
photos:            internal-shared
software:          internal-shared
translation_models: removable-FF72-BBDE
videos:            internal-shared
```

The File Manager's 12 roots are eight roots on `internal-shared`, two additional roots (`ROMs` and `Books`) on `android-shared`, one removable Books assignment, and the discovered removable ROM folder. Notes and Translation Models are intentionally excluded from its shortcut list. Storage Settings reports 13 configured category-root entries across 10 categories and treats discovered `/ROMS` separately.

### Fixed, application-managed content outside category assignments

These paths are derived from the private runtime data root, not from Storage Settings. They are not hidden service-category assignments and were not relocated by 5B.3:

| Content | Current runtime path | Storage / index behavior |
| --- | --- | --- |
| Main N.O.M.A.D. SQLite database | `$NOMAD_HOME/data/nomad.db` (`~/nomad-m2b/data/nomad.db` in the deployed environment) | Internal private storage. Notes, document metadata/reading positions, translation installation references, and EmulatorJS game IDs/favorites/recent state use internal DB records. |
| AI/llama.cpp model files | `$NOMAD_HOME/data/models` | Internal private storage; `native_model_manager_service` uses `paths.models`, not the Translation Models category. |
| Kiwix archives | `$NOMAD_HOME/data/zim` | Internal private storage; Kiwix helper and library index point here. |
| Map archives/assets | `$NOMAD_HOME/data/maps` | Internal private storage; map and collection update services use `paths.maps`. |
| RAG uploads | `$NOMAD_HOME/data/kb_uploads` | Internal private storage; managed by the knowledge-base service. |
| EmulatorJS runtime | `$NOMAD_HOME/data/emulatorjs` | Internal private storage; game ROMs and downloaded sidecar artwork remain on their source ROM directory. Game records reside in the main internal SQLite DB. |
| Books & Documents metadata/cache | Main internal SQLite DB | Source PDFs/EPUBs remain under assigned Books/Documents directories; covers, thumbnails, reading position and document metadata are cached internally. |

The app-owned directories are private to N.O.M.A.D. and separate from the Termux-home `nomad-shared` user-content root. This preserves critical runtime and database data internally while letting category content reside on removable storage.

## ROM exception: source and behavior

The exception originated in commit `0ac67b7` (2026-12-10), “Discover existing ROM folders on removable storage.” It is automatic discovery rather than a hardcoded absolute ROM path, persisted assignment, alias of the configured ROM folder, or cache-only behavior:

1. `StorageLocationsService.roots()` discovers Termux `external-N` aliases, validates the volume ID and `Android/data/com.termux/files` boundary, and reports available removable volumes.
2. `existingRomDirectories()` derives that volume's mount root from the validated alias, enumerates the root's direct children, and matches a direct directory named `ROMS` case-insensitively. It rejects symlinks and paths that are not the exact direct child.
3. It creates a deterministic location ID using volume UUID and a short hash of the folder name, labels it “existing /ROMS,” checks read/write access, and returns it in `snapshot.romDirectories`. It does **not** add the ID to `assignments.roms` or persist it as a selected category location.
4. `NativeEmulatorJS.performLibraryScan()` concatenates configured ROM category roots and `snapshot.romDirectories`, walks nested files, and uses a 30-second cache between ordinary scans. A normal rescan therefore sees current files in `/ROMS`; the SQLite game rows are cached metadata, not the source of discovery. A disconnected root makes records unavailable instead of deleting them.
5. `NativeFileManagerService.configuredRoots()` independently adds those same `romDirectories` as the special File Manager root `roms:<discovery-id>`. The C1 fix was needed because prior File Manager code used configured category directories only.
6. `planCopypartyExternalVolumes()` iterates `snapshot.directories` only; it does not consume `snapshot.romDirectories`. Since microSD is not assigned to category `roms`, Copyparty does not expose `/ROMS` through the current external-volume plan.

The user-facing label “ROMs · existing /ROMS” is generated from the discovery label; File Manager's `folderLabel` uses `ROMs · existing /ROMS`. It is not a separate persisted folder assignment. Storage Settings displays the path in its “Existing ROM folders” information section, which is a partial disclosure but not an assignment control. The live physical configuration confirms the mismatch: `assignments.roms` is internal + Android shared, while `romDirectories` contains `/storage/FF72-BBDE/ROMS`.

Prior 5C.3 physical verification found and launched the actual collection on the card, and 5B.4C.1 browsed `NES`, `Sega Genesis`, and `SNES` directly under that path. This confirms active scanning, not only stale records. We did not query the Moto's SQLite game rows during this read-only audit because the exposed game-library request can run the 30-second scanner and update records.

## Duplicate, alias, and overlap findings

- **ROM labels:** Internal and Android-shared ROM folders are separate configured directories on the same physical internal volume. `/storage/FF72-BBDE/ROMS` is a third real directory on the microSD, automatically scanned. These are not duplicate records or canonical aliases.
- **Books labels:** The three current Books assignments are distinct paths: internal `nomad-shared/Books`, internal `/storage/emulated/0/NOMAD-Shared/Books`, and microSD `Android/data/com.termux/files/NOMAD-Shared/Books`. The first two share a physical volume but do not have the same path; the third is removable. The C1 inspection reported all configured Books folders empty. The older duplicate labels were ambiguous because the old File Manager flattened them.
- **Other assigned categories:** The current config has one location per category except ROMs and Books. Within a location, category folders use fixed names; the settings UI cannot add two arbitrary directories from the same volume for one category.
- **Android shared capacity:** Both logical roots have identical `statfs` values because they share the internal filesystem. They are separate canonical directories; capacity is duplicated in Settings display but is not added together.
- **microSD overlap:** `NOMAD-Shared/Books` and `NOMAD-Shared/Translation Models` are separate directories under Termux's app-specific SD subtree. `/ROMS` is a direct card-root sibling outside that subtree. They share the same physical card but do not overlap. The C1 File Manager treats each authorized directory as a separate root and does not make the whole card root a parent navigation target.
- **Copyparty overlap:** Copyparty's primary internal volume is the entire `nomad-shared` directory, with external assigned roots mounted under `/External/<category>`. Its canonical-path deduplication skips category folders already nested under the primary volume. It will mount configured Android-shared/removable category directories but not the special ROM discovery path. At current auth-disabled LAN settings, clients allowed by the LAN policy can access whatever the Copyparty volumes expose; this is narrower than the Android filesystem but broader than the File Manager's category shortcuts because the primary Copyparty root contains all folders beneath `nomad-shared`.

## Storage Settings and service consistency

Storage Settings is backed by the central `StorageLocationsService`, persisted in a private JSON config. It currently reports physical/logical locations and category assignments; a category assignment is a location ID, and its directory is derived as either `<internal-root>/<category-folder>` or `<shared/removable-root>/NOMAD-Shared/<category-folder>`. Assignment changes do not move files. The setter creates/checks directories under the selected root and atomically stores new location IDs. Known unavailable locations can remain visible as unavailable and service callers avoid silent internal fallback.

Multiple volumes can be assigned to a category simultaneously, but the UI cannot select an arbitrary folder or two category folders on one volume. It exposes the special ROM discovery separately, not as an assignment. That is the primary inconsistency between settings and actual service behavior. Path disclosure is also too technical for ordinary users, and each Settings location card repeats physical capacity.

| Service | Storage behavior in the current implementation | Consistency result |
| --- | --- | --- |
| Retro Gaming | Scans all configured ROM roots **plus** the auto-discovered direct-child removable `/ROMS`; IDs incorporate `location_id` and relative path. | Only service with an automatic unassigned content directory. Library data is internal; ROM/artwork remain in place. |
| Native File Manager | Lists only eight assigned categories plus the ROM resolver exception. Each root is constrained by storage ID, canonical containment and symlink checks. | Mirrors configured category roots but is not a general shared-storage browser. It repeats the ROM special case deliberately. |
| Books & Documents | Scans configured `books` and `documents` directories only; document and reading records are internal. | Assignment-consistent; no card-root exception. |
| Notes | Reads Markdown from configured `notes` directories only; FTS/index metadata is internal. | Assignment-consistent; no card-root exception. |
| Offline Translator | Uses configured `translation_models` roots; model bytes are stored there while installation metadata is internal. | Assignment-consistent. Current assignment is removable SD. |
| Copyparty | Mounts the dedicated `nomad-shared` root as primary and configured category roots as external mounts. It ignores `romDirectories`. | Uses configured categories plus its distinct primary shared root; the legacy ROM is missing from Copyparty even though Retro Gaming and File Manager expose it. |
| Native AI/llama.cpp | Reads models from `$NOMAD_HOME/data/models`. | App-managed private directory, deliberately outside user storage assignments. |
| Kiwix | Reads ZIMs from `$NOMAD_HOME/data/zim`. | App-managed private directory, deliberately outside Books assignments. |
| Maps | Reads PMTiles/map assets from `$NOMAD_HOME/data/maps`. | App-managed private directory, deliberately outside user storage assignments. |
| RAG | Manages uploads in `$NOMAD_HOME/data/kb_uploads`. | App-managed path, separate from Documents assignment. |

No other user-content path matching `ROMS` was found in current storage service searches. Other fixed app-owned paths are explicit runtime storage, not hidden fallbacks. Native Music/Video/Photo readers are not registered as current services; those categories are usable through File Manager/Copyparty.

## File Manager boundary and microSD browsing

Android exposes `/storage/FF72-BBDE` as a FUSE mount over the exFAT volume. Termux's registered `external-1` alias is app-specific, but OFFGRID's resolver already derives the card's volume root from that alias and successfully calls `readdir()` there to find the `ROMS` child. The live snapshot reports the resulting `/ROMS` path as available and writable by permission check; the 5B.4C.1 physical user flow browsed its nested directories.

The current File Manager's restriction comes from OFFGRID policy: its root list is constructed from configured category directories and the special ROM directory. It never returns `/storage/FF72-BBDE` as a browsable root. It also excludes Notes and Translation Models from its category list. This means:

1. Android/Termux do **not** categorically block listing the removable volume root; the server's live ROM-discovery path demonstrates top-level enumeration.
2. OFFGRID does currently block general File Manager navigation there by design, to keep the authenticated API's filesystem scope finite.
3. The root enumeration proves access to the top-level entries and `/ROMS`; it does not prove every child directory or every file on the card is readable. Android scoped storage can still deny protected app/system locations. No broad all-card scan was attempted.
4. There is no SAF tree grant or user-selected directory registry in this web app. A future generic browser should show only selected, canonical, verified shared directories and must surface per-directory permission errors. Do not adopt `MANAGE_EXTERNAL_STORAGE`, root, or blanket access to other applications' private directories.

## Proposed unified storage architecture

Retain three distinct concepts and one central registry:

### 1. Physical volumes

Use a device record for each actual mounted filesystem: `Internal Storage` and `microSD Card` for this Moto. Keep the internal `internal-shared` and `android-shared` logical IDs for compatibility, but group them under the single internal device. A volume record owns status, filesystem, read/write capability and capacity, so capacity renders once per physical device. UI labels should not expose Termux IDs, app package paths, or UUIDs unless opened as diagnostics.

### 2. Accessible shared directories

Maintain a finite allowlist of user-content roots on each volume, identified by a stable volume ID plus canonical relative path, display label, access status, and grant source. The File Manager's Storage section opens those authorized directory roots; Quick Access displays Books, Documents, Downloads, Music, Photos, ROMs, Software, and Videos as shortcuts, not as the only possible browsing destinations. Add a directory only after the user's explicit selection/confirmation and after checking read/list/write capability. Where Android denies a directory, show the exact user action needed rather than falling back to internal storage.

The physical volume root can be offered as a navigation parent only if read-only capability checks succeed and the security grant explicitly authorizes browsing it. Exclude `Android/data` for other packages, `Android/obb`, Termux private `$HOME` except registered content directories, `$NOMAD_HOME`, system roots, credentials, DB/config/log/runtime paths, symlinks, and canonical escapes. Given current unauthenticated LAN access, browsing the full card should require a deliberate opt-in and a visible scope confirmation; preferably require authentication for broad shared browsing or allow only individual user-selected subdirectories. Do not silently broaden existing File Sharing access.

### 3. Service content assignments

Storage Settings should assign service categories to directory IDs, not just volume IDs. It must display every directory a service actively scans, including automatically discovered or legacy paths, and distinguish `configured`, `default`, and `legacy discovered` sources. Multiple directories per category remain supported. Changing assignments changes discovery only; it never moves/deletes files. Unavailable directories and their IDs remain saved, and services report them as disconnected instead of falling back.

Use the existing `storage-locations.json` / `StorageLocationsService` as the single authority rather than introducing a second service-specific storage registry. A schema version or additive fields may be needed to map existing volume assignments to existing category folder paths. Keep the existing IDs as aliases until all consumers and stored content records have been migrated.

## Proposed File Manager and Storage Settings UX

- Sidebar sections: **Storage** (Internal Storage, microSD Card) and **Quick Access**.
- Group `internal-shared` and `android-shared` under Internal Storage and show physical capacity once. Keep separate roots available only where their access boundaries or existing assignments require it.
- Use concise contextual shortcuts such as `ROMs — Internal`, `ROMs — Android shared`, `ROMs — microSD`, `Books — Internal`, `Books — Android shared`, `Books — microSD`, and `ROMs — microSD / ROMS` for the existing direct card-root library.
- Replace “Books · N.O.M.A.D. Shared” with “Books — microSD” in normal views; reserve canonical path, Termux alias, and volume ID for details/tooltips.
- Breadcrumbs include physical volume and actual directory, e.g. `microSD Card / ROMS / SNES` or `Internal Storage / OFFGRID / Books`.
- In Storage Settings, show a category row with every active directory, its physical volume, source type and availability. The current ROM exception must be shown as an active legacy root and either be explicitly adopted or left explicitly labeled as automatic; it must not be implied that only selected roots are scanned.
- Directory selection can use existing known-safe roots first, then a reviewed picker/allowlist for new paths. Do not imply a folder is available merely because the volume reports free capacity.

## Security, data compatibility, and migration

The current passwordless LAN setting makes a general File Manager expansion materially more sensitive: a LAN client can read/write through app routes according to the allowed root list. The existing root-ID allowlist, authentication middleware, CSRF/origin/host checks, lexical validation, canonical containment and symlink rejection are essential. A generic browser must not turn a guessed path or `..` into a wider file service. Consider requiring authentication or an explicit, scoped, administrator-confirmed shared-root grant before enabling broad browsing when auth is off.

Migration should be additive and previewable:

1. Snapshot current config assignments and registered volume IDs; do not infer a move from a directory name.
2. Register each current assigned category directory by its existing location ID and relative path without moving files or rewriting user data.
3. Register the current card `/ROMS` as an active legacy-discovered ROM directory, retaining its current location ID and current Retro Gaming behavior. Present the migration for review; do not silently remove the discovery path.
4. Keep game/document/note/translation metadata and IDs intact. Continue using existing `(location_id, relative_path)` identities; add aliases if a label changes, not new IDs. Mark unavailable roots as unavailable and preserve favorites, recent history, reading positions and installed-pack records.
5. Keep internal DBs, credentials, runtime configuration, AI models, ZIMs, maps and RAG state at their present internal paths. No blanket “move OFFGRID to SD” option.
6. Do not remove legacy directories or alter Copyparty volume config during data migration. After roots are made explicit, update service consumers together so Retro Gaming, File Manager, Copyparty and Settings all see the same registered ROM folder.

An eventual config migration may be enough; no SQLite schema migration is justified by this audit alone. If new stable directory grants need durable relationships that cannot fit the current config, propose a small additive storage-root table later, retaining existing IDs and creating backups before any schema/data change. No migration was performed in this audit.

## Recommended implementation stages and effort

| Proposed stage | Scope | Estimate |
| --- | --- | --- |
| **5B.4C.3 — Unified storage resolution and explicit service assignments** | Extend the current resolver with physical-volume grouping and explicit directory roots; transparently adopt the existing `/ROMS` behavior; make Retro Gaming, File Manager, Documents, Notes, Translator and Copyparty consume the same registered roots without changing content. | Medium, about 3–5 focused development days plus migration review. |
| **5B.4C.4 — Simplified File Manager and Storage Settings interface** | Separate Storage devices and Quick Access; concise labels and breadcrumbs; physical capacity once; deliberate, scoped directory authorization and assignment editing. Preserve current styling and operations. | Medium, about 2–4 focused development days. |
| **5B.4C.5 — Focused physical verification** | Moto tests for migration preview/persistence, root access and permission errors, SD ROM gameplay, file operations only within consented roots, passwordless-LAN exposure review, and restart/eject recovery. No content-moving tests. | 1–2 focused verification days, plus any user permission interaction. |

If the first-stage directory registry remains a small additive JSON extension, C.3 and C.4 can be combined. Keep C.5 separate because storage semantics and permission behavior need review on the actual Android device. These are recommendations, not authorization to implement.

## Findings not verified

- The exact canonical target returned by `realpath()` for the two internal logical roots was not included in any read-only HTTP response. The storage service includes both because their canonical paths differ; equal `statfs` values and Android mount data show they share one physical volume. Termux's documented `shared` alias points to `/storage/emulated/0`.
- No full recursive permission/readability survey of the card was made. Root enumeration and the existing `/ROMS`, Books, and Translation Models paths are established; arbitrary unrelated card directories were not opened.
- The physical SQLite rows for game, document, note, and translation metadata were not directly selected. Doing so through app library APIs could invoke scanners or table initialization; prior accepted reports establish the game collection and installed translation packs.
- The API does not expose the running source Git SHA. `155b115…` is the last deployment receipt, and the live root response matches that code path; no later Android deployment is recorded.
- Physical microSD removal/reinsert, Android reboot, true radio-off browsing, and new folder selection were not tested in this audit.

## Sources inspected

Local implementation: `admin/config/runtime.ts`, `admin/app/services/storage_locations.ts`, `admin/app/services/native_emulatorjs.ts`, `admin/app/services/native_file_manager_service.ts`, `admin/app/services/native_copyparty_service.ts`, `admin/app/services/native_documents_service.ts`, `admin/app/services/native_notes_service.ts`, `admin/app/services/native_translation_service.ts`, `admin/inertia/pages/settings/storage.tsx`, and `admin/app/controllers/settings_controller.ts`.

History: `23080bd` (native Copyparty root), `9f4dfe2` (storage registry and volume discovery), `16a2d7e` (Translation Models), `49e196a` (Notes), and `0ac67b7` (removable existing-ROM discovery). Physical context is in [5B.3 storage assessment](../MILESTONE_5B3_STORAGE.md), [5B.4C.1 verification](MILESTONE_5B4C1_FILE_MANAGER_STORAGE.md), [5C.3 library report](../MILESTONE_5C3_RETRO_LIBRARY.md), and [5D.4 translation verification](../MILESTONE_5D4_TRANSLATION_ANDROID.md).
