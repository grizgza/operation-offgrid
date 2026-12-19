# Milestone 6B.5A — Production Compatibility and Migration Adapter

**Result: CONDITIONAL PASS for read-only inventory and disposable compatibility planning. Production update/migration remains NO-GO.** No production application, database, configuration, optional service, content, or recovery artifact was changed. No services were restarted and no cleanup was performed.

Baseline: repository checkpoint `02b53c4` on `modernize-termux`; production revision recorded by the accepted 5J.4B deployment is `a35452f499538117374483e21d0d40764a9324a6`. The physical deployed tree has no readable Git metadata, so this full revision is taken from the deployment record. The production process CWD and stable source alias resolve to the `nomad-src-ai-a35452f` directory, consistent with that record. The root-level alias `nomad-src-5h4c-a92ceb4` resolves to the same source tree.

## Read-only Moto production inventory

Captured in foreground Termux on 2026-12-19 with a sanitized read-only helper. The helper prints no environment values other than allowlisted non-secret paths, no process arguments, no application rows, and no key or cookie values. It did not source `.nomad_env` or copy the database off-device.

| Item | Physical finding |
|---|---|
| Effective runtime root | `/data/data/com.termux/files/home/nomad-m2b`, selected by `$HOME/.nomad_env` (`NOMAD_HOME` is its only assignment). The default `~/nomad` is not the production root. |
| Active application | Two Node processes had CWD `/data/data/com.termux/files/home/nomad-src-ai-a35452f/admin`; the accepted deployment record identifies revision `a35452f`. The source release is not under the runtime root. |
| Managed-release markers | No `current`, `active`, or `update` path exists under `nomad-m2b`. Production is a legacy source-based layout, not a managed release. |
| Node/runtime | Termux Node `v24.23.0`, `/data/data/com.termux/files/usr/bin/node`; npm reported `12.2.3`. Active `admin/node_modules` resolves through the shared dependency source `/data/data/com.termux/files/home/nomad-src-rb6-9fdab0d/admin/node_modules` (873,469 KiB allocated). Preserve this dependency provider. |
| Supervisor/runtime data | Persistent paths are under `nomad-m2b`: `config`, `data`, `redis`, `run`, `logs`, `services`, `kolibri`, `backups`, `tmp` and `bin`. Redis CWD is `nomad-m2b/redis`; its RDB was 133,047 bytes. Copyparty was running from `nomad-m2b/run/copyparty`. The two core Node processes were in the active source. |
| Database | `nomad-m2b/data/nomad.db`, 47,775,744 bytes; `-wal` 20,632 bytes and `-shm` 32,768 bytes at capture. Read-only SQLite `integrity_check` returned `ok`; `adonis_schema` has 33 rows. `PRAGMA user_version=0` is not the Adonis migration ledger. |
| Effective application key | Existing source is `nomad-m2b/config/app-key`, mode `0600`, 65 bytes. The value and fingerprint are withheld. Existing application behavior loads this persisted key and rejects a conflicting configured key. Never generate a new key during migration. |
| Health | Loopback `/api/health` returned HTTP 200. This is a point-in-time read-only check, not a post-migration result. |
| Backups | `nomad-m2b/backups` contains 53 directories, including 6H/5J-era snapshots and older release snapshots. Prior measured allocated size is about 4.0 GiB. All remain protected; contents, pairings and restore viability have not been reclassified here. |
| Production services/data | `nomad-m2b/services/copyparty/copyparty-sfx.py` exists (1,208,903 bytes); three Kolibri virtual-environment directories and Kolibri data/log/config exist under `nomad-m2b/kolibri`. `bin/llama-server` exists (13,209,720 bytes) with build metadata. The current runtime process scan also saw an isolated 6A.2 `kiwix-serve` process, which is not evidence that production Kiwix was running. |
| Storage assignment | The production storage registry file exists at `nomad-m2b/config/storage-locations.json`. Earlier accepted inventory reports ten production category assignments. This helper did not print assigned user paths; they must be re-read and canonicalized in 6B.5B before any path move or release switch. |

