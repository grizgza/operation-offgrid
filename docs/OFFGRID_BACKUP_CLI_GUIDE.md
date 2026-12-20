# OFFGRID State Backup CLI (Local Prototype)

The prototype is a local Node CLI at `admin/scripts/offgrid-backup.mjs`. It exposes no HTTP route, scheduler, upload/download endpoint, cloud integration, retention deletion or restore command. Use the Node 24 runtime used by OFFGRID. Its dependencies (`tar` and `better-sqlite3`) are already in `admin/package.json`.

Run help with:

```sh
node admin/scripts/offgrid-backup.mjs help
```

Commands:

```sh
node admin/scripts/offgrid-backup.mjs inventory --directory /absolute/authorized/backup-dir
node admin/scripts/offgrid-backup.mjs estimate --runtime-root /absolute/runtime --database /absolute/runtime/data/nomad.db \
  --state-file app-key=/absolute/runtime/config/app-key \
  --state-file-external runtime-env=/absolute/home/.nomad_env \
  --state-file storage-registry=/absolute/runtime/config/storage-locations.json \
  --state-file auth-config=/absolute/runtime/config/administrator \
  --external books=/absolute/shared/Books
node admin/scripts/offgrid-backup.mjs create --runtime-root /absolute/runtime --database /absolute/runtime/data/nomad.db \
  --destination /absolute/authorized/backup-dir --authorized-root /absolute/authorized \
  --application-root /absolute/runtime/current-release --termux-home /absolute/termux-home \
  --source-revision VERIFIED_REVISION \
  --state-file app-key=/absolute/runtime/config/app-key \
  --state-file-external runtime-env=/absolute/home/.nomad_env \
  --state-file storage-registry=/absolute/runtime/config/storage-locations.json \
  --state-file auth-config=/absolute/runtime/config/administrator
node admin/scripts/offgrid-backup.mjs verify --file /absolute/authorized/backup-dir/offgrid-state-ID.ogb
node admin/scripts/offgrid-backup.mjs summary --file /absolute/authorized/backup-dir/offgrid-state-ID.ogb
```

All paths are explicit and absolute. `state-file-external` allows a specifically selected file outside the runtime root, such as `$HOME/.nomad_env`; it does not authorize a whole directory. Pass each required configuration file individually. The required paired categories are exactly one `app-key`, one `runtime-env`, and one `storage-registry`, plus exactly one `auth-config` file or explicit `--auth-config-absent` for a passwordless runtime whose auth file is absent. The engine verifies that APP_KEY is at least 32 bytes and that any literal APP_KEY assignment in the selected environment file matches the persisted key, without printing the value. The runtime and database roots are explicit and the database must be inside the selected runtime root.

The destination must already exist, be inside the separately supplied authorized root, and resolve without a symlink below that root. It must be outside the application release/runtime and, when specified, outside Termux private storage. An existing output filename is never overwritten. Destination and private temporary-storage capacity are checked before capture. Capture uses a private 0700 temporary directory and 0600 encrypted output; database snapshot, tar assembly, encryption, verification and publication report phase/progress only. Do not put an archive in an application-specific Android external directory and treat that as protection from Termux uninstall.

For `create`, the passphrase is typed twice using hidden terminal input. Non-interactive stdin, command-line passphrases and passphrases in config files are rejected. Do not pipe a secret or put it in a shell variable. Keep the recovery passphrase independent of the backup and APP_KEY.

For a future approved production capture, first inventory the actual selected runtime, running services, exact environment/key/config sources, database WAL, Redis persistence, service versions/data paths, external storage assignments and free space. Separately obtain owner approval for that exact production export. `--allow-production-backup` is only a local software guard; it is not owner approval. Never test these examples against production in 6C.1. The current tool cannot safely capture live Redis or Kolibri state. Copyparty's small JSON config may be added as a regular explicitly selected state file, but there is no service-specific consistency/restore adapter and the service remains partial until isolated reconnection is verified.

## Optional-service state adapter (6C.2B)

