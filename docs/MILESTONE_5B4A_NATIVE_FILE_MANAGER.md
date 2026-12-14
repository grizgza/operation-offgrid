# Milestone 5B.4A — Native File Manager Assessment

Assessment only. No production File Sharing route, dashboard destination, Copyparty installation, storage assignment, user file, database schema, or Android device was changed. The existing Copyparty interface remains the production destination pending approval and implementation in 5B.4B.

## Recommendation

Choose **Option B: a native React interface backed by a small AdonisJS file API**. Use the existing Inertia/React stack, OFFGRID shared components, authentication/session/CSRF middleware, and `StorageLocationsService`. This avoids coupling a new UI to Copyparty's browser protocol and allows the UI to present only the storage categories already assigned by the user. Copyparty can remain installed and available as the current service during development; whether to keep an Advanced File Manager option is a later product decision.

No additional package is needed. Node's built-in `fs`, `stream`, `crypto`, and `pipeline` APIs cover the initial operations and bounded-memory transfers.

## Findings

| Area | Existing behavior and assessment |
| --- | --- |
| Copyparty and gateway | Copyparty 1.20.29 is pinned and managed by `NativeCopypartyService`. It binds to `127.0.0.1`; `NativeFileSharingController` proxies the interface through same-origin `/file-manager/`, streams request and response bodies, rejects foreign write origins, and applies LAN/authentication policy. Copyparty's actual up2k handshake, chunk upload, resume, download range, folder creation and UI are already covered by production integration tests. Its native interface and existing gateway are the lowest-risk option if retaining its UI; a separate native UI would need to reproduce its request/protocol behavior, including the up2k handshake. The scope explicitly avoids reverse-engineering that undocumented browser protocol. |
| Native storage | `StorageLocationsService.snapshot()` provides configured categories, volume IDs/labels, paths, availability, read-only state and capacity. `directories(category)` returns currently available directories only; the snapshot also retains unavailable/disconnected category records and saved assignments. External locations are limited to Termux-supported aliases, including scoped removable-volume aliases. This is the right source for quick links and must remain the only source of permitted roots. |
| Auth and request protections | Registered routes receive session, admin authentication, body-parser and Shield middleware. The global origin validator and Shield protect mutations. Existing Copyparty routes have a narrowly scoped CSRF exception because its own browser UI does not send the N.O.M.A.D. token; a native UI should not use that exception. |
| Simpler operations | Node filesystem APIs can list a directory, create a folder, rename, copy, move and delete without a separate library. Same-volume moves can use rename. Cross-volume moves need a temporary destination file, streamed copy, content verification and atomic publication before deleting the source. Existing user content need not be reorganized. |
| Upload and download | Raw request and response streams with `stream/promises.pipeline` provide backpressure and bounded buffers. The existing body-parser config currently leaves Copyparty streams raw; 5B.4B should add a narrowly scoped raw-stream route for native uploads rather than parsing the body into memory or multipart temp files. Upload to a unique temporary file using exclusive creation, then publish only after completion and conflict checks. Stream downloads from a validated file handle; support cancellation by destroying the pipeline and removing incomplete temporary uploads. Set attachment disposition, a safe content type, and `X-Content-Type-Options: nosniff` so uploaded HTML/SVG is not executed from the trusted app origin. |

## Disposable feasibility exercise

Using only Node built-ins and a self-cleaning temporary directory, I created two category folders, streamed a generated 32 MiB fixture into a temporary upload file, published it, copied and moved it, and compared SHA-256 at each stage. The source, streamed-upload and moved-copy hashes all matched: `4129e64d367438cd5eee602be156c38abd84c2bc3d3a1fd950bd8f7af333629d`. The temporary files and directory were removed. This validates the local stream/filesystem primitives; it was not an HTTP endpoint, Android, LAN, or memory-profile test.

## Proposed 5B.4B scope

- Add a `File Manager` page in the existing app shell and a service card destination only when the implementation is approved. Use the established semantic tokens, shared toolbar, responsive layouts and standard file/folder icons.
- Provide category quick links for Books, Documents, Downloads, Music, Photos, ROMs, Software and Videos, each using its own configured directory. Show capacity and available/unavailable/read-only state from the storage snapshot. Do not create a second storage configuration system.
- Represent navigation with a storage category/location ID and a relative path. Never accept an arbitrary absolute path from the browser. Resolve and validate every path against the selected assigned category root; reject traversal and symlink escapes, reject unsupported storage states, and do not redirect unavailable external writes to internal storage.
- Implement bounded-memory raw streaming upload/download, multiple files and browser-supported folder uploads, progress, cancellation, and explicit overwrite handling. Defer resumable uploads: Copyparty's up2k is already resumable, but carrying that protocol into a new UI would add coupling and complexity. Label initial uploads as ordinary, non-resumable transfers.
- Implement listing, breadcrumbs, back/forward, grid/list, simple client/server filename filtering, sorting, multi-select, folder creation, rename, copy, move, and confirmed deletion. Cross-volume move must verify the completed destination before source deletion. Report interrupted operations and preserve both copies if verification or cleanup is uncertain.
- Use temporary names outside visible listings and clean abandoned partials safely. Keep hidden application/runtime roots inaccessible. Revalidate destination conflicts and write permissions immediately before mutation; use exclusive file creation/rename semantics where supported.
- Keep current Copyparty and `/file-manager/` route available during implementation and rollout. Do not expose or alter the user-facing destination until physical verification and approval.

## Security and platform limits

The file API should receive only category/location identifiers and normalized relative paths. It must re-read the current storage snapshot per operation, require an available assigned root, enforce read-only permissions, reject symlink components and canonical paths outside that root, and avoid serving active content inline. Path validation must account for symlink changes between validation and use: combine component checks, canonical-root checks and no-follow file opens/revalidation around mutations; do not rely on string prefix checks alone. Transfers use request streaming and cancellation rather than whole-file buffers. Authentication, origin/CSRF, host validation, and LAN policy stay on the existing middleware path.

Android access remains bounded by Termux's granted shared-storage access and app-specific external-storage aliases. A card or category that is absent or unavailable must be displayed as unavailable; ordinary app filesystem APIs cannot bypass scoped-storage limits or safely make arbitrary Android directories available. No physical Android test was part of this assessment.

## Resumability and remaining questions

Defer resumable upload sessions in the initial native manager. The existing Copyparty up2k implementation is resumable and already verified, but using it from the React UI would retain protocol coupling this architecture is meant to avoid. Ordinary uploads remain cancellable and must not leave partial files presented as completed items. A later milestone can revisit resumability based on real large-file usage.

Implementation should settle the maximum allowed upload size, multi-select action UX, and the exact confirmation flow for replacing files. These do not block the architecture choice. No implementation blocker was found.

## Verification boundary

Repository inspection and the disposable local filesystem/stream exercise above were completed on macOS. No dependencies were added; no automated suite, production build, physical device, Copyparty process, or LAN behavior was exercised for this assessment. Focused route/security/streaming tests, production build and typecheck belong to 5B.4B; scoped SD/offline/LAN acceptance belongs to 5B.4C.
