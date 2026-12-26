# OFFGRID offline disaster recovery

## v1.0.0 recovery disposition

Production now runs `3a9bd83`. The fresh paired checkpoints from its upgrade
are retained on the Moto. The independently encrypted Mac vault and microSD
contain the older verified `a35452f` application-state backup, not a new
v1.0.0 backup. The Mac vault shares the Mac internal disk failure domain.
Create a current independently protected encrypted backup only with separate
authorization and service quiescence as required.

Verify version compatibility and the paired database, configuration and
APP_KEY before any recovery. Never restore an older database in place.
The full offline Termux-loss exercise for v1.0.0 remains unverified and
requires a separate isolated Android environment and explicit restoration
approval. The historical procedure below documents its original source
version and must not be treated as a validated v1.0.0 restore procedure.

The backup-compatible application is `a35452f`. The preserved migration candidate `39032f8` has a different purpose and remains unchanged. Recovery stages files into a new isolated runtime. Production restoration, activation, migration and rollback each require separate approval.

## Kit and trust

The [manifest](../recovery/offgrid-6d-manifest.json) pins the application, Termux APK, signed offline package repository, service archives and recovery tools. `core` includes core state, `full` also includes the public service artifacts, and `exercise` uses the same public artifacts with synthetic state only. The production encrypted archive is deliberately absent from the checkout. Its verified shared microSD copy is `offgrid-state-6407349042dbf853bea0139dac117431.ogb`, 56,915,659 bytes, SHA-256 `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`. The independent encrypted HDD copy remains pending.

Retain the manifest through a trusted channel and keep the backup passphrase in the owner's approved credential manager. Do not place private state in Git. For a production kit, supply the archive at the manifest's relative path in a private source tree on the verified encrypted vault. The staging tool requires the approved encrypted vault for sensitive files. Confirm the physical HDD, encrypted writable APFS vault and mounted image identity before copying. Never fall back to the unencrypted HDD or internal disk.

```sh
python3 scripts/offgrid-recovery-kit.py verify --root "$SOURCE" --manifest "$MANIFEST" --profile exercise
python3 scripts/offgrid-recovery-kit.py stage --root "$SOURCE" --manifest "$MANIFEST" --profile exercise --destination "$NEW_KIT"
```

Use `full` with the private source tree for production. Stage only to a new destination. The tool refuses symlinks, overwrites, missing required files and incorrect hashes. An interrupted stage remains for review. A verified public kit does not imply that every service has passed offline execution.

## Offline prerequisites

Install the verified official Termux 0.118.3 GitHub ARM64 APK on a **separate disposable Android profile or device**. Add-ons must use the same signing source. Never uninstall or alter production Termux. The package archive contains 131 signed-index-pinned Termux packages, including Node 24.24.0, Python 3.14.11, Redis, Kiwix 4.0.0, bsdtar and native Python packages. The repository signature was verified using the Termux signing key embedded in the pinned APK. The installed Kiwix was 3.8.2. Version 4.0.0 is a recovery candidate and needs integration verification.

After transferring the verified public kit to the disposable profile, extract the repository into a new private directory. Use the original archive checksum from the trusted manifest before extraction. Set `KIT` to the absolute kit root and `REPO` to the new extracted directory. Do not use production Termux.

```sh
mkdir -m 700 "$REPO"
tar -xf "$KIT/dist/6d-recovery/termux/arm64-prerequisites.tar" -C "$REPO"
bash "$REPO/install.sh" --check "$REPO"
```

The check uses only the local signed repository. It rejects upgrades, removals and unpinned packages. A fresh Termux bootstrap may have incompatible base package versions. If the check refuses, stop. Obtain a compatible verified bootstrap or separately authorize a different recovery approach. No system upgrade or network fallback is permitted. Only after authorization on the disposable profile run `bash "$REPO/install.sh" --install-fresh "$REPO"`. Verify Android ARM64, Node major 24 and ABI 137. This installation path has not been physically executed.

## Single disposable recovery exercise

Obtain approval for the physical installation and separately for actual restoration. The exercise uses synthetic data only. Reserve at least 10 GiB free on the disposable device and measure peak space first. The application installer needs roughly 1.2 GiB for archive and staging, plus Termux packages, optional assets, expanded EmulatorJS, Kolibri and authenticated scratch. Allow additional space for both source and restored runtime. No device-wide network changes are authorized on production.

1. On the separate profile, verify and install the offline prerequisites as above. Disconnect its internet only with approval. Create a new direct child of Termux HOME named `offgrid-recovery-<unique>` as `NEW`. Use the supported fresh installer with distinct loopback ports. It starts the isolated app. Stop it with its own supervisor afterward. Verify its release identity and health before stopping. Keep production and its storage inaccessible.
2. After verifying the new isolated root, mark it with the exact text `OFFGRID-RECOVERY-ISOLATED`. Place the recovery CLI modules in a new private tools directory with a node_modules symlink to `$NEW/current/node_modules`. The preparation script adds one synthetic database record and one synthetic file, then makes an encrypted backup. Enter the synthetic passphrase at the hidden prompt and retain it privately. It never restores or starts services. If the fresh storage registry is absent, initialize it through the isolated application's supported settings before stopping the app.

