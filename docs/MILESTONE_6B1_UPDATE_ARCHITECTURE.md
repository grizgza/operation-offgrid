# Milestone 6B.1 — Update Architecture and Existing Installation Compatibility

## Result

**Audit complete. Recommendation: CONDITIONAL GO for 6B.2 implementation in an isolated runtime; NO-GO for production update or source-to-prebuilt migration at this time.** No update engine was implemented, and production was not changed, restarted, migrated, or rolled back.

The Android prebuilt installer is a fresh-install installer, not an updater. It requires a new empty runtime directory, generates a new application key, initializes and seeds a new database, and creates its own data/config layout. Pointing it at the existing source-based production runtime is explicitly refused by its target-path checks and would be unsafe even if those checks were bypassed.

## Audited environments

| Environment | Confirmed architecture | Compatibility finding |
|---|---|---|
| Production | Termux ARM64, Node `v24.23.0`, ABI 137; source release `nomad-src-ai-a35452f`; root `$HOME/nomad-m2b`; persistent environment file `$HOME/.nomad_env`; database `$NOMAD_HOME/data/nomad.db`; Redis persisted under `$NOMAD_HOME/redis`. Active web and worker processes run from the source release's `admin` directory. | Production uses an external runtime root and a source checkout. The current Android supervisor selects the checkout's `admin` tree when no `$NOMAD_HOME/current` symlink exists. |
| Prebuilt prototype | Node 24/ABI 137 Android ARM64 package; intended root has `current -> releases/<revision>`, versioned immutable releases, and `config`, `data`, `logs`, `run`, `redis`, `shared`, and `supervisor` directories. | Installer accepts only a new empty root. It writes a new `config/runtime.env`, creates a random `APP_KEY`, creates a fresh DB, runs migrations and seeds, then starts an isolated supervisor. It does not import existing source configuration, DB, Redis, storage assignments or services. |
| Retained isolated verification runtime | Installed in its own dedicated Termux root, with separate app/Redis ports and data. Earlier physical verification exercised fresh install, managed start/restart/stop, database integrity, health, and offline startup. | Evidence proves the fresh-install path works in isolation; it does not prove compatibility with production data or a production upgrade. Retained isolated runtimes and archives are recovery/evidence and must remain untouched by a future updater. |

The current Mac browser renders the signed-in Command Center, and ADB sees the Moto's application listener on 8080 and the expected Kolibri gateway/backend listeners. The latest Mac `curl` could not connect, and Android's ADB shell lacks `curl`; therefore **a fresh HTTP health code was not verified in this audit**. A listener or rendered browser tab is not reported as a current `/api/health` response. No service control command was run.

## Production state that an update must preserve

Confirmed physical read-only inventory and prior accepted production reports establish:

- `$HOME/nomad-m2b` is the production runtime, not `$HOME/nomad`.
- `$HOME/.nomad_env` selects `NOMAD_HOME=/data/data/com.termux/files/home/nomad-m2b`, `NOMAD_STORAGE_PATH=$NOMAD_HOME/data`, `DB_FILENAME=$NOMAD_HOME/data/nomad.db`, `NOMAD_CONFIG_PATH=$NOMAD_HOME/config`, and a log path beneath production data. `NOMAD_SHARED_FILES_PATH` was unset in the shell after sourcing that environment file; effective saved assignments are in the application registry and must not be inferred from that unset variable.
- SQLite is 47,775,744 bytes; a read-only integrity check returned `ok`, 29 tables were present, and live WAL/SHM files existed at inspection time. The migration tracking table/version was not conclusively identified; inspect it with application-compatible tooling before any update.
- Production Redis is loopback-bound, responds to `PING`, and persists under `$NOMAD_HOME/redis`.
- The runtime contains `config`, `data`, `redis`, `run`, `backups` (53 entries), `bin`, `services`, `kolibri`, and content/service subdirectories. These are separate from the source release and must be treated as persistent until an explicit, validated data-migration plan says otherwise.
- Production includes the managed native inference engine, Kolibri runtime and data, ZIM, maps, models, EmulatorJS assets, CyberChef, Copyparty/service configuration, books/notes records, storage registry, custom service cards, and assigned internal/microSD roots. Preserve payloads in place; never copy all content as part of an application update.
- Prior accepted preflight found active source tree `nomad-src-ai-a35452f`, prior source trees `f5137e5` and `d29d3cb`, and 51 backup entries. Do not remove those paths based on this audit.

### Key and configuration compatibility blocker

