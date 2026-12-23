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

This selects and packages a candidate for review only. It does not satisfy production signing/trust, device runtime, production-target adapter, exact assignment revalidation, fresh checkpoint, independent vault copy, migration-specific recovery, measured storage/downtime, optional-service, or production approval gates. Production remains **NO-GO**.
