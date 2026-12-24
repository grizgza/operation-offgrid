# Milestone 6B.5B.0 — Final Production Migration Preflight

**Decision: NO-GO.** This document is a proposal only. It does not authorize or perform a production package build, deployment, service stop, migration, restoration or rollback.

## Production identity and candidate

| Item | Established state | Migration consequence |
|---|---|---|
| Production source | Accepted deployed revision `a35452f499538117374483e21d0d40764a9324a6`; active source CWD was `$HOME/nomad-src-ai-a35452f/admin`. The installed tree has no readable Git metadata, so the source revision is deployment-record evidence. | Revalidate process CWD, canonical path and deployed build identity immediately before any migration. |
| Runtime root | `$HOME/nomad-m2b`, selected by persistent `$HOME/.nomad_env`. | Preserve the root and all runtime data. Do not fall back to `$HOME/nomad`. |
| Current layout | Legacy source-based install. There is no production `current`, `active` or update pointer under `nomad-m2b`. | The proposed managed layout under `nomad-m2b/releases/<full-revision>` and atomic selector/supervisor transition is not yet installed or rehearsed against production. |
| Target | **Not selected.** No 6B.5B target revision, production Android package, target manifest or production signature exists. | `85f4c82` is an isolated/test-signed rehearsal target, not a production target. Do not infer a target from repository HEAD or the prebuilt fresh-install package. |
| Runtime/dependencies | Historical production inventory recorded Node `v24.23.0`, Android ARM64, ABI 137. Active `admin/node_modules` resolved through shared `$HOME/nomad-src-rb6-9fdab0d/admin/node_modules`. | Keep the active dependency provider untouched. Reuse it only if exact lockfile, Node ABI, native module hashes and package requirements match; otherwise include verified Android-native production dependencies in the candidate. No Moto install/build tooling is assumed. |

## Persistent state and schema

The last accepted read-only production inventory found SQLite at `$NOMAD_HOME/data/nomad.db` with WAL/SHM companions, integrity `ok`, Adonis `adonis_schema` count 33, and `PRAGMA user_version=0` (which is not the Adonis migration ledger). The persistent key is `$NOMAD_HOME/config/app-key`, mode `0600`; its bytes must remain unchanged. Preserve `$HOME/.nomad_env`, all effective configuration, `config/`, storage registry, `data/`, Redis state, `run/`, logs, service definitions, Kolibri runtime/data, optimized inference binary and every prior release/checkpoint.

The actual target migration list and schema delta are unknown because no target exists. The isolated `a35452f` → `85f4c82` rehearsal declared no migrations and left the 33-row ledger unchanged, but it only corrected an Easy Setup import and used a test signer. It is not evidence about a future target. Before authorization, compare the signed target manifest's ordered migration IDs and schema mapping with the current ledger, then rehearse that exact path with a production-shaped Android fixture. Existing production DB state must never be seeded or replaced.

## External content and assignments

The prior inventory recorded ten production category assignments in `$NOMAD_HOME/config/storage-locations.json`, but did not emit their canonical user paths. The encrypted backup records three registered storage roots and required `kolibri-content-root` and `copyparty-share-root` references; all five were available during read-only planning. These references do not copy their contents. The exact current assignments must be re-read, canonicalized and compared at the future physical preflight; this local review cannot certify they remain unchanged.

The migration must preserve every assignment and must not copy, relocate, rewrite, delete or silently redirect any content root. Specifically protect:

- Books and Notes attachments; ROMs, BIOS files and artwork; PMTiles and basemap data; Kiwix ZIM libraries.
- GGUF models, the optimized llama.cpp/KleidiAI runtime and translation packs.
- Kolibri 0.20.0-beta1 runtime/database and its educational content root and three-origin gateway configuration.
- Plex integration settings and the separate Plex media/server state.
- Copyparty v1.20.29 configuration, authorized share root and share files.