The encrypted v1 format has an optional `serviceSnapshots` manifest field. Older v1 bundles without it remain supported. State already stored in OFFGRID SQLite (service settings, model selections, map/library metadata, conversations, notes and progress) is backed up by the core SQLite snapshot; do not duplicate it as service files. External ZIMs, PMTiles, ROMs, books, media, models and educational channel files are references only.

The only service file adapter implemented in this milestone is a **staged Kolibri 0.20.0-beta1 adapter**. It accepts a JSON descriptor from a locally prepared, already generated `kolibri manage dbbackup` `.dump`, explicitly selected `options` and `secret-config` files, excluded content labels, and external content paths. The descriptor includes the capture root, method, capture timestamp, declared service-stopped evidence and a SHA-256 fingerprint of the Kolibri device identity. Never put the identity itself or secret values into the descriptor. A minimal shape is:

```json
{
  "snapshots": [{
    "id": "kolibri",
    "installed": true,
    "version": "0.20.0-beta1",
    "status": "staged",
    "captureRoot": "/absolute/private/offline-capture",
    "capture": {
      "method": "kolibri-manage-dbbackup",
      "serviceStopped": true,
      "stopConfirmedBy": "offgrid-managed-service",
      "observedAt": "2026-01-01T00:00:00.000Z",
      "sameDeviceRestore": true
    },
    "deviceIdentitySha256": "64-lowercase-hex-characters",
    "components": [
      { "name": "database-dump", "path": "/absolute/private/offline-capture/db-example.dump", "required": true },
      { "name": "options", "path": "/absolute/private/offline-capture/options.ini", "required": true },
      { "name": "secret-config", "path": "/absolute/private/offline-capture/secret-config", "required": true }
    ],
    "excluded": ["Kolibri channel resource files"],
    "externalReferences": [{ "category": "kolibri-content", "path": "/authorized/content/root", "required": true }]
  }]
}
```

The descriptor is input metadata, not proof that Kolibri stopped or that a dump contains every required row. The engine checks file type, capture-root containment, nonzero sizes, hashes, exact version and consistency between component inventory and encrypted archive members. It encrypts selected service files and writes mode-0600 inactive copies under `recovered-services/kolibri/` in an isolated restore tree. Restore planning requires a separate private JSON target profile with exact `version` and matching `deviceIdentitySha256`. A different Kolibri version or device identity is rejected. It does not run `dbrestore`, install, migrate, start or activate Kolibri. 6C.2C.1 verified native 0.20.0b1 `dbbackup`/`dbrestore` with a synthetic offline fixture, but did not validate this encrypted optional-service adapter or live-service capture consistency; a bundle remains partial/staged until those are demonstrated.

The Qdrant adapter packages **pre-created single-node collection snapshots**, not a Qdrant data directory or live database copy. Qdrant's upstream snapshot docs describe collection snapshots as containing collection configuration, points and payloads, while collection aliases are excluded; OFFGRID currently uses `nomad_knowledge_base` directly. The adapter requires that collection, a `.snapshot` file per collection, and the exact source version; target restore planning requires the same Qdrant version. It stages files mode 0600 under `recovered-services/qdrant/collections/<collection>/` and does not invoke Qdrant's recover API or activate a collection. The Moto's native Termux deployment has no Qdrant executable, process or 6333/6334 listener, so this adapter was not applicable to 6C.2C.1. A supported Docker host still needs exact-version snapshot/restore verification.

Example Qdrant snapshot descriptor fragment:

```json
{
  "snapshots": [{
    "id": "qdrant",
    "installed": true,
    "version": "1.16.2",
    "status": "staged",
    "captureRoot": "/absolute/private/qdrant-capture",
    "capture": {
      "method": "qdrant-collection-snapshot",
      "topology": "single-node",
      "aliasesIncluded": false,
      "observedAt": "2026-01-01T00:00:00.000Z"
    },
    "components": [{
      "name": "collection-snapshot",
      "collectionName": "nomad_knowledge_base",
      "path": "/absolute/private/qdrant-capture/nomad_knowledge_base.snapshot",
      "required": true
    }],
    "externalReferences": []
  }]
}
```

