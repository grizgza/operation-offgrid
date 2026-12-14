# Milestone 5B.4C.4 — Unified Storage, File Manager and Storage Settings Interfaces

**Status:** Implementation and focused verification complete on macOS; physical Android deployment deferred to 5B.4C.5.
**Baseline:** `27ac56a` (5B.4C.3 unified storage assignments).

## Interface changes

### Physical storage and File Manager navigation

The File Manager now builds its navigation from the physical-volume inventory rather than treating each logical storage alias as a device. Internal OFFGRID shared files and Android shared storage appear under one Internal Storage entry; removable media appears under microSD Card. Capacity, usage, read/write state and filesystem are rendered once per physical volume. A volume remains visible when it is disconnected or currently has no authorized folder. Its folders are the distinct authorized logical roots; the UI does not present virtual roots as real filesystem directories.

Quick Access is a separate list below physical volumes. It is generated only from native File Manager authorized roots, with category icons and short names. The backend removes canonical duplicate roots while preserving distinct folders. No service assignment by itself adds a Quick Access shortcut or grants File Manager access. Existing list/grid modes, sorting, search, file operations, transfer progress, conflict handling and the Advanced File Manager link remain in place.

Breadcrumbs show the physical volume, a human-readable authorized root such as `OFFGRID Shared / Books` or `ROMS`, and folders below that root. No absolute Termux paths are sent to or displayed by the browser. A disconnected location reports an availability error and is never redirected to another volume.

### Storage Settings and explicit assignments

Storage Settings now groups physical capacity once per device and lists active per-category directories with volume, relative path, availability and read/write state. The existing migrated microSD `ROMS` directory appears as an explicit ROM assignment. Removing an assignment only changes that service's discovery; it does not alter the files. The saved ROM reference remains visible as unassigned and can be reassigned directly, including the legacy `/ROMS` folder that Android's scoped Termux alias cannot browse from its root.

Each category has an Add Folder action. The shared directory picker selects a physical volume, then an accessible logical root, browses folders only, shows storage-aware breadcrumbs, and supports selecting the current folder or cancelling. The server validates the selected location and relative path, resolves it canonically and rejects symlink escapes. Multiple assignments remain supported where the backend permits them; the existing minimum assignment per category is retained. Assignments never move, copy, rename or delete content.

### Shared-storage authorization

Manage File Manager Access shows each authorized directory, physical volume, availability and writable/read-only status. An additional directory is added only after selecting a folder, acknowledging the access warning and posting an explicit confirmation. When LAN is enabled without authentication, the confirmation states that reachable LAN clients can browse and modify writable authorized files. Additional authorizations can be revoked after confirmation; the established migrated roots cannot be revoked through this additional-access control. Service assignments remain independent.

The new picker lists only folders inside known logical roots and excludes Android private/system and reserved application-data directories. For removable media, the general picker is restricted to the Termux-accessible `NOMAD-Shared` subtree. Android scoped-storage restrictions are not bypassed; the existing explicitly migrated direct-child `ROMS` assignment remains available through its saved reference. Root listing failures are reported as permission/storage errors, not as an empty filesystem.

### Responsive behavior

The pages use the existing OFFGRID semantic theme tokens, card and button components. Storage cards stack on narrow screens and become a two-column layout at tablet widths. The folder picker is a viewport-bounded modal with independently scrollable directory entries and safe-area-friendly spacing. File Manager's physical navigation retains its mobile collapse control. Long names wrap or truncate without exposing paths or introducing horizontal page scrolling by design.

## Backend and security contracts

- `GET /api/storage/directories?locationId=…&path=…` returns directory names and relative paths only, under a detected logical root. It enumerates directories, rejects symlinks, checks canonical containment, filters private paths and reports disconnected/permission-denied state.
- `POST /api/storage/assign-directory` validates and persists a service assignment in the central registry. It does not authorize File Manager access or expand Copyparty.
- `POST /api/storage/authorize-directory` requires `confirmed: true`, validates the selected directory and creates an independent File Manager allowlist record.
- `POST /api/storage/revoke-authorization` requires confirmation and can revoke only additional `shared:` authorizations.
- Existing global session/authentication, origin/host, CSRF and LAN middleware continues to apply. Storage page and update payloads omit absolute paths.
- Copyparty configuration and authorized mounts were not changed.

## Verification

- Focused storage, File Manager and Copyparty unit tests: **16 passed**. Coverage includes physical grouping/capacity, assignment independence, authorized general browsing, the removable `NOMAD-Shared` boundary, symlink filtering, traversal rejection, authorization confirmation/revocation, persistent ROM migration and unchanged Copyparty scope.
- TypeScript typecheck: **passed**.
- Production build: **passed**. Existing large-chunk and topographic SVG runtime-resolution notices remain.
- Isolated production File Manager HTTP test: **1 passed**, including login enforcement, disconnected assignment behavior and multi-megabyte streaming.
- `git diff --check`: passed.
- No physical Android deployment or device test was performed.

### Browser screenshots and visual verification

The requested 390px, 768px and 1440px browser screenshot pass was attempted but not completed. The local Adonis dev server attempted to bind `0.0.0.0:3333` even with a loopback override, and the workspace sandbox rejected the listener with `EPERM`. The only available application browser tab points to the physical Moto, and using it would constitute a deployment/device check outside 5B.4C.4 scope. Therefore no screenshots are attached and pixel-level live browser verification is pending; the responsive layout was reviewed in source, built, and typechecked. This limitation is not represented as a successful browser test.

## Known limitations and next milestone

- Physical Moto verification, storage permission behavior, real SD browsing and responsive device screenshots are reserved for 5B.4C.5.
- Android only grants this Termux installation the documented app-specific removable path. The picker cannot enumerate arbitrary SD card root content; this is intentional. Existing `/ROMS` is preserved and visible as a saved ROM assignment.
- Additional File Manager authorization is intentionally constrained to safe logical user-content roots; it does not grant access to a whole removable volume or to private app/system directories.
- Broader automation of service-specific constraints and any additional migration of hidden storage exceptions require evidence from the physical acceptance phase.
- No changes were made to Copyparty, LAN/authentication preferences, physical folders, ROMs, documents, or other user data.