The output records a separate, currently running 5J.4A isolated runtime at `~/offgrid-5j4a-isolated-f41bb00` (about 712 MiB) with two Node processes and its own Redis. It was not altered. A `kiwix-serve` process was rooted in `~/offgrid-6a2-acceptance`; that acceptance runtime was not altered. These are not production processes.

### Installed service compatibility (read-only disposition)

These findings combine the physical inventory with previously accepted service footprints and verification. They do **not** assert post-migration compatibility.

| Service | Observed runtime/data location and evidence | Migration dependency / gate |
|---|---|---|
| Kiwix / Information Library | Shared Termux `kiwix-tools`; production ZIM data previously measured under `nomad-m2b/data/zim` (316.4 MiB). Current `kiwix-serve` PID was rooted in an isolated 6A.2 runtime. | Preserve ZIM paths, shared Termux executable/libraries, service settings and gateway configuration. Verify catalog/article after migration; production process state was not established in this capture. |
| Offline Maps | PMTiles under the existing authorized storage assignment; prior audit measured `nomad-m2b/data/maps` at 2.496 GiB. MapLibre is bundled with the application. | Preserve assignment and external roots; verify both schemas, range access and active-map selection. |
| CyberChef / Data Tools | Prior physical provisioning verified CyberChef 11.7.0. Its installation data is under `nomad-m2b/data/cyberchef`; assets also accompany the application. | Preserve local engine/assets and CSP; verify local initialization after the release switch. |
| AI Assistant | `nomad-m2b/bin/llama-server` and build-info; deployed engine is llama.cpp 1.2.0 with KleidiAI. GGUF files live under `nomad-m2b/data/models` (prior total 2.152 GiB). | Preserve engine, native libraries, models, conversations, embeddings and runtime preferences. AI process was not observed; no AI test was run. |
| EmulatorJS / Retro Gaming | App assets plus `nomad-m2b/data/emulatorjs` (prior 296.4 MiB); ROMs are on the authorized SD root (prior 0.813 GiB). Earlier installed EmulatorJS version is 4.2.3. | Preserve ROM/artwork roots and metadata; verify one launch without rescanning or changing library records. |
| Translation | OFFGRID worker/assets; six language-direction packs were previously verified on removable storage. | Preserve pack paths/assignments; verify engine selection and one offline translation. |
| Books / PDF.js / Foliate / Notes | Application readers; Notes and reading state are in the existing SQLite DB; Books and attachments use authorized user storage. | Preserve DB/WAL, file roots, indexes and reading progress; verify one note and one document without reseeding. |
| Native File Manager | Application interface and existing storage authorization registry; no separate engine. | Preserve grants and approved roots; verify authorization is unchanged. |
| Copyparty | Production SFX is at `nomad-m2b/services/copyparty/copyparty-sfx.py`; Python 3.14 Termux runtime; a production Copyparty process was observed. | Keep SFX/config/data and its managed launcher outside release replacement. Verify loopback process and an authorized LAN path after migration. |
| Plex | OFFGRID shortcut/configuration only; Plex media is not hosted by OFFGRID. | Preserve card/configuration and its destination; no Plex server migration is proposed. |
| Kolibri | Existing beta1 runtime under `nomad-m2b/kolibri`, three retained venvs, data and service logs/config. Production version is recorded as 0.20.0-beta1 in 5H.5C. No Kolibri process was identified by this inventory scan. | Treat every venv, the patched runtime, database, content and gateway settings as protected. No restart, upgrade, or runtime compatibility claim is made. Validate the exact selected interpreter/patch and all three origins in 6B.5B without changing them. |

No service was stopped or restarted. Several binary versions and service-specific effective storage paths were not emitted by the safe inventory, so they remain items for the separately approved 6B.5B read-only preflight rather than inferred compatibility claims.

## Compatibility adapter

Added `admin/resources/update/production_runtime_adapter.py`, a standard-library-only, read-only planner, and included it in the existing update-helper resource-copy list. It is not a second update engine and does not enable the browser update API for production.