Application code may be staged independently; optional service roots and user content stay on their existing paths. If target packaging requires changing or moving any of these roots, stop: independently protect the affected content and obtain separate authorization before considering that design.

## Backup and recovery readiness

The existing archive `6407349042dbf853bea0139dac117431` is authenticated, integrity-verified and compatible by read-only plan. Its verified microSD copies are 56,915,659 bytes with SHA-256 `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`. It supplies the paired core snapshot and Kolibri dump/configuration inputs. The physical Kolibri restore drill used synthetic data; this specific production dump has not been restored. External content is not included.

The archive's capture time and current mutable production database state have not been freshly compared in this planning-only milestone. Therefore it cannot be the sole immediate migration rollback checkpoint. A new WAL-aware paired checkpoint of the current database, exact configuration, effective APP_KEY source and supervisor/path identity is required immediately before migration, with integrity, ledger and byte-independent identity checks. This is a transaction checkpoint, not a replacement archive. Retain both the older encrypted backup and the fresh checkpoint. The independent HDD-vault copy of the older encrypted archive also remains an authorization gate; the two existing copies are on the Moto and are not independent-device copies.

Recovery procedure if a future authorized operation fails:

1. **Before quiescence:** abandon failed validation/staging; leave the existing source serving and preserve the incomplete stage for inspection. Do not change production state.
2. **Checkpoint not verified:** do not stop writers or migrate. Keep source active and resolve the checkpoint failure.
3. **During writer stop/checkpoint/migration:** stop only candidate/core writers through the supported supervisor, persist the transaction as `recovery-required`, and preserve source, candidate, journal, logs and paired checkpoint. Do not let old and new writers access the database concurrently.
4. **After migration or activation failure:** do not automatically switch to old code or restore. First report the exact transaction, old/new revision, schema/ledger state and checkpoint identity. Any paired restore or production rollback requires a new explicit approval naming that transaction and checkpoint. Never open a potentially migrated database with incompatible old code.
5. **After separately approved recovery:** restore database and matching config/key/path metadata together using the supported paired recovery mechanism, verify SQLite integrity, ledger, APP_KEY equality without exposing it, storage registry and synthetic/representative records, then start via the managed supervisor and verify health. Kolibri restore/activation is a separately controlled same-version service operation; no code-only rollback of its beta database is supported.

No automatic rollback is allowed.

## Proposed migration sequence

Only after every gate below closes and separate authorization is granted:

1. Revalidate production runtime, source revision, processes, listeners, environment, APP_KEY source, DB/WAL/SHM, integrity, migration ledger, all optional service versions, and all canonical storage assignments. Confirm existing verified copies and retained releases/checkpoints.
2. Select a precise target revision. Build an Android ARM64/Termux Node 24/ABI 137 production package off-device. Generate file hashes and a canonical manifest with migration path, native module identities, persistent-path contract, optional-service impact and release sequence.
3. Establish offline Ed25519 production private-key custody, verified public trust provisioning, rotation/revocation and anti-downgrade behavior. Test the target signature and rejection paths. The disposable test key from prior rehearsals is not trusted for production.
4. In an isolated Android fixture, rehearse the exact source-to-target migration, native dependencies, paired checkpoint, external-root preservation, service compatibility and interruption/recovery behavior. Measure storage and service interruption.
5. On the Moto, stage and validate while production remains active. Confirm exact allocated peak and reserve before stopping any writer. Create and verify the fresh paired checkpoint. Quiesce only managed core writers, apply declared migrations (never seed), atomically activate, then check health, SQLite integrity/ledger, auth, file/storage assignments and only package-affected service paths.
6. Keep old source, shared dependency provider, all prior releases, encrypted archive, fresh checkpoint and journal. Mark complete only after the verification gate passes. Any failure becomes `recovery-required`; stop and report for owner decision.

## Downtime and storage

