# OFFGRID Update and Migration Design

This design baseline builds on [Milestone 6B.1](MILESTONE_6B1_UPDATE_ARCHITECTURE.md). It is not a production update implementation. 6B.2 proved transaction behavior in disposable fixtures; 6B.3A exercised isolated Android Termux staging and compatibility; 6B.3B activated a signed build identity; 6B.3C exercised failure handling and paired recovery; and 6B.3D performed a genuine isolated Android application-code upgrade and managed restart. 6B.5A adds a standard-library, read-only production runtime compatibility planner and physical inventory. It does not enable production mutation. Production migration, security/optional-service compatibility, production signing trust and separate deployment approval remain outstanding.

## Invariants

1. Releases are immutable after validation and never extracted over running code.
2. Mutable state, credentials, optional services and user content are outside replaceable releases.
3. The updater resolves configured production paths; it never guesses a default or creates a replacement production database.
4. Package verification and extraction finish before managed service interruption.
5. A health failure does not silently roll back. It records `recovery-required` and waits for explicit authorization.
6. Application code and database schema remain a compatible pair. Code-only rollback is unsafe after a mutating migration.
7. Core app updates never copy, upgrade, or remove optional service runtimes or user libraries.
8. Local signed packages work without GitHub or internet access.

## Target release layout

Keep the established Termux user and stable supervisor. A future layout can add release selection under the existing runtime root:

```text
$NOMAD_HOME/
  current -> releases/<revision>
  releases/<revision>/       # immutable compiled app and runtime dependencies
  update/transaction.json    # private durable phase record
  backups/                   # protected recovery artifacts
  config/                    # persistent env/config/secrets
  data/                      # SQLite and application data
  redis/                     # Redis persistence
  services/                  # optional service metadata/config/runtime links
  run/ logs/
```

This is a target, not a directive to move data. Production currently has source releases outside `$NOMAD_HOME`, an external `$HOME/.nomad_env`, and persistent state inside `$NOMAD_HOME`. The fresh-install prototype's `config/runtime.env` must not be assumed to exist in production. The one-time adapter must preserve current paths and must not create another production root.

## Protected state

Keep the SQLite database and WAL/SHM sidecars; migration ledger; effective `APP_KEY`; environment and private configuration; session/auth and LAN settings; Redis persistence/queues; storage registry and authorization roots; service definitions and custom cards; supervisor/restart records; logs required for diagnostics; optional service runtimes (Kolibri, optimized llama.cpp/KleidiAI, Kiwix, Copyparty, CyberChef, EmulatorJS and translation); and all user content (models, ZIM, PMTiles, ROMs/artwork, books/progress, notes/attachments, language packs, education data and external storage). Preserve prior source releases, prebuilt archives, checksums, snapshots and rollback records until separately reviewed.

Only versioned application code, generated frontend/backend assets, declared migrations, production dependencies and release metadata are candidates for replacement. Identify mutable files presently inside release directories before treating them as removable.

## Signed package contract

A canonical manifest should carry product/release version, full source revision, build ID/provenance, Android ARM64/Bionic/Termux target, Node range and native module ABI, native module identities/hashes, minimum supervisor version, Termux prerequisites, archive and per-file hashes, schema from/to, migration identifiers, supported upgrade paths, persistent path contract, optional-service compatibility, required space, release notes, issue/expiry/revocation metadata and signer key ID.

SHA-256 protects against accidental corruption, not malicious replacement of both package and sidecar. Sign canonical manifest bytes with Ed25519 or minisign. Bundle only trusted public keys and key IDs with the verifier. Keep private signing keys offline and out of Git, packages, Termux and device configuration. Plan overlap for key rotation and offline revocation. Reject invalid signatures, unknown keys, unsupported schema paths, missing hashes, unsafe paths/links, incompatible ABI and ambiguous metadata.

## Transaction record and activation

Write a mode-600 transaction record with no secrets. Include format, random transaction ID, old/new revision, package digest, absolute runtime/DB paths, before/after schema markers, checkpoint ID, phase and timestamps. Write to a temporary file, fsync it, atomically rename it, then fsync the parent directory.

