# OFFGRID Production Source-to-Managed Migration Plan

**Status: proposal only; production updates remain NO-GO.** This plan is based on the read-only 6B.5A inventory. It grants no deployment, service interruption, migration, restore, or cleanup authority.

## Target and versions

- Runtime root: `/data/data/com.termux/files/home/nomad-m2b` (selected through the persistent `$HOME/.nomad_env`).
- Active source: `/data/data/com.termux/files/home/nomad-src-ai-a35452f/admin`; accepted deployment record identifies `a35452f499538117374483e21d0d40764a9324a6`.
- Target release: **not selected**. It must be a reviewed, signed Android ARM64/Termux package with compatible Node 24 and native module ABI. Do not infer a candidate revision from repository HEAD.
- Existing key source: `nomad-m2b/config/app-key`, mode 0600. Preserve byte-for-byte; never create a replacement key for this existing runtime.
- Existing database: `nomad-m2b/data/nomad.db` and its WAL/SHM companions. The read-only check found integrity `ok` and 33 Adonis ledger rows. `PRAGMA user_version=0` is not a substitute for the Adonis migration ledger.

The installation is currently source-based. The two core Node processes run from the source tree; `nomad-m2b` has no managed `current`, `active`, or update marker. The active source reaches shared `node_modules` in `nomad-src-rb6-9fdab0d`; preserve both paths. Full installed source revision cannot be independently verified because the deployed tree has no Git metadata; the accepted deployment record is the revision evidence.

## Before an approval request

1. Refresh a read-only inventory: canonicalize launcher, `.nomad_env`, supervisor and every process CWD; all environment overrides; DB, WAL/SHM and actual migration ledger; key source; Redis persistence; storage registry and every assigned path; listener bindings; optional service interpreters, binaries and effective configs.
2. Select the precise target revision and create the Android package off-device. Review its signed manifest, native module ABI, per-file hashes, migration IDs/order and service declarations. Provision only a public trust key through an independently verified owner-controlled path. Keep private signing material off the Moto and out of Git/browser APIs.
3. Rehearse the exact package and migrations against a disposable Android Termux runtime with a paired DB/config checkpoint. Verify interrupted migration and restore there. Do not copy production DBs to the Mac.
4. Resolve every optional-service path and compatibility gate, especially Kolibri beta1's patched runtime and three-origin gateway. Prove the package does not replace service roots or content roots.
5. Re-measure Moto and Mac storage, estimate peak space using allocated bytes for the package, extraction, checkpoint/WAL, retained current source, target release and reserve. Moto currently has about 13.49 GiB free, below the 20 GiB warning threshold. Do not proceed below 10 GiB without new approval. The current inventory is not sufficient to promise expected post-migration free space.
6. Verify the production signing trust, anti-downgrade state, loopback-only owner authorization, session binding, CSRF, Host and Origin validation. Plain-HTTP LAN update grants remain prohibited.
7. Submit a separate exact production migration approval after those gates pass. Request a separate approval naming transaction and paired checkpoint before any restoration.

The proposed sequence now places **6C.1 independent application-state backup** and **6C.2 isolated restore verification before 6B.5B production migration**. The current on-device pair/checkpoint mechanism remains mandatory during the production transaction, but it is not a substitute for an independently stored and verified application-state recovery copy. See [application-state backup design](OFFGRID_APPLICATION_STATE_BACKUP_DESIGN.md) and [6B.5A.1 readiness review](MILESTONE_6B5A1_FINAL_PRODUCTION_READINESS.md).

## Proposed transaction