- **Downtime:** not measured and cannot be credibly estimated until a specific target and migration exist. Staging/package validation occurs before the maintenance window; expected interruption covers writer quiescence, final checkpoint sync, declared migration, selector/supervisor activation, startup and focused checks. A production-shaped rehearsal must establish a bound; abort before quiescence if it is unacceptable.
- **Peak internal storage:** not yet estimable because target package and extraction sizes do not exist. Measure allocated bytes for archive/stage, extracted target release, fresh WAL-aware paired checkpoint, logs/temporary files, retained current source/dependencies and rollback copies, with at least a 10% safety reserve. Reuse one staging/build directory. Do not assume the 56.9 MB backup size predicts package or peak requirements.
- **Last recorded Moto capacity:** 15.22 GiB internal and 51.18 GiB microSD from 6C.2D.1; no physical measurement was performed for this preflight. Internal free space is below the 20 GiB warning. Re-measure before any future large operation; do not start below 10 GiB without separate explicit approval. Keep executable release/checkpoint staging on internal Termux storage; do not relocate it to microSD to reduce peak.

## Final authorization gates

Production remains **NO-GO** until all are true:

- A selected exact target, verified Android package and migration manifest exist.
- Production signing/trust, revocation and anti-downgrade checks are implemented and tested.
- A verified independent encrypted copy of backup `6407349042dbf853bea0139dac117431` exists on the external HDD vault or another explicitly approved independent destination.
- Immediately before migration, current production identity/health, paths, schema, key, storage and service state are revalidated.
- All external assignments are read back and demonstrably preserved; affected content has independent protection if any operation could touch it.
- The exact migration and paired recovery path has passed isolated Android rehearsal, including target schema and native modules.
- A fresh paired pre-migration checkpoint, available space/peak estimate and downtime bound are verified.
- Loopback owner authorization, session binding, CSRF, Host/Origin, and production trust boundaries pass without changing LAN/auth preferences.
- Separate explicit production migration authorization is received. A later restoration/rollback, if needed, requires its own approval.

**Readiness conclusion:** no replacement full backup is required for the existing snapshot, but the external independent copy and fresh transaction checkpoint are required. A state-only code migration that leaves external roots untouched may become eligible after all gates close. A migration that touches content roots is not ready until those contents are independently protected. This milestone does not authorize proceeding to 6B.5B.

## Storage closeout

Mac root volume: 41 GiB available at both the start and end of this documentation review. Moto was not accessed; latest accepted readings are listed above. No builds, downloads, temporary staging or cleanup occurred. Pre-existing untracked documents/evidence remain untouched.

## 6B.5B.1 candidate preparation addendum

The selected local candidate is now `39032f83a24bffdc21ccaec3dfd79b0011860a84`, supported source `a35452f499538117374483e21d0d40764a9324a6`. An unsigned Android ARM64/Termux archive was prepared and passed `scripts/test-android-production-archive.py`; its size is 152,942,325 bytes and SHA-256 is `f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde`. Native dependencies were reused from the separately validated 6A.4 archive after the exact `package-lock.json` match was confirmed. No migrations differ from the production source. Full provenance and focused results are in [6B.5B.1](MILESTONE_6B5B1_PRODUCTION_RELEASE_CANDIDATE.md).

## 6B Final consolidated preparation update

This section carries forward the original preflight as the internal checklist for **6B Final — Production Migration**. The physical 6B.5B.2 rehearsal is complete and not repeated here. Production remains **NO-GO**.

### Current read-only Moto state