Phases: `validated → extracting → staged → checkpointing → checkpoint-verified → quiescing → migrating → migrated → activating → starting → health-checking → complete`. Any failure or interruption becomes `recovery-required`. Staging is never active. The current symlink must point only to a complete verified release. A successful transaction requires health, DB integrity, migration-ledger verification and focused acceptance before its final durable journal write.

On supervisor startup, inspect any nonterminal transaction, validate the active pointer and DB pairing, and refuse to report ready until reconciled. Recovery must not switch releases automatically. It presents old/new release, migration state, checkpoint and supported choices, then requires an explicit action.

## Migration and recovery protocol

1. Verify configured root, active revision, environment/config, key source, DB integrity/ledger, Redis, storage assignments, external roots, available space and recovery destination.
2. Validate and stage the signed package while current app is active.
3. Acquire the existing operation lock and stop only managed web/worker writers. Redis and unrelated services remain running unless evidence requires otherwise.
4. Make a consistent SQLite checkpoint using SQLite backup API or equivalent WAL-aware procedure, not a blind copy of the main DB. Snapshot the exact configuration and effective key with restrictive permissions. Verify integrity and available restore space.
5. Record schema before, apply only declared migrations from the staged release (never seed an existing DB), and verify migration IDs/schema and SQLite integrity.
6. Atomically select new code, start via the stable supervisor, and validate health and schema-aware core behavior.
7. Mark complete only after checks pass and record is durable; retain prior release/checkpoint.

Before a DB change, switching to old code can be safe only after explicit recovery. Once schema/data changes, restore the paired DB/config checkpoint and old code together. Never open a migrated DB with old code speculatively. If keeping the migrated DB, use code compatible with its schema. Full backup/restore tooling and drills belong to 6C, but verified checkpointing is mandatory before any migration.

## Interruption behavior

| Phase interrupted | Safe behavior |
|---|---|
| Validation/extraction | Leave old release active; record failure/incomplete stage; do not execute or automatically delete ambiguous files. |
| Checkpointing | Do not quiesce until checkpoint is verified. |
| Shutdown | Do not migrate while web/worker writers may remain; verify PIDs and lock. |
| Migration | Preserve checkpoint and record; require recovery if partially applied. |
| Activation/start/health | Preserve both releases and checkpoint; do not auto-switch back; mark recovery required. |
| Journal write/power loss | Reconcile last durable phase with actual symlink and schema; fail closed on mismatch. |

Archive validation/extraction occurs before interruption. Keep downtime to quiescing, checkpointing, migration, activation and health verification. Never permit old and new code to write the same DB concurrently.

## Storage planning

Measured 6A.4 Android artifact: **143.5 MiB compressed**, **528.7 MiB logical**, **710.5 MiB allocated after extraction**. Budget free space for the local archive (if retained), one staged extracted release, measured consistent DB/config checkpoint, temporary metadata/logs and at least a 10% safety margin. Keep active and previous release. Use one staging tree and rename it into place; do not create a second extracted copy. Measure actual allocated size and checkpoint on target filesystem. Do not copy content collections or automatically clear caches. Abort before service quiescence when exact space cannot be established.

## Settings update workspace and isolated backend (6B.4A–6B.4B)

6B.4A introduced the Application Updates page at `/settings/application-updates`. 6B.4B connects it to the existing staged updater with a narrow API for isolated-runtime status, one-use authorization, streamed local package import, signature and compatibility review, detached prepare/activate/cancel, durable reconnect, and read-only checkpoint inspection. It does not replace the existing system/content update page or add browser restore. Runtime/path eligibility, CSRF, Host/Origin and admin/session middleware remain server-side requirements; production/source installs remain unsupported and blocked. See [6B.4B](MILESTONE_6B4B_SECURE_UPDATE_BACKEND.md) and the [browser update architecture](OFFGRID_BROWSER_UPDATE_ARCHITECTURE.md).

Passwordless configurations require a locally issued Termux owner code and the submitting browser session. Authenticated configurations require a fresh administrator password. Grants are two-minute, one-use and scoped; only the grant ID and session fingerprint reach the transaction journal. LAN HTTP may be unencrypted, so this is not transport confidentiality; this remains a production gate. Automated validation does not execute uploaded package code. All test credentials, signing keys and runtime markers are isolated fixture-only. The API and detached/local helpers verify each existing private storage path component and reject symlinked ancestors.

