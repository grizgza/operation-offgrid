# OFFGRID offline disaster recovery

This procedure prepares a **new isolated runtime** after loss of Termux. Production activation, restoration and migration require separate explicit owner approval. Never uninstall Termux on a live device to test this procedure. The preserved production candidate is `39032f8`; the backup-compatible recovery package is `a35452f`. They serve different purposes.

## What must be protected

Keep an independently verified encrypted copy of the application-state archive and its passphrase in the owner's approved credential manager. The last verified archive is `offgrid-state-6407349042dbf853bea0139dac117431.ogb`, 56,915,659 bytes, SHA-256 `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`. The shared microSD copy was previously verified under `/storage/FF72-BBDE/OFFGRID-Backups/`. An independent encrypted HDD copy remains pending. Never put an archive or passphrase in Git.

The application archive includes the consistent SQLite snapshot, paired APP_KEY, runtime environment, authentication configuration where applicable, storage registry and staged service state as recorded in its authenticated manifest. It excludes external libraries. Preserve books, maps, ROMs, ZIMs, AI and translation models, Kolibri content and Plex/Copyparty shares independently. References and checksums do not restore missing content. Reconnect the existing volumes at verified paths through supported settings only after checking ownership and permissions. Missing volumes remain unavailable.

## Assemble and verify before an incident

The repository manifest `recovery/offgrid-6d-manifest.json` records known artifacts and explicitly unpinned missing prerequisites. Assemble a private source tree on the verified encrypted vault, preserving the listed relative paths, before supplying sensitive state. Keep the public source tree and original backup unchanged. Copy it to a private working manifest and fill missing hashes and sizes only after independently authenticating each artifact. The manifest itself must be retained through an independently trusted channel. Do not treat an arbitrary downloaded checksum as a trust anchor.