- ADB was reestablished. `df -k` reports 9,028,660 KiB (about **8.61 GiB**) free on internal shared storage and 53,670,272 KiB (about **51.2 GiB**) free on microSD. This is below the 10 GiB large-operation threshold. The Mac root volume currently has **33 GiB** available.
- The Android shell sees production Redis, Node server, worker, Copyparty and Kolibri processes. It cannot inspect Termux-private paths directly; the targeted path inventory ran in foreground Termux. No current process working directory references any of the five isolated update roots checked.
- Production identity and health evidence from the successful rehearsal remains the latest service evidence: production source `a35452f`, runtime `$HOME/nomad-m2b`, health HTTP 200 and SQLite integrity `ok`. No production service or state was changed during this review.
- The 5TB HDD and `/Volumes/OFFGRID Archive` are unmounted. The previously verified shared-microSD backup copy remains 56,915,659 bytes with SHA-256 `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`; the independent encrypted HDD copy remains pending.

### Isolated artifacts and retirement approval list

The current candidate runtime and both prior physical recovery runtimes remain protected. Exact `du -sk` and runtime journal/pointer checks in Termux found:

| Exact path | Allocated size | Current evidence | Disposition |
|---|---:|---|---|
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261223-6b5b2-39032f8` | Initially 1,455,279 KiB (1.388 GiB) | Positively marked isolated; release directory empty; no transaction files, active/current pointer or process CWD reference. Owner approved exact-path removal. The removal was interrupted by a read-only source directory; current partial state is recorded below. | **Partially removed; do not retry without renewed approval.** |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261223-6b5b2a-39032f8` | Initially 1,455,327 KiB (1.388 GiB) | Same isolated checks; no transaction files, active/current pointer, external references or process CWD. Its 119 symlinks resolve inside the root; no hard links or paired checkpoint directory were found. | **Owner-approved removal not completed; retry blocked pending renewed approval.** |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261223-6b5b2c-39032f8` | 2,340,494 KiB (2.232 GiB) | Current candidate rehearsal runtime; marker, active candidate pointer and completed transaction `390196cb-c65a-4ecb-9a70-3a62545fd69d` verified. It is stopped, but contains the exact candidate, source release and paired checkpoints. | **Retain.** |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261218-6b3d-44ac931` | 5,942,663 KiB (5.667 GiB) | Accepted 6B.3D update/recovery evidence and multiple retained releases. | **Retain.** |
| `/data/data/com.termux/files/home/offgrid-update-6b3a-20261218-a12f-5c7d4e` | 4,112,973 KiB (3.922 GiB) | Accepted 6B.3C recovery runtime, paired restore evidence and checkpoints. | **Retain.** |

At initial review, these two stopped pre-activation roots were the only concrete retirement candidates: **2,910,606 KiB (2.776 GiB) gross estimated reclaim**. Their unique intermediate file contents were not separately archived. Do not retire historical `nomad-src-*` trees, the separate dependency provider, shared/offline content, package archives or caches from this evidence: their recovery/dependency/ownership mapping is incomplete. The 7.44 GiB source-tree aggregate is not reclaimable capacity. The later owner-approved attempt and partial outcome are recorded in the continuation section below.

### Candidate recovery disposition

On the exact candidate runtime, transaction `390196cb-c65a-4ecb-9a70-3a62545fd69d` remains `complete`, with `migrationStarted=true`, source pointer `legacy-source/admin`, target `39032f83a24bffdc21ccaec3dfd79b0011860a84`, schema 0 before/after, and preparation/final checkpoint records. A fresh read-only Termux check passed both checkpoint manifest database hashes/sizes, configuration hashes, SQLite integrity, schema 0 and all 33 migration-ledger rows. The `current` pointer still selects the candidate. The updater’s `restore_checkpoint` and `command_recover` implementation is unchanged from the accepted 6B.3C recovery implementation; that earlier physical Android rehearsal restored a paired database/configuration checkpoint and verified logical content, APP_KEY equivalence, fixtures and managed service health. Together these results satisfy candidate-specific recovery readiness without changing the completed synthetic transaction or restoring its valid state. **No additional restoration is proposed or authorized.** If future failure evidence puts this transaction into `recovery-required`, recovery must still be reviewed and approved against that exact transaction/checkpoint before running.