At the 6B.4B checkpoint, validation passed 8 focused Node tests, the reused 24-case updater suite, three signed-package safety checks, TypeScript typecheck and production build. Local Chrome inspection covered both themes and mobile/tablet/desktop breakpoints without horizontal overflow. At that checkpoint the live preview was an unmarked source runtime, so actual browser upload and validation were not exercised. The subsequent physical isolated flow is recorded below. The 6B.4A cache-only classification and prebuilt-helper packaging requirements remain as described below.

6B.4A also corrected the optional transaction field handling, made the prebuilt safety library a packaging/validation requirement, and changed the isolated state verifier to permit only the known derived `collection_manifests` cache delta while retaining exact comparisons for every user table and the migration ledger. Those changes were included in the 6B.4C isolated package and the physical state comparison permitted only that cache table to vary.

## 6B.4C physical browser rehearsal

The authorized Moto rehearsal is documented in [6B.4C](MILESTONE_6B4C_PHYSICAL_BROWSER_UPDATE.md). In isolated Termux runtime `6b3a-20261218-6b3d-44ac931`, Android Chrome imported and validated the signed test package, prepared it with local authorization, activated `e380522` from `d9f7052`, reconnected to the durable transaction, and reported completion. The updater runtime-home correction was required because the web child inherited its private `HOME`, which failed the Android updater's Termux-home containment rule. The correction is Android-test-only and has a focused regression test. The prepared checkpoint digest, SQLite integrity, 33-row migration ledger, logical user-table state, APP_KEY fingerprint, configuration, synthetic data and fixtures passed. A managed restart and stop passed. Physical CSRF, Host/Origin, missing/malformed grant, production-runtime mismatch, private-route and LAN-isolation probes were rejected as expected.

This is a conditional isolated acceptance only. It used a test-only signer and did not migrate schema. Production remains **NO-GO** pending a production path adapter, production signing trust, confidential remote owner authorization, optional-service compatibility, and production-shaped migration/checkpoint/recovery validation. Exact timing sub-phases were not instrumented. The isolated runtime, previous release, checkpoint, packages and artifacts remain retained. No production update or rollback occurred.

## Production enablement gates after 6B.4B

The Settings update page and isolated backend now exist, but production remains blocked. Complete the production path and signing-trust adapters, choose safe transport for remote owner authorization, run live CSRF/Host/Origin and unauthorized-request verification, confirm optional-service compatibility, and rehearse source-to-prebuilt migration with paired recovery before proposing deployment. Keep production action controls disabled until these gates pass and approval is obtained.

## Source-to-prebuilt migration gates

1. Secret-safe identification of effective key/config precedence, runtime paths, DB migration ledger, storage assignments, Node/ABI and service dependencies.
2. Build an authenticated Android package; rehearse using cloned DB/config in isolated Termux without production ports or services.
3. Implement explicit path adapter preserving `$HOME/nomad-m2b`, `$HOME/.nomad_env`, DB, Redis and service paths; never seed a replacement DB.
4. Validate authentication/session, CSRF, storage registry and optional services affected by packaging. The known optional `@openzim/libzim` binding limitation needs a Kiwix gate.
5. Inject interruption at every journal phase and prove paired app/DB/config restore; measure peak storage and downtime.
6. Submit exact revisions, artifact signature/hash, path map, migration/recovery plan and stop conditions for separate deployment approval.

**6B.2:** isolated staging/journal prototype and fixture failure tests. **6B.3A:** actual isolated Android Termux compatibility, managed supervisor, signed staging and checkpoint verification. **6B.3B:** signed test-build activation, paired checkpoint creation, persistent-state comparison, Android browser checks, one managed restart and stop in the isolated runtime. It used the existing application source payload with a distinct signed test build identity; it did not test a source-code transition, real migration or restore. **6B.3C:** deterministic staging, migration and activation failure injection in disposable fixtures; Android restore remains approval-gated and is not implied by permission to inject failures. **6B.4:** Settings interface. **6C:** complete backup/restore drill. Production adoption requires all gates and separate owner approval. No automatic rollback or cleanup.

## 6B.2 prototype result

