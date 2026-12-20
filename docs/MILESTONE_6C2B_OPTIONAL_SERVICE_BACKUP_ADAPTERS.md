# Milestone 6C.2B — Optional-Service Backup and Restoration Adapters

**Result: CONDITIONAL PASS — local adapters and synthetic package/staging tests pass; exact Kolibri and Qdrant runtime restore are unverified and must be completed in 6C.2C.**

**Starting checkpoint:** `ae94bfd` (6C.2A accepted)
**Production:** unchanged; no Moto or live services were accessed
**Backup format:** OFFGRID-APPLICATION-STATE v1, backward-compatible optional service snapshot extension

## Implementation

The existing AES-GCM encrypted backup engine now supports explicit, service-scoped snapshot files while preserving its SQLite backup API, paired OFFGRID identity/config checks, archive authentication, member hashes, compatibility checks, isolated restore staging and inactive-by-default behavior.

- `admin/scripts/service-state-adapters.mjs` defines the service coverage registry, snapshot validation, compatibility checks and staged recovery layout.
- `admin/scripts/backup-engine.mjs` packages optional service components under `services/<service>/...`, encrypts them with the v1 payload, checks their hashes and stages them under `recovered-services/` without service activation.
- `admin/scripts/offgrid-backup.mjs` accepts private JSON descriptor/profile files through `--service-snapshots` and `--target-service-profile`; no secrets or identity values are accepted in command arguments.
- Existing v1 backups without `serviceSnapshots` remain readable. A service snapshot status of `staged` always keeps overall backup completeness `partial`.

The Kolibri adapter accepts only a declared offline `kolibri manage dbbackup` `.dump` for exact version `0.20.0-beta1`, plus explicitly selected `options` and `secret-config` files. It requires a managed-stop evidence declaration and a SHA-256 fingerprint of the Kolibri device identity. A restore plan rejects a missing/wrong Kolibri version or identity, and restores the components only to a private inactive staging tree. It never calls `dbbackup`, `dbrestore`, migration, install, start or activation. The stop assertion is input provenance; the local engine cannot independently verify a service manager or prove dump completeness.