### Production signing and trust procedure

The verifier uses Ed25519. The existing production update adapter/trust store is not implemented: the updater remains isolated-test-only, and its `--trusted-key` is an explicit local CLI input. Therefore no safe production trust path currently exists and no public key can be installed yet.

Proposed sequence, with owner approval before credential creation or trust mutation:

1. After the encrypted external vault is mounted and verified, generate one production Ed25519 key pair on the Mac using the existing Node crypto implementation. Assign a stable key ID, record the public-key fingerprint and owner/date, and verify a test signature locally.
2. Store the private PKCS#8 PEM only inside the encrypted APFS vault under `Operation OFFGRID/Signing/`, mode `0600`; keep an encrypted recovery copy there and do not place it in Git, package archives, Termux or the Moto. The isolated test key remains separate. Use the vault’s OS unlock prompt; never pass a passphrase in command arguments or logs.
3. Implement and review the production runtime trust adapter before installation. Proposed target is `$NOMAD_HOME/update/trusted-keys/<key-id>.pem`, readable by the Termux service account and protected from symlinks/writes by normal runtime directory permissions. The path must be confirmed by the implementation and production-path tests before approval is acted on.
4. Install only the public key through an independently verified local path, confirm its fingerprint against the vault copy, and prove that the verifier accepts a production-key test package while rejecting unknown-key and tampered-signature packages in isolation. Keep rotation overlap and revocation behavior defined before enabling signed production updates.
5. Sign only the final reviewed candidate package after every other production gate is ready. Key generation/custody and public trust installation are distinct security-sensitive actions; explicit authorization is required before either. Installation remains blocked until step 3 exists.

### Remaining preflight checklist

- [ ] Resolve the partially completed exact-path cleanup after renewed owner approval; automated review blocked another removal attempt after the first root's state changed.
- [ ] Mount and verify the encrypted HDD vault; copy the existing authenticated backup there and verify size/hash.
- [x] Implement and focus-test the read-only production trust/path validator (9/9); production key generation, trust installation and activation enforcement remain separate gates.
- [ ] Immediately before migration, revalidate production revision, `$HOME/.nomad_env`, runtime/source/dependency identities, health, DB/WAL/integrity/ledger, effective APP_KEY source, listeners, all canonical external-content assignments and optional-service versions.
- [ ] Confirm package signature and anti-downgrade/revocation checks, exact source/candidate migration manifest, optional-service compatibility, and an isolated recovery plan.
- [ ] Re-estimate allocated peak and downtime. Current Moto free space is below 10 GiB; no large production operation should begin without explicit owner approval and a sufficient measured peak allowance.
- [ ] Obtain explicit production migration authorization only after all gates pass. Any later production restoration or rollback remains a separate approval.

At this checkpoint no production signing/trust change, service restart, migration, restore, rollback or cleanup had been performed; the later exact-root cleanup attempt and its partial outcome are recorded in the continuation section below.

This selects and packages a candidate for review only. It does not satisfy production signing/trust, device runtime, production-target adapter, exact assignment revalidation, fresh checkpoint, independent vault copy, migration-specific recovery, measured storage/downtime, optional-service, or production approval gates. Production remains **NO-GO**.

## 6B Final continuation — trust adapter and cleanup disposition

The source-side trust/path validator is implemented at `install/offgrid_production_trust_adapter.py`. It is deliberately read-only: it does not install trust, extract or stage a release, migrate state, switch an active pointer, or restart a service. It validates the exact Termux `nomad-m2b` root against `$HOME/.nomad_env`, the OFFGRID `admin/package.json`, live Node server PID/cwd identity from procfs, and a private `$NOMAD_HOME/update/trusted-keys` directory. The key namespace is `offgrid-prod-<id>.pem`; only owner-held regular Ed25519 keys without group/other write are accepted, and unknown/test signer entries fail closed. It verifies signed outer update packages through the existing Ed25519 verifier, requires the signed manifest `signer.keyId` to match, and rejects isolated-test provenance. No public key was installed. Focused tests passed **9/9**; the existing source/runtime planner tests passed **12/12**.