Use `--service-snapshots /absolute/private/service-snapshots.json` with `estimate` or `create`. Use `--target-service-profile /absolute/private/target-services.json` with `plan-restore` or `restore`; keep both files mode 0600 and outside public logs. The profile shape may contain `{"kolibri":{"version":"0.20.0-beta1","deviceIdentitySha256":"..."},"qdrant":{"version":"1.16.2"}}`. The Kolibri hash is a stable device pseudonym and should be treated as private. Service identity inputs never appear in sanitized summaries.

Example additional arguments:

```sh
node admin/scripts/offgrid-backup.mjs create ... --service-snapshots /absolute/private/service-snapshots.json
node admin/scripts/offgrid-backup.mjs plan-restore ... --target-service-profile /absolute/private/target-services.json
```

Redis is used by the codebase for BullMQ job records and coordination (including download/model/embedding operations), and some installer paths configure append-only persistence. The current production Redis persistence mode and queue contents must be checked per runtime; do not infer them from a different installer. Core app SQLite is the relational source of truth, but pending Redis work is separate and is not proven reconstructable. No Redis snapshot adapter is implemented; installed Redis therefore remains partial and must not be called transient-only. Before a coherent Redis backup exists, either snapshot it using a tested quiescence/consistency procedure or reconcile/drain pending jobs under a separately documented operation. Never raw-copy live Redis files.

Copyparty's OFFGRID integration persists a small `enabled`/`storagePath` JSON configuration in the configured runtime config root (normally `$NOMAD_HOME/config/file-sharing.json`; `NOMAD_CONFIG_PATH` may override it). Its share plan is derived from the core storage registry/assignments; shared directory contents remain external user content. Include the exact configuration file using an explicit `--state-file file-sharing-config=/absolute/config/file-sharing.json` unless the same file is already included as another selected state file. Do not recursively include the share roots. No service-specific Copyparty restore adapter is implemented yet, so installed Copyparty remains partial until exact config inclusion and isolated reconnection are covered by the registry and tested.

The Android native Termux backend does not use the Docker service manager that provisions Qdrant. The 6C.2C ADB inventory saw no Qdrant process or 6333/6334 listener; it did not inspect private residual data directories. Qdrant must not be installed solely for this drill. On other supported Docker deployments, Qdrant vectors use the separate staged snapshot adapter. Kiwix, Maps, AI conversations/preferences, CyberChef, EmulatorJS, Translation, Books, Notes, File Manager and OFFGRID's Plex integration are covered by core database/config state where applicable. Their large offline content and reproducible executables remain excluded.

### 6C.2C.1 physical Android result

Foreground Termux access was used for the sanitized inventory and recovery drill. The production selector is `$HOME/.nomad_env` → `$HOME/nomad-m2b`; Node is 24.23.0. Active OFFGRID processes map to `$HOME/nomad-src-ai-a35452f/admin`, DB `$HOME/nomad-m2b/data/nomad.db`, and config `$HOME/nomad-m2b/config`. Active Kolibri PID 4009 uses the 0.20.0b1 venv and `$HOME/nomad-m2b/kolibri/data`; its gateway prefix is `/kolibri/`. Production Redis PID 3587 is AOF-backed at port 6379; a separate retained Redis belongs to the pre-existing isolated runtime. Current internal/microSD free space was 13.57/51.29 GiB. See the [physical recovery report](MILESTONE_6C2C_PHYSICAL_ANDROID_RECOVERY.md) for the full identity and test record.

The encrypted `.ogb` core-state test restored into a fresh private target and passed health, SQLite/ledger, paired identity/config, synthetic rows and external-reference checks. Kolibri's native same-version offline dump/restore restored synthetic learner/progress/channel metadata and matching selected config into a distinct `KOLIBRI_HOME`. Production health remained HTTP 200 and SQLite integrity `ok`; no production service was stopped or changed. This is not production backup approval. Redis remains uncovered despite no active jobs in the six inspected BullMQ queues; its AOF may hold authoritative queue metadata. Copyparty's production `enabled`/`storagePath` config was inspected but not included in a production backup; select it explicitly as a state file for future approved captures. Qdrant was not installed/applicable. No educational content was copied.