The caller must explicitly provide the runtime root, source root, environment file, Termux home (when expanding `$HOME`), source/target revisions and observed supervisor CWDs. The adapter never chooses a runtime from `HOME`, never sources shell code, never writes files, and never exposes the environment or APP_KEY value. It canonicalizes paths, rejects symlinked runtime/config roots and source/runtime overlap, requires a literal `NOMAD_HOME` assignment matching the exact runtime, verifies the app identity/build/dependencies, checks that shared dependency symlinks stay inside the explicitly supplied Termux home, verifies the DB remains inside the runtime, reads SQLite in read-only mode, summarizes only integrity and the migration-ledger row count/digest, and checks the existing private key file without returning its bytes.

Classifications are `source-based`, `managed-release`, `unsupported`, `ambiguous`, `incomplete-migration`, and `recovery-required`. A managed `current` link must resolve inside `releases`; malformed/nonterminal journals fail closed. A recognized source layout produces explicit persistent/current/proposed paths and protected state, but `migrationReady` is always false pending package manifest, ledger mapping, signature/trust, optional-service and recovery gates. Migration declarations are validated as a contiguous forward-only path; they do not execute. The production updater remains isolated-test-only.

The containment model is explicit and consistent with the `e380522` correction: Android test updater calls may derive HOME only from the already validated isolated runtime parent; this production planning adapter receives the Termux home as an explicit input. Neither change disables global path protections or permits an arbitrary HOME child.

### Fixture verification

- 12 Python fixture tests pass: supported source layout; HOME-only ambiguity; configured-root mismatch; supervisor identity mismatch; unsupported source shape; dependency symlink escape; managed release; active-pointer escape; incomplete/recovery journals; failed database integrity; forward-only migration ordering and a synthetic SQLite schema change with an unchanged paired checkpoint.
- 14 focused Node update/backend tests pass, including confirmation the planner is shipped in build resources.
- Node 24.24.0 typecheck and production build pass. The build output contains `build/resources/update/production_runtime_adapter.py`.
- The synthetic schema-changing test is local fixture evidence only. It is not physical Android migration evidence and does not exercise production migration or restoration.
- No production updater mode, authorization endpoint, signer, signing key or mutation route was added.

## Signing, authorization and 6B.5B transaction design

The production workflow remains proposal-only. Sign a canonical manifest with Ed25519; bind product, source/target revision, Android ARM64/Termux/Node ABI, native-module hashes, schema/ledger path, minimum supervisor, migration IDs, persistent paths, optional-service compatibility, package/per-file hashes, storage budget, issue/expiry/revocation state and signer key ID. Trust public keys must be delivered through a separately verified OFFGRID release or offline owner action. Keep production private keys offline (prefer a hardware-backed signing workstation); never store them on the Moto, in Git, in the package, or expose them to browser code. Use overlapping key IDs for planned rotation; revocation must be represented in signed offline trust metadata and unknown/revoked/expired keys fail closed. Prevent downgrade with a monotonic release sequence anchored outside replaceable releases and paired recovery, plus a separately authorized recovery policy; a valid old signature alone is not downgrade authorization. No production trust material was created.

For first production adoption, privileged update requests must be loopback-only and owner-initiated on the device. Loopback is not proof of ownership: keep a fresh local owner authorization, exact transaction/revision confirmation, session binding, CSRF, Host and Origin validation, rate limits and detached allowlisting. Normal passwordless LAN sessions never authorize mutation. Do not send a grant over plain LAN HTTP; remote updates remain unavailable until a confidential transport is approved. Global auth/session settings remain unchanged.

The proposed 6B.5B operation is a one-time, paired, journaled transition under the existing `$HOME/nomad-m2b` root. It stages and verifies the candidate while the current source remains serving; maps its immutable release under `nomad-m2b/releases/<revision>`; records the exact existing `.nomad_env` and effective APP_KEY source; creates and verifies a WAL-aware SQLite database checkpoint paired with mode-0600 config/key and supervisor/path metadata; stops only the managed core writers; applies only manifest-declared, ledger-verified migrations (never seed); switches the stable selector/launcher atomically; and checks health, SQLite integrity, ledger, auth, storage assignments and affected services before recording completion. Redis, Kolibri and optional services are not updated by the core package. Keep the existing source, previous known-good source, checkpoint and journal. Any interruption is `recovery-required`; no automatic rollback. A code switch or paired restore requires a separate explicit approval identifying the precise transaction and checkpoint.