```sh
bash "$KIT/install/install_prebuilt_termux.sh" "$KIT/dist/6d-recovery/offgrid-android-arm64-a35452f.tar.gz" "$NEW" 18080 16380
bash "$NEW/supervisor/termux_core.sh" stop
umask 077
set -C
echo OFFGRID-RECOVERY-ISOLATED > "$NEW/.offgrid-recovery-isolated"
set +C
mkdir -m 700 "$TOOLS"
cp "$KIT/admin/scripts/"{offgrid-backup.mjs,backup-engine.mjs,service-state-adapters.mjs,backup-prompt.mjs,offgrid-disaster-drill-prepare.mjs} "$TOOLS/"
ln -s "$NEW/current/node_modules" "$TOOLS/node_modules"
node "$TOOLS/offgrid-disaster-drill-prepare.mjs" "$NEW"
```

3. Create a second fresh source-matched isolated runtime with different ports and stop it. Use its fresh database to prepare the authenticated target profile. The preparation script prints the synthetic archive path. Set `ARCHIVE` to that path and `PROFILE` to a new private file. Set `RESTORED` to a new child of the disposable HOME. Plan only.

```sh
node "$TOOLS/offgrid-backup.mjs" fresh-recovery-profile --file "$ARCHIVE" --database "$SECOND/data/nomad.db" --revision a35452f499538117374483e21d0d40764a9324a6 --output-profile "$PROFILE"
node "$TOOLS/offgrid-backup.mjs" plan-restore --file "$ARCHIVE" --target "$RESTORED" --authorized-root "$HOME" --protected-root "$NEW" --protected-root "$SECOND" --target-runtime-profile "$PROFILE"
```

4. Stop at the approval gate. Only after explicit approval may `restore` be invoked with those exact arguments and the plan's `--confirm` code. The engine stages state and never activates a service. Verify SQLite integrity, migration ledger, synthetic row, paired key and file hashes without displaying secrets. Reconcile the staged `runtime.env` to private isolated paths and new ports before starting. Never source the archived environment unchanged. The restored files include `data/nomad.db`, `config/app-key`, `config/storage-locations.json`, `runtime.env` and `RESTORE_METADATA.json`. Use the existing immutable verified release and supervisor or a fresh installer in another isolated root. Preserve the original synthetic source.
5. Reconnect the synthetic content fixture through the isolated storage settings, verify its checksum and access, and verify HTTP 200 and loopback-only listeners. Test the managed Redis startup. For Kolibri, install the pinned wheel into the isolated runtime using the helper below, validate the exact version and patch, then use an independently created synthetic Kolibri database and supported `dbbackup`/`dbrestore` under the approved recovery scope. Do not use the production dump in this exercise. Verify one managed restart and stop the isolated services. Record timings, checksums and storage. Retain evidence and request approval before cleanup.

The full physical exercise remains unexecuted. If fresh schema differs or a dependency fails, stop without changing production. The prior physical recovery evidence covers synthetic OFFGRID and Kolibri on earlier runtimes.

## Optional services

The Termux repository supplies Redis and a Kiwix 4.0.0 candidate. Verify Kiwix's `kiwix-serve` and `kiwix-manage` and catalog behavior with an independently authorized synthetic ZIM before treating it as equivalent to the previously tested 3.8.2. Redis is clean-initialized only when the backup attests all managed queues empty. Never replay stale AOF jobs or locks.

The Kolibri wheel is the pinned static 0.20.0b1 release. Its vendored dependencies and Termux native Python packages still require physical compatibility verification. On a new marked isolated runtime, the helper uses only local wheels and applies the pinned OFFGRID patch. It leaves Kolibri disabled and never restores a database.

```sh
bash "$KIT/install/install_offgrid_recovery_kolibri.sh" --check "$KIT/dist/6d-recovery/services/kolibri-0.20.0b1-py3-none-any.whl" "$NEW"
# Only after approval of the isolated installation
bash "$KIT/install/install_offgrid_recovery_kolibri.sh" --install-isolated "$KIT/dist/6d-recovery/services/kolibri-0.20.0b1-py3-none-any.whl" "$NEW"
```

Use OFFGRID Settings' verified archive import for CyberChef 11.7.0 and EmulatorJS 4.2.3. Their pinned ZIP and 7z files are in `dist/6d-recovery/services`. The application already contains Copyparty 1.20.29, the Bergamot translation engine assets and the OFFGRID integration resources. Install translation from bundled assets into a newly authorized isolated location. Language packs remain external content.

The rebuilt llama.cpp server is source-pinned and uses KleidiAI. Its binary hash differs from the previously physically verified production binary. Verify and, with separate approval, stage it into a marked isolated runtime using `python "$KIT/install/offgrid_recovery_ai.py" "$KIT/dist/6d-recovery/services/llama-v1.2.0-recovery-arm64.tar.gz" --install-isolated "$NEW"`. It is a new recovery candidate and has not been physically validated. The default command only verifies the archive. Models and embeddings remain external.

## Production state and content

The existing encrypted archive includes a consistent SQLite snapshot, paired APP_KEY, environment, authentication and storage registry, plus staged service state as recorded in the authenticated manifest. The Kolibri dump requires exact-version, same-device identity verification and manual `dbrestore`; an independently established identity is mandatory. Copyparty configuration stages inactive. A missing identity blocks restoration. The [coverage matrix](OFFGRID_BACKUP_COVERAGE_MATRIX.md) describes the limitations.

External references do not contain books, maps, ROMs, ZIMs, GGUFs, translation packs, Kolibri content, Plex media or shared files. Protect unique content independently and reconnect only verified original locations through supported settings. Missing media must remain unavailable. For a real recovery, verify the archive against its trusted checksum, authenticate it, review service profiles and use the read-only plan before requesting restoration approval. Never copy old absolute environment paths into a new active runtime without review.
