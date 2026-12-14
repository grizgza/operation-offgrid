# Milestone 5B.4C.3 — Unified Storage Resolution and Explicit Content Assignments

**Status:** Complete on macOS; Android deployment intentionally deferred.
**Baseline:** `0da0edb` (5B.4C.2 audit).

## Implementation

The existing storage service now distinguishes physical volumes, service content directories, and File Manager authorized roots in one persisted registry. It retains the existing location identifiers used by services and game records while adding `volumeId` to resolved directories. `nomad-shared` and Android shared storage remain separate logical locations grouped under one internal physical volume, so their capacity is reported once. A removable card is its own volume. Storage capacity and status are derived from the physical-volume inventory.

Service assignments remain category-specific and may contain multiple locations, including multiple directories on a single volume. The registry supports validated relative directory references and removable-volume child references. Unavailable assignments remain in configuration and resolve to disconnected/unavailable state; consumers do not fall back to internal storage. Notes, Retro Gaming, translation/storage responses, File Manager and Copyparty now consume the centralized resolution model while retaining their different data and exposure requirements.

### Legacy removable ROM migration

At startup, the service performs an idempotent migration for the previously hidden direct-child `ROMS` directory on an accessible removable volume. Matching is case-insensitive. The assignment stores the removable volume ID and a validated child name, rather than trusting a stale absolute mount path. The stable directory identifier follows the existing legacy ID derivation, preserving Retro Gaming library record references. The migration adds that ID to the ROM assignment and persists it in `explicitDirectories`; no ROM, artwork, library row, favorite, or play history is moved, copied, renamed, or deleted.

If the removable volume is absent during startup, migration retries when it is next visible. Once migrated, removing the ROM assignment stops library discovery; the persistent directory reference can be selected again explicitly. The old automatic scan is no longer a service discovery source.

### File Manager authorization and Copyparty

File Manager roots are represented separately from service assignments. A one-time migration freezes the preexisting File Manager scope into `authorizedRoots`; the existing removable ROM folder remains authorized because it was already exposed. New service assignments do not automatically grant File Manager access. The storage service provides an explicit authorization operation for a user-selected directory, with path validation and stable IDs, for a future picker interface. Absolute root paths are omitted from settings and translation responses where they are not needed.

Copyparty continues to receive the existing configured category roots only. Explicit custom directories are not added to its volume plan, so the ROM migration does not silently broaden Copyparty or LAN exposure. Its loopback listener and protected gateway are unchanged.

## Security and compatibility

- Relative paths reject traversal, empty segments, dot segments, and reserved `.nomad-` names. Resolved paths are canonicalized and checked against the authorized location; symlink and path escape checks remain in place.
- Removable ROM roots must resolve to the expected removable volume and a direct child directory; mount changes do not redirect the saved assignment.
- File Manager browsing still requires an authorized root. Android/Termux readability alone does not authorize web access.
- Existing storage config is read with defaults for fields absent from legacy JSON. The migration is repeatable and deduplicates stable IDs.
- No SQLite schema migration was required; registry state is stored in the existing internal `storage-locations.json`. Library metadata and records are untouched.
- No Android permission, network/authentication setting, user file, service install, or external-storage mount was changed.

## Backend contract and remaining interface work

`StorageSnapshot` now returns:

- `volumes`: physical volume ID/label, member logical location IDs, capacity and availability once per physical device.
- `locations`: backward-compatible logical roots.
- `directories`: active service-specific resolved directories with category, stable directory/location identity, `volumeId`, path (internal service contract), availability, read-only status, source and validated relative path.
- `authorizedRoots`: roots independently available to File Manager, including availability and read-only state.
- `romDirectories`: persisted ROM directories, including whether each is assigned, for explicit settings controls; this is not an automatic scan list.
- `assignments`: the saved category mapping.

`setAssignments` validates assignments and preserves disconnected references. `assignContentDirectory` adds an existing directory to a service category without moving it or granting File Manager authorization. `authorizeDirectory` creates a distinct File Manager authorization. The next 5B.4C.4 milestone still needs the physical-volume navigation, safe directory picker/consent flow, Quick Access, simplified labels and storage-aware breadcrumbs. No broad browsing route or new UI for authorizing arbitrary roots was introduced here.

## Verification

- Focused storage, native File Manager, and Copyparty unit suites: **14 passed**.
- EmulatorJS library suite: **14 passed; 1 unrelated existing style assertion failed**. The migrated uppercase `ROMS` test passed and confirms legacy identity is preserved and unassignment prevents rediscovery. The failure expects `--page: #f7eedc` in the already user-modified, unrelated `admin/resources/native/emulatorjs/library.css`; that preexisting Retro Gaming edit was preserved and not changed for this milestone.
- Production File Manager HTTP regression: **1 passed**, including authenticated multi-megabyte streaming within configured storage.
- TypeScript typecheck: **passed**.
- Production build: **passed**. Existing Vite warnings remain for topographic SVG resolution and large chunks.
- `git diff --check`: passed before closeout.
- No physical Android deployment or device tests were run, as required by scope.

## Limitations

The current milestone establishes backend resolution and minimal Storage Settings visibility. Selecting arbitrary shared directories through a user-facing authorization picker, broader per-category directory management, and Moto validation remain for 5B.4C.4/5B.4C.5. ROM discovery on Android has not been retested after this macOS-only change. Other services that store runtime assets or databases internally remain on their existing specialized paths; those are not user-content assignments.