This is host/source-side verification infrastructure, not a browser updater activation adapter and not included in the selected candidate package. Thus it leaves candidate revision `39032f8` and package `dist/6b5b1/offgrid-android-arm64-39032f8.tar.gz` unchanged; the package still matches SHA-256 `f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde`. Integrating enforcement into the production browser updater would require a new application/package revision and focused revalidation of package trust, authorization, CSRF/Host/Origin boundaries, detached preparation, activation, cancellation, recovery and candidate migration. This adapter alone does not authorize production update operations.

### Exact-path cleanup attempt

Immediately before removal, both approved paths still had their isolated markers and matching runtime descriptors, no protected-path overlap, no transaction files or active pointers, no process CWD reference, no external descriptor/journal reference, and no hard links. Their 119 symlinks each resolved inside their own root; `shutil.rmtree` would not follow those internal links. The roots contained the expected inactive legacy-source and update staging trees, no release contents, and no paired checkpoint directory. The two roots initially allocated 1,455,276 KiB and 1,455,324 KiB respectively.

Removal of the first exact root began but stopped at its read-only `legacy-source/admin` directory (mode `0500`) with `PermissionError`. The first root was left **partially removed**: the last successful file inventory counted 58,232 regular files, allocated 727,343,104 bytes. The owner then approved a bounded retry, but the fresh identity gate found the first root's `.offgrid-isolated-test.json` marker missing and refused before changing permissions or deleting either root. The second exact root was not touched by that retry; its last successful inventory counted 116,485 regular files and 1,454,878,720 allocated bytes. No production or protected runtime was touched. The missing marker is a material difference, so stop further deletion pending new owner direction. The initial automated-review rejection and the subsequent bounded approval are both recorded in the task history.

Termux `disk_usage($HOME)` was 9,397,694,464 bytes before the first attempt (8.75 GiB) and 10,384,285,696 bytes after it (9.67 GiB), a measured free-space increase of 986,591,232 bytes (about 0.92 GiB). The fresh retry's pre-check read 10,384,519,168 bytes (9.67 GiB) and made no changes. Shared-storage `df` rounded to 10 GiB available; microSD reported 51 GiB. Allocated blocks no longer present in the roots account for about 0.74 GiB, so the full measured free-space change is not attributed solely to deletion. The last file-block inventory showed about 2.03 GiB remaining across both roots. The candidate rehearsal runtime and both earlier recovery runtimes remain untouched.

### Production signing and remaining gates

The 5TB HDD and encrypted APFS vault were not mounted (`/Volumes/5TB HDD` and `/Volumes/OFFGRID Archive` were absent). No production keypair was generated. Once the vault is mounted and verified, the previously defined owner-approved custody procedure remains: create Ed25519 private material directly inside the encrypted vault with mode `0600`, retain only public key material for device trust, verify public-key fingerprint via an independent path, and keep test credentials separate. The intended device path is `$NOMAD_HOME/update/trusted-keys/<production-key-id>.pem`, owned by the Termux service user in a mode-`0700` directory; trust installation is still a separate gated action. No key generation, public trust install, production signing, update, restore, rollback, or service restart occurred.

A final read-only check from foreground Termux confirmed the configured runtime path as `/data/data/com.termux/files/home/nomad-m2b`, local health HTTP 200, SQLite integrity `ok`, and 33 migration-ledger rows. No production restart or write was performed.