`estimate` adds the database main file and WAL (when present), explicitly selected files, tar overhead, one encrypted destination archive and approximately three payload copies of private scratch space at peak (assembled tar plus decrypted verification tar and extracted verification members). If destination and private temporary paths share a filesystem, the combined peak is checked. It does not estimate unmeasured service databases/content. Review external-reference sizes separately. A missing/unavailable external volume is recorded unavailable; it is not redirected and no content is silently copied.

`verify` decrypts only into a private temporary directory, validates the format and authentication tag, refuses unsafe tar members, checks file digests and SQLite integrity/schema/migration ledger, then removes its task-created scratch directory. It does not write to a runtime or restore anything. `summary` prints only sanitized identifiers, status, aggregate counts, adapter results, integrity state and archive SHA-256. `inventory` shows `.ogb` names and byte sizes but does not assert they are verified.

An incomplete creation normally removes its own `.partial`; a process termination can leave a hidden `.partial` in the selected destination. It is not listed as a valid archive. Review any such path before cleanup under the repository retention policy. No automatic cleanup, retention deletion, service pause or restart exists in this CLI.

## Isolated application-state restoration (6C.2A)

The restore commands accept only the encrypted v1 `.ogb` application-state bundle. They do not install application code or native modules. Provision the separately verified, compatible OFFGRID release first, and create its empty, freshly initialized schema database in a disposable environment. Obtain its compatibility profile without exposing rows or secrets:

```sh
node admin/scripts/offgrid-backup.mjs target-profile \
  --database /absolute/isolated-runtime/data/nomad.db \
  --revision VERIFIED_RELEASE_REVISION
```

The profile reports platform, architecture, Node major/native ABI, application revision, SQLite `user_version`, migration-ledger row count and digest. Use the profile from the exact target release and schema, not values copied from the backup. The restore requires exact matches for these fields. A mismatch is rejected; the engine does not migrate the backup database. The target release and initialized schema are compatibility evidence only; restore never starts that release.

First inspect and plan. The authorized root must be a real existing directory dedicated to isolated restores; the target must be a new child and must not overlap production. Provide `--protected-root` for every production/application root that must be excluded. The CLI also uses `NOMAD_HOME` when set. Repeat the compatibility profile as target options:

```sh
node admin/scripts/offgrid-backup.mjs plan-restore \
  --file /absolute/path/offgrid-state-ID.ogb \
  --target /absolute/isolated-restores/offgrid-restore-2026-01 \
  --authorized-root /absolute/isolated-restores \
  --protected-root /absolute/production/nomad-m2b \
  --target-platform PLATFORM_FROM_PROFILE --target-architecture ARCH_FROM_PROFILE \
  --target-node-major NODE_MAJOR_FROM_PROFILE --target-native-abi ABI_FROM_PROFILE \
  --target-revision VERIFIED_RELEASE_REVISION \
  --target-database-user-version 0 \
  --target-migration-ledger-rows 33 \
  --target-migration-ledger-sha256 VERIFIED_LEDGER_DIGEST
```

Enter the recovery passphrase only at the hidden prompt. Planning authenticates/decrypts into a private temporary directory, validates the encrypted manifest and every payload hash, checks SQLite integrity/schema/ledger and APP_KEY/environment pairing, verifies exact runtime/database compatibility, checks destination containment and checks available space. It prints a confirmation code bound to the archive digest, target and compatibility profile. Do not copy decrypted file contents into logs or support messages.

