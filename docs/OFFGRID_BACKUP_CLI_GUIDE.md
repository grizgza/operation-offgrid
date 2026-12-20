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

For a future approved production capture, first inventory the actual selected runtime, running services, exact environment/key/config sources, database WAL, Redis persistence, service versions/data paths, external storage assignments and free space. Separately obtain owner approval for that exact production export. `--allow-production-backup` is only a local software guard; it is not owner approval. Never test these examples against production in 6C.1. In particular, the current tool cannot safely capture live Redis, Copyparty or Kolibri state and reports partial/unsupported when their status is unknown or installed.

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

Optional services and service-specific databases/configurations are not restored by 6C.2A. Redis and Kolibri adapters, migration/activation, fresh installation, production restoration and offline-content recovery remain outside scope and require later milestones and separate approvals. A restored state tree is recovery material, not a runnable installation until compatible application files and authorized external content are provisioned independently.