The read-only shell inventory did not find `APP_KEY` in the sourced `$HOME/.nomad_env` or Termux shell environment. The running application may load a key from its source release's local admin environment/configuration or another persisted secret source. The exact key source, effective value fingerprint, and precedence were **not verified** in this pass. The prebuilt installer generates a new random `APP_KEY` in its own `config/runtime.env`. Reusing that behavior for production could invalidate sessions and affect session-derived data. Before designing an adapter, identify the effective production key source without displaying or logging the value, then preserve it byte-for-byte or use an explicitly tested key migration. Never replace it with a generated key silently.

## Replaceable versus persistent components

| Class | Examples | Update rule |
|---|---|---|
| Replaceable release payload | Compiled backend/frontend, migrations shipped with that revision, application code, production JS dependencies, release metadata and checksums | Extract to a new immutable versioned release; validate before selection. Never extract over the active directory. |
| Persistent application state | SQLite DB plus WAL/SHM, Redis AOF/state, environment/config/secrets, logs/run state, storage registry and permissions, service catalog/custom cards, user preferences | Keep outside versioned releases. Snapshot recovery-critical state before any migration. Do not regenerate keys or seed over existing data. |
| Optional service runtimes | Kolibri Python environments/database/config/content, llama.cpp binary/model files, Kiwix/runtime, Copyparty, translation engine/language packs, EmulatorJS, CyberChef and service metadata | Keep at current paths. Require explicit compatibility declarations and per-service acceptance before engine changes. Core app updates must not provision, upgrade or remove them. |
| User content | ZIM archives, PMTiles, ROMs/artwork, books/reading progress, Notes/attachments, translation packs, education content, AI GGUF files and authorized storage roots | Never include in core update archives, copy during updates, or garbage-collect automatically. Preserve assignments and external volume identities. |
| Recovery artifacts | Prior source releases, verified prebuilt archives/checksums, DB/config checkpoints, Kolibri snapshots and rollback notes | Protected by default until restore lineage and migration scope are reviewed and cleanup is separately approved. |

The prototype keeps `data` outside `releases`, but it currently owns those directories under its own fresh runtime root. Production uses an existing `NOMAD_HOME` root with source stored elsewhere. Migration must separate release selection from runtime path discovery without moving or re-rooting production state. The current supervisor resolves a `current` symlink when present and otherwise supports source checkout; it does not implement update transactions, DB checkpointing, migration recovery, or safe source-to-prebuilt adoption.

## Proposed staged release design

1. **Discover and lock:** Resolve the selected production environment file and runtime by absolute paths; verify current source release, DB, Redis and persistent roots. Acquire the supervisor operation lock. Fail closed if the selected root differs from the recorded production root or any path is ambiguous.
2. **Validate before staging:** Verify signed release metadata, SHA-256, Android ARM64/Node ABI, runtime versions, archive path/link safety, native module load, package file manifest, free space and supported-from revision/schema declarations. Never run package-provided scripts during extraction.
3. **Extract immutable release:** Stage on the same filesystem under a temporary directory, verify each file, then atomically rename into `releases/<revision>`. Keep all state outside that release. Do not choose new production paths in a routine update.
4. **Journal and checkpoint:** Persist a private, fsynced transaction record with transaction ID, old/new revision, package digest, paths, schema before/after, phase, checkpoint identity and timestamps. Before migration, quiesce writers and create a SQLite-consistent checkpoint plus exact configuration/key checkpoint. Verify integrity and available restore space.
5. **Quiesce and migrate:** Stop only managed OFFGRID web and worker via the existing supervisor; Redis and optional services remain running unless a documented dependency requires otherwise. Apply declared migrations once from staged release. Verify the migration ledger, SQLite integrity, tables and indexes. Never fresh-seed existing DB.
6. **Activate and check:** Atomically replace active release symlink using same-filesystem rename, start via existing supervisor and require health, DB checks and focused core acceptance. Mark complete only after durable record update.
7. **Failure recovery:** On interruption, inspect journal and active symlink; do not label incomplete release healthy. Keep both releases/checkpoints. Before any DB migration, restore old pointer/start old code. After schema/data mutation, never merely switch old code: restore paired pre-migration DB/config checkpoint and old pointer together. Production recovery remains separately authorized; no automatic rollback.

Archive validation/extraction occurs while prior app remains active. Interruption is limited to quiescing, checkpoint, migration, activation and health verification. Old and new application code must not write the same DB concurrently.

## Manifest, integrity and authenticity

The signed canonical manifest should include product/release version, full Git revision, build provenance, OS `android`, architecture `arm64`, Bionic/Termux expectations, exact Node range/module ABI, native module identities/hashes, minimum supervisor version, required Termux packages, archive and per-file SHA-256, schema from/to, migration identifiers, supported upgrade paths, persistent path contract, optional service compatibility, required temporary space, release notes, issue/expiry/revocation metadata and signer key ID.