After reviewing that plan, run `restore` with the same arguments and add `--confirm RESTORE-CODE` using the displayed code. The command revalidates the backup and target before writing. It stages under a mode-0700 hidden `.offgrid-restore-incomplete-*` directory within the authorized isolated root; restored files are mode 0600, directories mode 0700. The staging database is copied byte-for-byte from the verified SQLite snapshot and checked again. After checks, an atomic rename publishes the new target with `RESTORE_JOURNAL.json` and `RESTORE_METADATA.json`. The journal remains `incomplete` until that target is published and its final journal is written; interruption before completion is never reported as success. A target that already exists is always rejected. There is no activation, service start, migration, production route, or rollback operation.

The restore layout contains `data/nomad.db`, `config/app-key`, `runtime.env`, `config/storage-locations.json`, included authentication configuration under `config/auth/`, and other explicitly included files under `recovered-files/<category>/`. Original storage assignments and external-reference metadata are preserved in the encrypted registry/database and a private `content-reconnection.json`. The report checks recorded locations and flags unavailable paths. External libraries (books, ROMs, media, ZIM, maps, AI/translation models, and educational content) are never copied, renamed, redirected or substituted. Reconnect them separately at their authorized original locations after review.

6C.2B adds inactive Kolibri payload staging only. Redis restore, exact-version Kolibri `dbrestore`, migration/activation, fresh installation, production restoration and offline-content recovery remain outside scope and require later milestones and separate approvals. A restored state tree is recovery material, not a runnable installation until compatible application files and authorized external content are provisioned independently.

## Copyparty and Redis capture descriptors (6C.2C.2)

The follow-up adapter accepts Copyparty configuration and Redis empty-state evidence. Both must be described in a mode-0600 private JSON file passed with `--service-snapshots`. Do not put credentials or content in diagnostic output. The Copyparty config path is an input file; its value is encrypted in the archive and never echoed by the adapter. Include every authorized share root as an external reference; do not copy share contents.

Copyparty descriptor (replace absolute paths with current, verified paths):

```json
[{
  "id": "copyparty",
  "installed": true,
  "version": "1.20.29",
  "status": "complete",
  "runtimeRoot": "/absolute/runtime",
  "captureRoot": "/absolute/runtime/config",
  "capture": {"method": "offgrid-file-sharing-json", "configStable": true, "observedAt": "2026-12-20T20:00:00.000Z"},
  "components": [{"name": "file-sharing-config", "path": "/absolute/runtime/config/file-sharing.json", "required": true}],
  "externalReferences": [{"category": "copyparty-share-root", "path": "/absolute/assigned/share-root", "required": true}]
}]
```

Redis descriptor is valid only after OFFGRID producers and workers have stopped and every state count is zero for each exact queue: `downloads`, `model-downloads`, `file-embeddings`, `benchmarks`, `system`, `service-updates`. Each `queueCounts` item must include `waiting`, `active`, `delayed`, `paused`, `failed`, `completed`, `waiting-children`, `prioritized`, and `repeat`, all zero; also set `cancelSignalCount: 0` and `unclassifiedKeyCount: 0`. `capture.method` must be `bullmq-empty-quiesced`, and both `appStopped` and `workersStopped` must be true. Any missing or nonzero value rejects the capture. Redis itself may stay running while queues are read. Do not flush it, raw-copy AOF/RDB, or assert empty from `DBSIZE` alone: BullMQ creates expected metadata keys. On recovery the restore plan reports `clean-reinitialize`; provision a clean persistent Redis, recreate queue metadata, then start OFFGRID and workers. This intentionally does not preserve pending/failed job payloads; a nonempty queue blocks a complete backup.

The Copyparty config is restored only to `recovered-services/copyparty/config/file-sharing.json` with restrictive permissions and is not activated. The target service profile must specify the same Copyparty version. The adapter never follows symlinks or recursively captures storage roots. The Redis descriptor contains no files and does not restore AOF/RDB. Focused encryption, validation and inactive-restore tests are in the production backup/restore tests; physical queue behavior was rehearsed against a separate loopback Redis on the Moto.

The production backup remains a separate, explicitly authorized operation. Use the 6C.2C.2 report's `6C.2D` procedure, re-run the CLI estimate and all queue/storage checks immediately before capture, and validate the mounted encrypted Mac vault before the second copy.