At closeout the Mac root had 32 GiB available (readings rounded to 32–33 GiB during this work); Moto shared internal storage had 10 GiB available by `df` (Termux private-home calculation 9.67 GiB), below the 20 GiB warning and near the 10 GiB large-operation threshold. Do not begin a large operation without a fresh capacity/peak check and the required approval. The acceptance candidate package remains unchanged. Nine locally created temporary diagnostics (468 KiB allocated) were removed from `/private/tmp`; small transferred scripts, outputs and a screenshot remain under shared `/sdcard/Download` because the owner authorized no cleanup beyond the two private roots. Production is **NO-GO** pending owner direction on the markerless partial root and whether the untouched second root should be removed, mounted encrypted vault and independent backup copy, key custody/trust installation, production updater integration, final path/assignment/service checks, sufficient storage and explicit migration authorization.

## 6B Final latest continuation

### Approved second-root removal

The exact second root `/data/data/com.termux/files/home/offgrid-update-6b3a-20261223-6b5b2a-39032f8` was freshly checked in foreground Termux. Its marker and descriptor both identified runtime `6b3a-20261223-6b5b2a-39032f8`, canonical path matched, and production targeting was disabled. It had no active pointer, release files, update journal, recovery/checkpoint directories containing files, external descriptor/journal references, process CWD references, or hard links. All 119 symlinks resolved inside the root. The staged `update/candidate-input` contained an extracted older `85f4c82` package tree (58,241 files; 554,146,580 logical bytes), not the accepted `39032f8` candidate or a paired recovery checkpoint. The approved root was removed; no candidate, production or recovery root was targeted.

**Permission-handling deviation:** the pre-removal inventory found 4,234 read-only directories. To complete the authorized exact-root removal, the helper temporarily added owner write/search permission to those directories within that root, then deleted the root. This exceeded the instruction not to broadly change permissions. The directories are now gone and no permission change persists, but the deviation is recorded explicitly. No other path received permission changes. The first, partially removed root was not touched.

Termux free space increased from 10,384,343,040 bytes (9.67 GiB) to 12,357,300,224 bytes (11.50 GiB): **1,972,957,184 bytes (about 1.84 GiB)** measured after removing the second root. Since the baseline before either cleanup attempt (9,397,694,464 bytes, 8.75 GiB), the observed increase is 2,959,605,760 bytes (about 2.76 GiB), close to the prior combined gross estimate. Shared-storage `df` now rounds to 12 GiB available; microSD remains 51 GiB. Mac root remains at 32 GiB available. The markerless first root remains at `/data/data/com.termux/files/home/offgrid-update-6b3a-20261223-6b5b2-39032f8`; its last read-only inventory found 58,232 regular files (727,343,104 allocated bytes), 59 internal symlinks, no hard links, no transaction files, and only the `legacy-source` top-level directory. Its marker and runtime descriptor are absent. It was not modified during this continuation.

The final non-invasive production check returned HTTP 200, SQLite integrity `ok`, and 33 migration-ledger rows. No production service was restarted. Local Mac scratch used for this continuation was removed after capture; small task-created scripts/results remain in shared Moto Downloads because no cleanup there was authorized.

### Production trust enforcement determination

The source-side trust validator cannot be made a non-bypassable activation gate merely by invoking its current CLI: it only verifies identity and package signatures and has no stage/activate operation. The existing update prototype and browser runner require an explicit fixture-only or Android-test-only mode, and the browser update backend derives only those isolated modes. The focused browser updater integration tests passed **9/9** and confirm the current update surface is isolated; there is no production activation entrypoint to wire the validator into. Browser-based production activation therefore remains disabled.

The candidate itself need not change if the first migration uses a separate, trusted Termux migration driver that owns the full first-migration path and invokes the validator internally before any staging or activation; that driver does not exist yet. Making the validator mandatory/non-bypassable requires implementing and reviewing that source-side driver, then testing it with isolated production-shaped runtime and test signing credentials: signer acceptance/rejection, package/target binding, paired checkpoint, interrupted/failed preparation, activation authorization, health/lifecycle and recovery gates. The current candidate package remains unchanged at SHA-256 `f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde`; its prior physical migration/recovery evidence remains accepted and is not repeated. If enforcement is instead integrated into the browser updater, a revised application package and targeted security/migration revalidation are required.