The official Termux 0.118.3 GitHub ARM64 APK was downloaded and matched the published checksum. It is retained under `dist/6d-recovery/termux/`. The [official releases](https://github.com/termux/termux-app/releases) and `scripts/fetch-offgrid-termux-apk.sh` provide a pinned retrieval path. Keep all Termux add-ons from the same signing source. Preserve the exact Android ARM64 Termux dependency closure for Node 24 / ABI 137 and the installer prerequisites. Use signed Termux repository metadata on a matching clean disposable installation when collecting packages, including dependencies already present in the bootstrap. Pin package versions, architecture, repository signatures and individual hashes. Save the bootstrap and an offline installation transcript with the bundle. See the [Termux package guide](https://github.com/termux/termux-packages/wiki/Package-Management). The official ARM64 index listed `nodejs-lts` 24.24.0-1 at review time. Verify the signed repository metadata and the resulting ABI on the target before treating this as a compatible closure. A generic Linux or macOS Node binary cannot substitute for Bionic packages. The closure is currently missing and has not been validated offline.

Obtain exact-version optional service runtimes and their offline dependency closures separately. Kolibri requires its matching Python environment, offline `dbrestore` and saved options; the adapter requires an independently verified same-device identity. The optimized llama.cpp binary and matching libraries are needed for AI; GGUF files remain external. Copyparty's pinned script is in the application package and its saved configuration is staged by the adapter. Redis is initialized clean only when the backup's quiesced empty-queue attestation permits it. Other optional tools, including Kiwix, CyberChef, EmulatorJS and translation, need their pinned offline components and external content. Qdrant is not installed in this deployment. Do not assume the package contains these service runtimes.

Stage only after all required artifacts verify. `core` covers application recovery and the Termux prerequisites. `full` additionally requires the service runtime artifacts. Paths in the manifest are relative to the source root. The authenticated backup must be supplied at its manifest path on a trusted private source root. Use a new destination on the approved encrypted vault. The staging tool checks the mounted vault for sensitive artifacts. The tool refuses overwrites and leaves a failed partial destination for review.

```sh
python3 scripts/offgrid-recovery-kit.py verify --root "$SOURCE" --manifest "$MANIFEST" --profile full
python3 scripts/offgrid-recovery-kit.py stage --root "$SOURCE" --manifest "$MANIFEST" --profile full --destination "$NEW_KIT"
```

The current manifest deliberately fails closed until missing artifacts are supplied. Store the finished kit in the encrypted vault, and keep a separately protected copy where appropriate. Never stage sensitive material onto the unencrypted HDD. Check free space for the APK, package archives, extracted application, staging copies and authenticated backup temporary files.

## Offline recovery on a replacement Termux installation

Set `KIT` to the verified kit root, `NEW` to a new private Termux runtime, `TOOLS` to a new private tools directory, `ARCHIVE` to the verified encrypted file and `PROFILE` to a new private JSON file. Set `ISOLATED` to an existing private parent, and `SERVICE_PROFILE` to an independently verified private JSON profile. Keep these variables free of credentials.

1. Obtain separate authorization for restoration. Verify kit hashes against the trusted manifest on a trusted computer. Verify the encrypted archive hash and retain the original. Install the verified official APK on a compatible ARM64 Android device. Grant storage access only as needed. Do not overwrite an existing runtime.
2. Install the pinned Termux package closure using the recorded offline procedure. The normal bootstrap may require package configuration steps specific to the saved closure. If a dependency or signature is missing, stop. Check `node -p 'process.platform+" "+process.arch+" "+process.versions.node+" "+process.versions.modules'` for `android arm64 24.x 137`. Check Python, Redis, tar, curl, flock and coreutils. No internet should be needed once the verified closure is complete.
3. Choose a new private Termux runtime and unused loopback ports. The prebuilt installer initializes a fresh database and starts a managed isolated instance. Its runtime is private by default. Stop it through its own supervisor before planning restoration. The installer requires the archive and adjacent checksum sidecar. Use the source-matched package.

```sh
bash "$KIT/install/install_prebuilt_termux.sh" "$KIT/dist/6d-recovery/offgrid-android-arm64-a35452f.tar.gz" "$NEW" 18080 16379
bash "$NEW/supervisor/termux_core.sh" stop
```

4. Put the four backup tool modules from `admin/scripts/` into a new private tools directory, with a `node_modules` symlink to `$NEW/current/node_modules`. These tools are from the current recovery tooling revision and support the existing archive format. Use the verified package's native SQLite module. Check `$NEW/current/release.json` identifies the full `a35452f` source revision. The following command authenticates the archive and compares fresh schema and migration names. It handles differing migration timestamps and batches by using the authenticated ledger only after the schema check. Enter the passphrase at the hidden prompt. The output file must not exist.

```sh
mkdir -m 700 "$TOOLS"
cp "$KIT/admin/scripts/"{offgrid-backup.mjs,backup-engine.mjs,service-state-adapters.mjs,backup-prompt.mjs} "$TOOLS/"
ln -s "$NEW/current/node_modules" "$TOOLS/node_modules"
node "$TOOLS/offgrid-backup.mjs" fresh-recovery-profile --file "$ARCHIVE" --database "$NEW/data/nomad.db" --revision a35452f499538117374483e21d0d40764a9324a6 --output-profile "$PROFILE"
```

5. Independently verify service versions and the original device identity. If the Kolibri identity cannot be established using the supported same-device procedure, its staged restoration is blocked. Obtain the version and identity profile through a trusted independent record and supported checks. Do not substitute an identity copied from the archive. Copyparty needs the exact version profile. The profile JSON uses service IDs as keys, with `version` and for Kolibri `deviceIdentitySha256`. A missing or mismatched profile must fail closed. Plan restoration into a new child of a private isolated parent. Include every protected production root if any exist.

```sh
node "$TOOLS/offgrid-backup.mjs" plan-restore --file "$ARCHIVE" --target "$ISOLATED/restored" --authorized-root "$ISOLATED" --protected-root "$NEW" --target-runtime-profile "$PROFILE" --target-service-profile "$SERVICE_PROFILE"
```

6. Review the plan, exclusions, storage and confirmation. Only after separate explicit approval, the CLI `restore` accepts the same options and `--confirm` with the plan's confirmation code. It stages files without starting services. Never point it at production or use a live runtime as the target. Keep the authenticated archive unchanged.
7. The staged target contains `data/nomad.db`, `config/app-key`, `config/storage-locations.json`, `runtime.env`, `config/auth/` where present, and service files under `recovered-services/`. Review `RESTORE_JOURNAL.json`, `RESTORE_METADATA.json`, `content-reconnection.json` and `optional-services-reconnection.json`. Verify SQLite integrity, ledger, configuration and paired APP_KEY without printing secrets. Review the restored environment for old absolute paths and secrets. Reconcile the staged files to a new isolated runtime using the documented layout. Do not source a production environment unreviewed. Reconnect external content only after verifying permissions and explicit approval. Follow the [service recovery matrix](OFFGRID_BACKUP_COVERAGE_MATRIX.md) and [CLI guide](OFFGRID_BACKUP_CLI_GUIDE.md) for version-pinned inactive Kolibri and Copyparty staging, same-device `dbrestore`, and clean Redis. The backup engine never activates services. Review learner progress and content checksums before authorizing activation.
8. Separately authorize the isolated managed startup, confirm loopback listeners, HTTP health and service checks, then stop the isolated runtime through its own supervisor. Any future production migration to `39032f8` requires its own signing, trust, backup and authorization gates.

## Disposable exercise

The preparation command creates synthetic state, an encrypted archive and a read-only compatibility plan under a **new** private directory. It never restores or starts a service. Run it with Node 24 and the project's installed dependencies. The hidden synthetic passphrase must be retained privately if a later restoration is approved.

```sh
node admin/scripts/offgrid-recovery-exercise.mjs "$NEW_EXERCISE"
```

Review `profile.json` and `plan.json`. With separate approval, use the CLI restore procedure above with the synthetic archive and target, verify the restored records and integrity, and prepare a disposable managed runtime for startup and shutdown. The synthetic fixture is not a full production application database. A full offline Android exercise additionally needs the verified APK, dependency closure and compatible service assets. The physical installation and recovery steps remain unverified for this kit.
