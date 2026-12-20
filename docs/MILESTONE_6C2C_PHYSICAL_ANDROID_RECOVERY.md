# Milestone 6C.2C — Physical Android Backup and Isolated Recovery Drill

**Result: PARTIAL — Android preflight established health and capacity, but the isolated source/destination identities and private runtime state could not be verified from ADB. No backup or restoration drill was attempted.**

**Starting revision:** `d279b94` (6C.2B)
**Production changes:** none
**Storage snapshot:** 2026-12-20 UTC

## Preflight evidence

| Check | Result |
|---|---|
| ADB | Moto G Power (2026), serial `ZL832886XW`, attached over USB. |
| Production health | `/api/health` returned HTTP 200 through a temporary host-side ADB forward to device loopback, both at initial preflight and closeout. The task-created port 18080 forward was removed after each probe. `/health` is not the application health path and returned the app's 404 page. |
| Production identity | Project records identify the production source/runtime as `a35452f499538117374483e21d0d40764a9324a6`, rooted at `$HOME/nomad-m2b` and selected by `$HOME/.nomad_env`. The currently executing source revision and exact paths were not independently confirmed because ADB shell cannot read Termux private storage. |
| Android shared storage | 13,903,900 KiB available (**13.26 GiB**), 88% used. This is below the 20 GiB warning threshold. |
| Removable storage | `/storage/FF72-BBDE` (exFAT) had 53,783,680 KiB available (**51.29 GiB**), 89% used. No content was read or changed. |
| Termux private storage | Same Android userdata capacity is visible from shared storage, but Termux private paths return `Permission denied` to ADB shell. Exact private usage and roots remain unverified. |
| Active process/listener inventory | Read-only ADB output showed four Node processes, two Python processes and Redis listeners on loopback ports 6379 and 16379; Kolibri gateway ports 39251/39252 were loopback-bound. No `qdrant` process or 6333/6334 listener was observed. Process names alone do not identify which Node/Python/Redis instances belong to production or retained isolated runtimes. |
| Mac storage | 19,192,984 KiB available (**18.30 GiB**) at preflight; below the 20 GiB warning threshold. No build or large local operation was started. |

The ADB `run-as com.termux` boundary is not debuggable. Termux's documented `RUN_COMMAND` service is installed, but Android rejected invocation with `Requires permission com.termux.permission.RUN_COMMAND`. No permission was granted or bypassed. A read-only helper is staged at `~/storage/downloads/offgrid-6c2c-preflight.sh`; its sanitized result path is `~/storage/downloads/offgrid-6c2c-preflight.txt`. It has not yet run. The helper is necessary to map active release roots, runtime environment, Kolibri package metadata, Redis persistence indicators, candidate isolated roots, and Termux-visible volume capacity before creating any isolated state.

## Why the recovery drill stopped

The device has 13.26 GiB free internally at preflight (13.30 GiB at closeout), above the 10 GiB minimum but below the 20 GiB warning threshold. The microSD has ample free space for an encrypted transport/archive file, but it cannot substitute for private internal staging, an isolated service database, restore scratch space, or active/recovery runtime copies. Peak demand cannot be safely estimated until the private inventory identifies reusable dependencies and the running service trees.

ADB sees four Node, two Python and two Redis processes, including a second Redis port, and prior milestones retained isolated update environments. Without Termux-private process working directories, active release identity, current service configuration and any existing isolated root, starting another server could collide with or point at production state. Therefore no source fixture, `.ogb`, restored destination, Kolibri runtime, or Qdrant instance was created. Production services were not stopped or restarted.

The previously recorded Kolibri version is `0.20.0-beta1`, but its current process-to-venv mapping and installed metadata were not re-read in this preflight. No Kolibri dump, restore, user/progress comparison, or content reconnection was attempted. The native Android application path is not the Docker backend used by the repository's Qdrant service definition. The physical process/listener scan found no running Qdrant; no Qdrant binary/data directory was inspected, no engine was installed, and no Qdrant snapshot test was applicable to the observed native deployment. The fixture-only snapshot adapter from 6C.2B remains unverified against a live Qdrant engine.

## Service state coverage review

| Service | Classification for recovery | Evidence and required handling |
|---|---|---|
| Kolibri | Authoritative education-platform state outside OFFGRID SQLite; requires its own version-matched, service-consistent backup. | Its database contains accounts, facility/device identity, learner progress, assessments and channel metadata. The 6C.2B adapter can package a pre-created exact-version `.dump` and selected config files, but its service-stop declaration is caller-supplied. 6C.2C must create and restore the artifact in an isolated same-device `KOLIBRI_HOME`; production Kolibri must remain running. External channel content remains at its assigned path. |
| Qdrant | Not applicable to the observed native Android backend; unsupported there, not asserted absent from all private storage. | Source declares Qdrant as a Docker dependency and `DockerService` rejects Docker operations in native mode. No process/listener was observed on the Moto. Do not install it for this drill. Any separately operated Qdrant host or residual data directory needs its own inventory and exact-version snapshot test before claiming coverage. |
| Redis/BullMQ | Persistent operational state with potentially unfinished work; not covered by core SQLite and not safely classed as disposable. | Source uses BullMQ for asynchronous work, separate from canonical relational records. Pending/retry/active jobs can represent unfinished downloads, models, embeddings or scheduled operations. The current production AOF/RDB policy and queue inventory were not read. A future adapter must quiesce producers/workers or prove a consistent Redis snapshot and restore, then validate job references; alternatively an approved operational procedure must drain/reconcile work before backup. The isolated prebuilt installer explicitly disables Redis persistence, which is not evidence of production policy. |
| Copyparty | Small service configuration requires explicit backup coverage; shared files remain external user content. | Source stores `enabled` and `storagePath` in the configured config root, normally `$NOMAD_HOME/config/file-sharing.json` (`NOMAD_CONFIG_PATH` can override); mounted shares derive from the core storage registry and assignments. The Copyparty executable is a version-pinned bundled artifact. No separate Copyparty account database was found in the OFFGRID service implementation. Include the JSON as an explicit `--state-file` (for example `file-sharing-config=/absolute/runtime/config/file-sharing.json`) unless that exact file is already included elsewhere. Do not copy shared folders. The file itself and live assignments were not inspected on-device. Registry status should be changed from blanket “unsupported” only after fixture and physical restore coverage formally represents this config file. |
| Other optional services | OFFGRID metadata/settings in core database/config; large content and service binaries external. | Preserve ZIMs, maps, books, ROMs/artwork, media, AI and translation models, and educational content by reconnection to their original assigned paths. No external library was copied. |