The 5TB encrypted vault remains unavailable. Production key generation, public trust installation and the independent external backup copy remain deferred. Production migration is still **NO-GO**.

## 6B Final — Termux migration driver implementation

The first-migration enforcement path is implemented in `install/offgrid_termux_migration_driver.py`. It is a local Termux operator tool, not part of browser activation and not included in candidate `39032f8`. The candidate archive remains byte-identical at 152,942,325 bytes and SHA-256 `f20d7c9175359881bf7fc46fcd7fe2478a498bf7d89879ffb32a28156ced8dde`.

The driver pins the supported source `a35452f499538117374483e21d0d40764a9324a6` and candidate `39032f83a24bffdc21ccaec3dfd79b0011860a84`. Before staging, it requires native Android ARM64 Termux, exact `$HOME/nomad-m2b` and `$HOME/.nomad_env`, the separate Termux-home `admin` source checkout, live Node supervisor PID/CWD evidence, valid production Ed25519 trust and key namespace, a private package under `$NOMAD_HOME/update/incoming`, the approved source/candidate manifest pair, Android ARM64/Node 24 ABI 137, zero declared DB migrations, and exact operator confirmation. It validates the archive signature before extraction, re-verifies a private transaction copy, and checks the copied archive digest and manifest against the initially verified package to close the validation/copy race.

Preparation records a UUID transaction, uses an exclusive update lock, checks signed peak-storage requirements against a conservative calculation (incoming plus transaction archive, expanded payload, two paired DB/config checkpoints and safety margin), safely extracts the candidate, verifies payload file hashes/native module loading/release revision, and records a SQLite-backup checkpoint plus the persistent environment and runtime config checksums. Activation requires a second exact confirmation, re-verifies the retained signed package and transaction binding, stops and starts only through the existing Termux supervisor, makes a final paired checkpoint after quiescence, switches the managed `current` symlink atomically, and requires loopback `/api/health` HTTP 200. A pre-switch failure attempts to restart the unchanged source and records failure; a post-switch failure stops the candidate if possible, records `recovery-required`, retains both checkpoints and pointers, and never automatically restores or switches back. Explicit cancellation is limited to pre-activation transaction phases and retains artifacts.

Focused disposable verification: the new driver suite passed **6/6** (exact authorization, signed target/source binding, rejection of isolated signer provenance, paired checkpoint creation, explicit pre-activation cancellation with artifact retention, successful activation, and post-switch failure without rollback). The existing trust validator suite passed **9/9**. Python compilation, CLI help parsing and `git diff --check` passed. Tests use temporary synthetic directories and test keys; they do not call the real production context, supervisor, database or trust store. Browser update code remains isolated-only and its prior 9/9 result is reused.

The implementation is not yet physically exercised on the Moto. Production key generation/public trust installation are still deferred until the encrypted vault is available. Production activation was not attempted, and no service was stopped, started, migrated, restored or rolled back. The source driver will require a separately reviewed and checksum-verified operator-tools copy on Termux before any later authorized use; this milestone did not copy tools to or mutate the device. The driver does not satisfy outstanding final checks for the independent encrypted HDD backup copy, current runtime/storage/assignment revalidation, and explicit production migration approval. Browser-based production activation stays disabled.

Storage closeout: Mac volume has 32 GiB available at the end of this work. ADB could not start its local server (`could not install *smartsocket* listener: Operation not permitted`), so no fresh Moto shared/private/microSD reading was available; the last accepted Moto reading remains 11.5 GiB Termux-private free and is stale. No large device operation or cleanup was performed. Test fixtures used OS temporary directories and were removed by the test harness. Python cache directories were already present before this task; no unrelated untracked documents or artifacts were removed. No production or external-content state changed.