SHA-256 detects accidental corruption only; a replaceable archive and checksum sidecar can both be forged. Use a detached Ed25519/minisign signature over canonical manifest bytes. Ship only the public verification key/key ID. Keep private signing keys offline, out of Git, packages, Termux and device config. Support key rotation and revocation. Verify offline; reject unknown signer, unsupported key, invalid signature or ambiguous manifest.

## Database migration and recovery

Before production update: identify migration ledger/version and test it with application-compatible tooling; quiesce DB writers; checkpoint via SQLite backup API or equivalent WAL-aware mechanism (not a blind main-file copy); snapshot config and effective key with restrictive permissions; verify checkpoint integrity; record schema before; run only declared migrations without seeding; verify migration IDs and DB integrity; activate; then validate health and schema-aware behavior.

If failure precedes schema/data change, selecting old code may be safe after explicit recovery. Once migration mutates persistent data, code-only rollback is forbidden; restore matching DB/config checkpoint and old code as one coordinated action. Keeping a migrated DB requires code compatible with its schema. Full backup/restore implementation and drills remain in 6C; a minimal verified checkpoint is nevertheless mandatory before any migration.

## Interruption behavior

Use a mode-600 atomic transaction record with `validated`, `extracting`, `staged`, `checkpointing`, `checkpoint-verified`, `quiescing`, `migrating`, `migrated`, `activating`, `starting`, `health-checking`, `complete`, and `recovery-required` phases. Write temp + fsync + atomic rename + parent fsync. Record no secrets. On boot, the supervisor must detect nonterminal transactions, validate pointer and DB pair, and refuse to report ready until resolved. Staging is never an active release. Failures preserve evidence and request explicit recovery; no auto-rollback or cleanup.

| Failure phase | Required behavior |
|---|---|
| Validation/extraction | Keep old release active; record invalid/incomplete stage; do not execute it. |
| Checkpoint | Do not quiesce until verified checkpoint exists. |
| Shutdown | Do not migrate while writers may remain; verify PIDs and lock. |
| Migration | Record migration progress; preserve checkpoint; require recovery if interrupted. |
| Activation/start/health | Preserve both releases and checkpoint; no automatic switchback; report recovery-required. |
| Journal write/power loss | Recover last durable phase and compare with real pointer/schema; fail closed on mismatch. |

## Storage planning

Measured Android 6A.4 package: archive **143.5 MiB**, logical payload **528.7 MiB**, allocated extraction **710.5 MiB**. Plan free space for local archive + one staged extracted release + measured consistent DB/config checkpoint + metadata/log overhead + at least 10% safety margin, while retaining active and previous releases. Measure actual allocated size on target filesystem. Use one staging tree and rename it; do not make a second extracted copy. Do not count or copy ZIM/maps/models/books/ROMs/Kolibri content. Fail before quiescing if exact checkpoint and safety margin do not fit. No cleanup was performed.

## Minimum update UI (deferred to 6B.4)

Settings should show current and candidate versions/revisions, signer and digest, compatibility reasons, release notes, DB migration impact, expected downtime, free/required/retained storage, explicit confirmation, transaction phase/progress, completion/history, active/previous release identity, checkpoint verification, and recovery availability. Support local archive import and offline verification. No automatic polling or background update. Distinguish validated, staged, maintenance, health-verified, recovery-required and complete.

## Source-to-prebuilt migration and roadmap

1. Secret-safe inventory of effective APP_KEY/config precedence, runtime paths, storage assignments, migration ledger, Node/ABI and active service dependencies.
2. Build authenticated ARM64 package; rehearse against a cloned DB/config in isolated runtime without production ports/services.
3. Implement explicit path adapter so the prebuilt release can use existing `$HOME/nomad-m2b`, `$HOME/.nomad_env`, DB, Redis and service paths unchanged; never seed a replacement database.
4. Test auth/session/CSRF, storage registry, every affected optional service and rollback using a paired app+DB+config clone. The known optional `@openzim/libzim` limitation requires a Kiwix compatibility gate.
5. Inject interruption at every journal phase, measure peak storage/downtime, and prove full restore.
6. Present exact revisions, artifact signature/hash, path map, migration and recovery plan for separate deployment approval.

**6B.2:** isolated transaction journal and staging prototype with failure-injection fixtures. **6B.3:** cloned source-to-prebuilt compatibility and migration/restore rehearsal. **6B.4:** Settings update UI. **6C:** complete backup/restore reliability. Production adoption requires all gates plus separate owner approval. Until then, preserve source installs as recovery and do not deploy an update engine.