The fixture-only implementation and 18 focused checks are documented in [Milestone 6B.2](MILESTONE_6B2_STAGED_UPDATE_ENGINE.md). It verifies signed local package validation, separate source-shaped/prebuilt-shaped fixture activation, SQLite WAL-aware paired checkpointing, explicit activation, health checking, transaction persistence, and explicit recovery. It refuses all non-temporary runtime roots and requires a fixture descriptor, so this result is not production updater readiness.

At the 6B.2 checkpoint, production key/config precedence, the Adonis migration ledger, and the production Termux supervisor/native module path were unverified. The 6B.3A report now records those facts from read-only inspection and the isolated Android rehearsal. A source-to-prebuilt adapter for the real production paths, optional-service compatibility, and activation plus paired restore rehearsal remain open. Keep production update NO-GO until those gates pass and deployment is separately authorized.

## 6B.3A isolated Android compatibility result

The physical Moto rehearsal is documented in [Milestone 6B.3A](MILESTONE_6B3A_ANDROID_UPDATE_COMPATIBILITY.md). The actual Android ARM64 package installed in a separate marked Termux runtime, used Node 24.23.0 / ABI 137, loaded `better-sqlite3`, and passed managed start/restart/stop and loopback health checks. Production configuration was inspected without revealing values: `.nomad_env` selects `$HOME/nomad-m2b`; the effective key is `$NOMAD_HOME/config/app-key` (mode `0600`); the application migration ledger is `adonis_schema` with 33 entries; production SQLite integrity and HTTP health passed.

The updater now has an explicit Android-test-only target guarded by runtime identity, canonical path, marker, and protected-path checks; production targeting remains disabled. Its signed package verifier safely handles the actual package’s internal symlinks and uses Node built-in Ed25519 verification. A signed package was prepared and checkpointed in isolation, then cancelled before activation as required. The current pointer did not change. Focused updater tests passed 20/20; the isolated runtime and checkpoint are retained for 6B.3B. No production service or state was changed.

6B.3A did not prove activation or restore. Its follow-up, [6B.3B](MILESTONE_6B3B_PHYSICAL_STAGED_UPGRADE.md), activated test build identity `6b3b-test-a9c10d2` from source payload `85f4c82d27f029b8990f8556a549f9def9fd72f2` in the marked isolated runtime. Health, the transaction, a paired checkpoint and logical persistent-state comparisons passed; the prior release remained available. A single managed restart passed and the test services were stopped by the supervisor afterward. The 20-test focused updater suite passed. Production health and SQLite integrity passed read-only checks.

This is not proof of an application-code upgrade: the signed package added `offgrid-build.json` but reused the same app payload. No schema migrations were declared or executed. The checkpoint has not been restored. Android Chrome rendered the Command Center, storage/settings routes and the Easy Setup AI Models step with its `IconCpu`; Notes storage and the File Manager's configured Books location were unavailable in this disposable runtime, so those content flows were not verified. Optional-service fixture metadata survived, but service engines were not tested. The production source-to-prebuilt adapter, authentication/CSRF and service-compatibility gates remain open. Production update and migration remain NO-GO.

## 6B.3D genuine application-code upgrade result

The isolated physical upgrade is documented in [Milestone 6B.3D](MILESTONE_6B3D_GENUINE_VERSION_UPGRADE.md). Baseline app source `a35452f499538117374483e21d0d40764a9324a6` was replaced through the signed updater with `85f4c82d27f029b8990f8556a549f9def9fd72f2`. The actual code difference is the missing `IconCpu` import correction in Easy Setup. Android Chrome showed the baseline blank Content step when AI was selected and showed the repaired Choose Content / AI Models step after upgrade. Transaction `ea362879-d5c6-4ed5-a212-cad6bdc7c935` completed with no declared migrations; schema 0 and the 33-entry ledger stayed unchanged. Health, SQLite integrity, key/config fingerprints, synthetic note/card/storage/file fixtures, update lock release, one managed restart and managed stop passed. Opening the Maps step populated three `collection_manifests` cache rows, the sole table-level delta after browser verification; the verifier reports this explicitly. Production remained `a35452f` and passed read-only health/integrity checks. Production update remains NO-GO: the rehearsal does not validate the production path adapter, production signer, auth/CSRF or optional-service compatibility. The original 6A baseline archive was also found to omit its installer support helper; a repaired copy was used only for isolated bootstrap and the original was retained.