The Qdrant adapter accepts already-created per-collection `.snapshot` files, records the exact semantic version, and requires OFFGRID’s `nomad_knowledge_base` collection. The source code defines that collection and seeds a Qdrant image tagged `qdrant/qdrant:v1.16`; it does not establish the exact installed patch version. Qdrant’s documentation says collection snapshots contain collection configuration, points and payloads, while aliases are excluded; restore compatibility is documented for the same minor version or the next minor. This implementation deliberately requires exact source/target version equality and stages snapshots only. It does not call Qdrant’s API or restore/activate a collection. [Qdrant snapshot documentation](https://qdrant.tech/documentation/operations/snapshots/).

Both descriptors keep large external libraries as encrypted reconnection references rather than copying them. Qdrant snapshot payloads themselves may contain derived user document text and vectors, so the files are encrypted and restored with mode `0600`.

## Service coverage

| Service | Persistent state and consistency | In bundle | Excluded / external | Restore compatibility and verification |
|---|---|---|---|---|
| Kiwix | Catalog/service-card state and settings reside in OFFGRID SQLite/config. | Core SQLite and selected paired config. | ZIM archives and reproducible service binary. | Core-state compatible; no separate service restore needed or performed. |
| Maps | Archive inventory, map settings, markers and storage assignments are core records. | Core SQLite/config. | PMTiles archives and basemap files. | Core-state compatible; content remains at original assigned paths. |
| Native AI | Conversations/preferences are in core state; model management metadata is included where stored there. | Core SQLite/config. | GGUF weights, optimized llama.cpp binary and caches. | Reprovision binary/model separately; no runtime activation. |
| Qdrant | RAG vectors and payload indexes live in the independent Qdrant store; OFFGRID SQLite does not contain vector data. | Pre-created snapshot(s) for `nomad_knowledge_base`; exact source version and hashes. | Qdrant binary/config; original documents and storage roots remain external. | Exact Qdrant version required by this prototype; files are staged only. Android snapshot/restore unverified. |
| CyberChef | User preferences are core records; frontend assets are reproducible. | Core SQLite/config. | Static application assets. | No independent state restore. |
| EmulatorJS | Game library metadata and favorites are core records. | Core SQLite/config. | ROMs, BIOS and artwork. | Content references only; never copied. |
| Translation | Engine and language-pack metadata are core records. | Core SQLite/config. | Translation packs/models. | Reprovision packs from approved retained sources; not copied. |
| Books | Reading progress is core state. | Core SQLite/config. | EPUB/PDF files. | Content stays at its assigned path. |
| Notes | Note records, tags and search metadata are in OFFGRID SQLite. | Core SQLite/config. | Separately assigned attachments unless explicitly inventoried as user files. | Attachment roots need explicit reference/inventory. |
| Native File Manager | Storage assignments and authorization settings are core records/config. | Core SQLite and registry. | All referenced user files. | External roots only reconnect; no redirection. |
| Copyparty | Effective config/share definitions may be outside core DB; actual paths and credentials were not safely enumerated in this local task. | No service-owned files. Status remains unsupported/partial when installed. | Share contents and service binary. | No adapter; inventory and consistency contract required before backup. |
| OFFGRID Plex integration | Connection settings are core records. | Core SQLite/config. | Separate Plex runtime, server database and media. | Only OFFGRID integration state is represented. |
| Redis | BullMQ jobs/queue state and worker coordination are persisted separately; installer enables AOF. It is not the canonical relational store, but pending jobs may represent unfinished operations. | None. | RDB/AOF and transient coordination remain outside the bundle. | No Redis adapter; installed Redis keeps completeness partial. Do not treat as transient-only or assume pending jobs reconstruct. |
| Kolibri | Learner/admin accounts, progress, assessments, device/facility identity and content metadata are in Kolibri DB; config/secrets are separate; content is external. | Version-pinned offline `.dump` and selected config/secret files, when supplied. | Educational content, executables and caches. | Exact `0.20.0-beta1` plus same-device identity. Only inactive files staged; actual dbbackup/dbrestore unverified. |

State already stored in OFFGRID SQLite is backed up once by the core snapshot; adapters do not duplicate it. A service marked `not-installed` is accepted only when the inventory explicitly confirms absence. Installed metadata-only, unavailable, unsupported, failed or staged services keep the archive partial.

## Kolibri evidence and limits

The consulted Kolibri user guide documents `kolibri manage dbbackup` producing a timestamped `.dump`, and `kolibri manage dbrestore`, with a warning that this workflow is for recovery on the same device, not replication to another device. The guide consulted is the current documentation branch, not source pinned to beta1. [Kolibri command-line backup/restore](https://github.com/learningequality/kolibri-docs/blob/develop/docs/manage/command_line.rst).

An older Kolibri community answer reports that user writes can be in `db.sqlite3-wal`/`-shm` while Kolibri runs and that shutdown consolidates changes; this is supportive rationale against copying a live main database, not proof of beta1 internals. [Kolibri user-data backup discussion](https://community.learningequality.org/t/backup-user-data/860).

The exact Kolibri 0.20.0-beta1 Python source and live runtime were not present in this checkout. No physical or isolated Kolibri command was run. Therefore this report does not claim that beta1’s `.dump` is complete, consistent while running, or successfully restorable. A future physical capture must stop the service through the managed OFFGRID control, confirm it is stopped, invoke the exact runtime’s supported dump command, include the required small config files, checksum the artifacts, and test restore in a same-device isolated Kolibri home before any production use. Never raw-copy a live SQLite main file without a verified SQLite-aware mechanism.

## Redis, content and credentials

Source inspection found OFFGRID queue/job creation in BullMQ for downloads, models, embedding and scheduled checks. Redis uses a separate persistent directory and AOF configuration. OFFGRID SQLite is the relational source of truth, but the repository does not prove pending job state can be rebuilt after a loss; Redis is intentionally reported partial until an AOF/RDB quiescence/restore adapter is designed and tested.

All external content is referenced, not copied: ZIMs, PMTiles, books, ROMs/artwork, model weights, translation packs, Plex media, original RAG documents and Kolibri channel resources. Unavailable locations remain unavailable; the engine does not redirect them. Sensitive config and Qdrant/Kolibri payloads stay inside the authenticated encrypted archive. `verify` and sanitized summaries do not print secret contents or device identity fingerprints.

## Focused verification

Run from `admin/`:

```sh
node --test tests/production/application-state-backup.test.mjs tests/production/application-state-restore.test.mjs
npm run typecheck
./node_modules/.bin/eslint scripts/backup-engine.mjs scripts/service-state-adapters.mjs scripts/offgrid-backup.mjs tests/production/application-state-backup.test.mjs tests/production/application-state-restore.test.mjs
node scripts/offgrid-backup.mjs help
```

| Check | Result |
|---|---:|
| Encrypted core backup and restore regression tests (including prior 6C.2A checks) | 20/20 passed |
| Offline Kolibri descriptor validation, encrypted package, service file hashes, exact version/device restore gate and inactive staging | Passed with synthetic fixtures |
| Qdrant collection snapshot validation, encryption, collection identity, version gate and inactive staging | Passed with synthetic fixtures |
| Missing/unavailable/unsupported adapter classification and partial result | Passed |
| External content remains excluded and is recorded as a reconnection reference | Passed |
| Wrong versions, live Kolibri assertion, missing required collections/components, unsafe input and interrupted operations | Rejected/preserved as expected |
| Targeted ESLint | Passed |
| TypeScript typecheck | Passed |
| CLI help | Passed |
| **Combined focused suite** | **25/25 passed** |

Synthetic service `.dump`/`.snapshot` bytes do not prove compatibility with either live service implementation. No application build, browser test, package download, Moto access, production backup, service stop/restart, migration or service activation occurred.

## 6C.2C physical Android prerequisites

1. Recheck current production health and exact runtime roots read-only; record Mac, Android internal/shared, Termux-private and accessible microSD free space. Estimate peak archive, private staging, extracted restore, active service and retained recovery storage before starting. Warn below 20 GiB; do not begin a large install/download below 10 GiB without approval.
2. Confirm the exact production Kolibri version/executable, `KOLIBRI_HOME`, configuration/secret paths, service supervisor controls, assigned content roots and whether filesystem access is available. Confirm the pinned package/source identity; obtain exact beta1 source or use the installed runtime only in a separately isolated profile.
3. Confirm exact installed Qdrant semver, topology (currently provisioned as single-node), collection inventory, persistent data root and native snapshot API/path. Confirm `nomad_knowledge_base` exists; inspect aliases and every other collection before capture.
4. Use a separate protected isolated OFFGRID/Kolibri/Qdrant test namespace, DBs, ports and service roots. Do not point it at production databases or the content library. Preserve production listeners and settings; no service stop/restart is included in this milestone.
5. On isolated Kolibri, validate managed-stop reporting, run exact-version `kolibri manage dbbackup`, inspect dump creation/checksum and config selection; restore into a same-device isolated home using supported `dbrestore`; compare facility/device identity, administrator/learner accounts, progress and assessments. Confirm content paths reconnect without copying content.
6. On isolated Qdrant, generate a snapshot using the exact runtime's supported mechanism, verify its checksum, stage it with the service bundle, restore to a separate isolated Qdrant instance, then verify collection config, point count, payload integrity, OFFGRID RAG retrieval and source-path reconnection. Do not overwrite an existing collection.
7. Verify archive authenticity, SQLite integrity/ledger, APP_KEY pairing, mode-0600 sensitive components, external references, disabled activation, clean shutdown and restoration of isolated runtime state. Keep all production backup/restore disabled pending separate approval.

## Storage and change scope

Mac available space before implementation was **19.12 GiB** (20,044,644 KiB available); at final closeout it is **19.30 GiB** (20,239,880 KiB available), an observed increase of approximately **0.19 GiB**. An intermediate post-test reading was 19.26 GiB. The changes use the existing checkout/dependencies and small disposable fixtures; no large build, download or package was produced. Fixture roots are removed by test teardown. Moto capacity was not measured because no physical device operation was required or performed.

No production state, user content, credentials, external vault artifacts, pre-existing untracked files or acceptance evidence were modified. No task-created archive or temporary fixture remains after tests. The new milestone report remains untracked until committed; other pre-existing untracked documents and evidence remain untouched.

### Storage closeout

- Mac root volume: 19.12 GiB available before; 19.30 GiB after (`df -k /`). This is below the repository's 20 GiB warning threshold; no large build or installation was started.
- Moto: not measured or accessed.
- Task-attributable persistent growth: source, tests and documentation only; not material to disk capacity. No package archive, build tree or copied service payload was created.
- Temporary artifacts removed: disposable test fixture directories were removed by test teardown. No cleanup of retained artifacts was performed.
- Existing unrelated untracked evidence and `PUBLIC_DOMAIN_EBOOKS_REPORT.md` were preserved.

## Remaining limitations and recommendation

- Exact Kolibri beta1 source/runtime backup and same-device restore acceptance remain unverified.
- Exact Qdrant installed version and physical snapshot/restore acceptance remain unverified; source seeder uses a floating-within-minor image tag and this prototype requires exact semver equality.
- Redis AOF/RDB and pending BullMQ queue state remain uncovered; Copyparty effective config/share state remains unenumerated.
- External content is not part of the state archive. Termux-loss recovery is not complete without separately approved, verified content archives and service binaries.
- Production backup, restoration and migration remain disabled; there was no production export or restore.

Recommendation: **CONDITIONAL PASS for local adapter implementation; NO-GO for production service backups until 6C.2C physical isolated acceptance and separate production authorization.**

## 6C.2C.2 follow-up

The earlier matrix and implementation results above are historical for 6C.2B. The follow-up milestone resolved the previously open Redis and Copyparty coverage gaps. Copyparty now has an exact-version encrypted config component staged inactive. Redis now has a zero-state attestation that fails closed unless producers/workers are stopped and every state in each managed queue is zero; restore recreates clean Redis and does not replay AOF/RDB. The actual Android service review and an isolated physical BullMQ rehearsal are documented in [6C.2C.2](MILESTONE_6C2C2_FINAL_SERVICE_COVERAGE.md). This does not create or authorize a production backup.