## 6B.5B production preflight gates

Before requesting migration approval, 6B.5B must re-read actual service/launcher paths, all effective environment overrides, DB path/ledger and WAL state, APP_KEY source, storage assignments, process identities and listener bindings; validate release and paired-checkpoint capacity against the measured Moto space; verify all previous-release and recovery artifacts; prepare the signed Android package off-device; rehearse its schema-changing migration/paired recovery in an isolated Android fixture; prove each optional service's preserved paths and compatibility (especially the patched Kolibri three-origin setup); and establish production key distribution/revocation and loopback owner authorization. Current records do not close those gates.

| Plan item | Current disposition |
|---|---|
| Production target | `$HOME/nomad-m2b`, currently source-driven by `/home/nomad-src-ai-a35452f/admin`; recorded active revision `a35452f`. |
| Proposed target | A future 6B.5B approved Android ARM64 package/revision; not selected or signed in 6B.5A. |
| Package | No new Android package built. Use the verified Android production packaging flow only after selecting the target and manifest. |
| Downtime | Not measured. Plan for one short managed-core interruption covering writer quiescence, checkpoint finalization, declared migrations, selector/launcher change and health verification. Set an upper bound during 6B.5B dry-run; abort if it cannot be met. |
| Peak storage | Not safely estimable from archive size alone. Must include existing active source/runtime, new extracted release, verified DB/config checkpoint, any temporary archive and safety reserve; measure exact allocated bytes before stopping services. |
| Approval gates | Separate explicit approval for production migration, and another exact-target approval before any recovery/restore. Current milestone grants neither. |
| Failure handling | Preserve both code paths, checkpoint and journal; mark recovery required; stop any partial new writer; no automatic code switch, DB restore, deletion, or Kolibri action. |

## Storage closeout

| Medium | Before | After | Task footprint / disposition |
|---|---:|---:|---|
| Mac volume | 14.84 GiB free before work (rounded, captured at start). | Final `df -Pk`: 14,577,708 KiB available (~13.90 GiB). | Existing `admin/node_modules` was reused. `admin/build` went from 32,016 KiB to 35,592 KiB (+3,576 KiB). No npm install/cache changes. |
| Moto internal/shared | 14,149,644 KiB (about 13.49 GiB) at inventory start. | 14,149,620 KiB (about 13.49 GiB) at inventory end. | 24 KiB lower by `df` sampling; the helper and captured output are about 103 KiB logical in Downloads. Concurrent app/isolated processes mean the small net delta cannot be attributed precisely. **Warning: below 20 GiB; above 10 GiB.** |
| Moto microSD `FF72-BBDE` | 53,783,680 KiB (about 51.26 GiB). | 53,783,680 KiB (about 51.26 GiB). | No SD changes. |

No deletions, moves, service interruptions or cleanup occurred. `admin/build` is retained as the reusable build location; the sanitized Moto inventory is preserved in [milestone evidence](evidence/6b5a-production-inventory-sanitized.txt). The original device output remains in Termux Downloads and includes a sensitive APP_KEY fingerprint line; that line is redacted from the repository copy. Mac and Moto storage remain constrained. See [6B.5A storage review](6B5A_STORAGE_RETENTION_REVIEW.md) and the [6B.4C artifact record](MILESTONE_6B4C_PHYSICAL_BROWSER_UPDATE.md).

## Final status

The adapter fixtures and production build are successful, and production layout/health/database facts are read-only confirmed. Optional-service effective versions and complete storage-root target paths remain partly unresolved. Thus 6B.5A is **CONDITIONAL PASS for the implemented planner and bounded inventory; production update remains NO-GO**. No production deployment, signing, service restart, content modification, migration, rollback, or cleanup is authorized or implied.