## 6B.5B.2 source-to-managed physical rehearsal

Milestone 6B.5B.2 performed a genuine Android Termux migration from the production-shaped source revision `a35452f499538117374483e21d0d40764a9324a6` to candidate `39032f83a24bffdc21ccaec3dfd79b0011860a84` in a new positively marked synthetic runtime. The runtime used distinct loopback web/Redis ports and a test-only signer. The completed transaction retained its paired preparation checkpoint and the source release; the update pointer and managed `current` pointer resolved to the candidate. No migrations were declared. All logical DB table contents, schema 0, the 33-row ledger, effective key fingerprint, config, synthetic storage assignment and content fixture checksum matched. Managed candidate start, health, one restart, `/settings/application-updates` route/Android Chrome rendering and managed stop passed. Full measurements and evidence are in [6B.5B.2](MILESTONE_6B5B2_PHYSICAL_MIGRATION_REHEARSAL.md), [the sanitized Termux trace](evidence/6b5b2-physical-rehearsal.txt), [closeout inventory](evidence/6b5b2-physical-closeout.txt) and [Android Chrome screenshot](evidence/6b5b2-android-application-updates.png).

The test package builder now declares the exact source/prebuilt install type from the isolated runtime descriptor; it no longer labels every source rehearsal as prebuilt. A focused regression verifies both package types. The harness uses lifecycle hooks that explicitly load the isolated runtime environment. Two pre-activation staging attempts and their synthetic roots remain retained; a harness invocation briefly called the production supervisor's `start` action through ambient configuration, but production PIDs were unchanged, no restart/stop or data/config change occurred, and subsequent production health/integrity passed. The corrected passing run used only scoped hooks. Moto storage is now about 8.58 GiB free (below 10 GiB) with no cleanup; do not begin another large device operation without explicit approval. This rehearsal does not satisfy production signing, independent backup, production path/security, canonical storage or optional-service gates. Production remains NO-GO.

## 6B.3C failure-injection result

The 24-check disposable updater suite verifies deterministic failures during extraction/checkpoint preparation, synthetic SQL migration, and activation after managed stop, pointer switch, and first startup. Failed preparation leaves the old pointer/database/configuration unchanged; an incomplete stage is never active. Migration failure leaves a recovery-required journal and a verified paired checkpoint, with the incomplete SQLite transaction rolled back and no automatic restore. Activation failures preserve both releases and the checkpoint. A switched release is stopped if startup or health verification is interrupted; no pointer or data rollback occurs. Test injection is accepted only for explicitly marked fixture or Android-test targets. The tests passed on the Mac; this does not claim physical Android failure injection.

The prior Android checkpoint and completed 6B.3B transaction remain unmodified. A current Termux-private baseline capture and Android failure tests remain pending foreground Termux access. Paired restoration of the Android runtime requires separate explicit approval naming the target and checkpoint; it has not been run. See [Milestone 6B.3C](MILESTONE_6B3C_UPDATE_FAILURE_AND_RECOVERY.md).

## 6B.5A production compatibility adapter

The production inventory confirms a legacy source-based install rooted at `$HOME/nomad-m2b`, selected by `$HOME/.nomad_env`, with the application source and shared dependency tree outside that root. `admin/resources/update/production_runtime_adapter.py` is a standard-library, read-only planner. It takes canonical runtime/source/environment/home/revision/supervisor inputs explicitly, reads SQLite in read-only mode, checks the Adonis ledger and APP_KEY file permissions without returning key material, and classifies source, managed, ambiguous, unsupported and recovery-required states. It does not infer a runtime from HOME, source shell configuration, migrate, activate or restore. The browser updater remains test-runtime-only.

Physical findings, 12 disposable Python fixtures, focused Node tests, Node 24 typecheck/build, optional-service disposition and production blockers are recorded in [6B.5A](MILESTONE_6B5A_PRODUCTION_COMPATIBILITY.md). A detailed one-time migration proposal is in [OFFGRID_PRODUCTION_MIGRATION_PLAN.md]. Retention and storage thresholds are in [6B.5A storage review](6B5A_STORAGE_RETENTION_REVIEW.md). Production remains NO-GO; any deployment and any restoration each require separate explicit approval.