1. Confirm production HTTP health and DB integrity without touching service state. Acquire a durable exclusive transaction lock and verify no update journal is pending.
2. Stage the signed archive in private internal storage; validate signature, product/device/Node ABI, revision, expiry/revocation, downgrade counter, storage budget, archive containment and every file checksum before executing candidate code.
3. Extract to `nomad-m2b/releases/<revision>`; validate compiled app, production dependencies, native modules and included update planner. Keep the current source serving during staging.
4. Build a WAL-aware paired checkpoint of DB plus persistent configuration/key, environment, migration ledger, supervisor identities, storage registry and service-path manifest. Verify the checkpoint before stopping writers. Preserve its integrity manifest and the active source.
5. Stop only the managed OFFGRID Node writers. Keep Redis and optional services running unless the rehearsed migration explicitly proves otherwise and a separate plan justifies any interruption.
6. Apply only signed, manifest-listed forward migrations after ledger preconditions match. No seed, reset, schema downgrade, or unlisted SQL. Journal every durable phase.
7. Atomically write the stable selector and supervisor configuration for the new immutable release. Keep the prior source and dependency provider intact.
8. Start via the supported supervisor. Verify HTTP health, SQLite integrity and ledger, key equivalence without printing it, session/auth behavior, storage assignments and focused affected service routes. Record completion only after all gates pass.
9. If any step is interrupted or fails, stop candidate writers and persist `recovery-required`. Preserve both code trees, checkpoint and journal. **Do not automatically switch releases or restore data.** Report the exact transaction and request explicit restoration approval.

## Verification and downtime

Production verification should include health, SQLite integrity and ledger consistency; non-secret APP_KEY equality; configuration/storage-registry preservation; redis persistence; intended private listeners; targeted Kiwix, Maps, CyberChef, AI/embeddings, EmulatorJS, translation, books/notes, File Manager, Copyparty and Kolibri checks. Do not equate preserved metadata with runtime compatibility. Avoid unrelated service smoke checks; use a reviewed minimal matrix tied to actual package impact.

Downtime is **not measured**. Bound it during a production-shaped rehearsal, including writer stop, final checkpoint synchronization, migration, selector swap, start and acceptance probes. Abort before stopping if the measured bound or available storage is unacceptable. The existing package size alone is not a valid peak-storage estimate.

## Explicit gates and rollback policy

Production remains NO-GO until the refreshed physical path inventory, signed target package, production trust distribution, confidential local authorization, optional-service compatibility, Android migration/recovery rehearsal, exact storage preflight and security tests are complete. Deployment and restoration require distinct explicit owner approvals. Preserve the source release, previous known-good revisions, dependency provider, migration checkpoint, journal and all user data until a later exact-path retention review authorizes otherwise.

## Current blockers

- No selected target revision, production-signed package or production public trust key.
- Legacy source layout has no production update marker or managed supervisor adapter.
- Target manifest and ledger mapping are not prepared; no production migration has been run.
- Production optional-service effective paths/versions are only partly captured; Kolibri process/runtime selection needs a fresh check.
- Storage registry assignments were not emitted by the sanitized helper and require canonical re-read.
- No production-shaped migration/recovery rehearsal or confidential production authorization verification.
- Available Moto space is below the 20 GiB warning threshold.

See [Milestone 6B.5A](MILESTONE_6B5A_PRODUCTION_COMPATIBILITY.md) and [storage review](6B5A_STORAGE_RETENTION_REVIEW.md).

## 6C.1 backup-engine gate (local prototype only)

The 6C.1 local engine now writes/verifies a versioned AES-256-GCM encrypted state bundle, uses SQLite's backup API for OFFGRID state, preserves the selected APP_KEY/configuration pair, and checks schema/migration-ledger identity. Its 13 focused synthetic tests, Node 24 TypeScript check and targeted lint pass. No production export, service call, service interruption or state change occurred. Unknown/installed optional services remain partial; Redis and pinned Kolibri are not captured. The bundle excludes external offline libraries and does not provide complete Termux-loss recovery. See [6C.1 report](MILESTONE_6C1_INDEPENDENT_STATE_BACKUP.md), [format](OFFGRID_BACKUP_FORMAT.md), and [CLI guide](OFFGRID_BACKUP_CLI_GUIDE.md).

This implementation milestone does **not** satisfy the independent production backup gate for migration. Before any production export, refresh actual service/data paths and sizes, verify external destination/peak capacity, implement or explicitly pause all required stateful services, and establish the exact beta1 Kolibri backup behavior. Run 6C.2 only against a disposable isolated fixture, then obtain a separate approval naming the production runtime, destination and export operation. Production migration remains **NO-GO**.