## Verification disposition

- Production `/api/health`: **HTTP 200** via loopback ADB forwarding. This was non-invasive; no database or service configuration was edited.
- Production SQLite integrity: **not re-run** because the database file is Termux-private and no read-only Termux execution was available.
- Production revision, runtime root, Kolibri exact current version, private paths, and retained isolated runtime identity: **not independently confirmed in this milestone**; project history contains prior values only.
- Core `.ogb` create/verify/restore independent of source credentials: **not physically run**. Existing local synthetic tests remain the only evidence (25/25 in 6C.2B).
- Kolibri version-matched dump/restore and actual account/progress/identity/content checks: **not run**.
- Qdrant snapshot/retrieval: **not run; no Qdrant service was present in the observed process/listener inventory, and native Android does not enable its Docker adapter**.
- Redis/Copyparty consistency: **source-classified only**; current production persistence/config files remain uninspected.
- External content references: code review confirms path references are captured without copying content; physical restoration was not exercised.
- Production OFFGRID/Kolibri health at closeout: OFFGRID loopback health passed; no production service was stopped, restarted or modified. Kolibri functional health and SQLite integrity were not queried.

No `.ogb` archive, synthetic production record, isolated destination or service snapshot was made. Backup size and restoration duration are **not applicable/not measured**. There was no external-content copy. The one temporary ADB forward used for health verification was removed. The staged helper is retained for the next read-only inventory step.

## Exact prerequisites to resume 6C.2C

1. Run the staged read-only Termux helper in the foreground and retrieve its complete output; confirm `$HOME/nomad-m2b`, active source/revision, environment selectors, database/config roots, all process working directories, isolated-root candidates, Redis persistence indicators, exact Kolibri environment/version, and available Termux/microSD capacity.
2. Map every active listener to its owning working directory and prove a new isolated app/Redis/Kolibri namespace cannot reach the production DB, config, service ports or content write paths. Reuse a verified retained isolated environment only if its identity and state are unambiguous.
3. Estimate peak private internal staging and restore scratch from measured runtime and database sizes. Keep capacity above 10 GiB; request separate approval if an operation would cross that limit. Use the microSD only for encrypted transport artifacts, not databases, executable releases, trusted staging, or live runtime state.
4. On the isolated application pair, create synthetic users/settings/notes/cards, app identity, paired configuration and small fixtures; create the encrypted archive; make source inaccessible; restore to a new root; verify hashes, schema/ledger, configuration pairing, external assignments, and application startup/functionality.
5. Reuse the already installed exact Kolibri beta runtime only after confirming its version and a collision-free isolated home/port. Create test learner/admin/progress state in the isolated source, execute supported backup/restore, and compare identity, records and external content paths without stopping production Kolibri or copying channel content.
6. Record Redis and Copyparty classification from actual production configuration. Do not snapshot live Redis or claim Copyparty config coverage until their consistency, exact state-file inclusion, and restore path are verified.
7. Recheck health and SQLite integrity non-invasively, ensure no task-created process/forward remains, then measure Mac, internal Android and microSD space again. Preserve test evidence; remove only task-created disposable state after the approved retention review.

## Storage closeout

Moto userdata had **13.26 GiB** free at preflight and **13.30 GiB** at final closeout; microSD remained **51.29 GiB** free. Mac had **18.30 GiB** free initially and **17.82 GiB** at final closeout (18.00, 17.99, and 17.85 GiB were intermediate readings). Each remains below the 20 GiB warning threshold. The observed Mac decrease is not attributed to this small documentation/helper task; no large build/install/download was started. No destructive cleanup or production change occurred. A **3.9 KiB** read-only helper was transferred to Downloads and is intentionally retained pending execution; no other task-created device artifacts were created. Only a `tcp:8080` ADB forward was listed at closeout; its prior state was not captured, so it was left untouched.

## Recommendation

**PARTIAL.** The core application recovery drill and physical Kolibri/Qdrant checks are not accepted. Production remains unchanged and available. The next action is only the read-only Termux inventory; after its results, re-estimate capacity and establish exact isolation before deciding whether the physical drill can safely proceed. Do not begin 6C.2D automatically.
