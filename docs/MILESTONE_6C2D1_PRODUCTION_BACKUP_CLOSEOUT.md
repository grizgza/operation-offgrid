# 6C.2D.1 — Production Backup Verification and Closeout

**Status: CONDITIONAL PASS for archive creation, authenticated verification, read-only restore planning and shared microSD copy; the second encrypted-vault copy remains pending.** No service was restarted during this closeout.

## Archive and copies

- Backup ID: `6407349042dbf853bea0139dac117431`.
- Size: `56,915,659` bytes.
- SHA-256: `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`.
- Original preserved at `/data/data/com.termux/files/home/storage/external-1/Android/data/com.termux/files/offgrid-production-backups/offgrid-state-6407349042dbf853bea0139dac117431.ogb`.
- Verified shared microSD copy at `/storage/FF72-BBDE/OFFGRID-Backups/offgrid-state-6407349042dbf853bea0139dac117431.ogb`.
- Both files measured 56,915,659 bytes and produced the exact expected SHA-256. The actual microSD mount is `/storage/FF72-BBDE`; the Termux `external-1` alias resolves only to its app-specific `Android/data/com.termux/files` subtree. A write probe to the ordinary shared directory succeeded. The original archive was not overwritten or removed.
- The 5TB HDD and encrypted vault were unavailable. No fallback destination was used. The external vault copy remains pending.

## Authenticated verification

The CLI's independent `summary` verification authenticated/decrypted the archive and reported `databaseIntegrity: ok`, migration ledger count `33`, `fileCount: 9`, paired configuration verification true, and the expected archive SHA-256. The creation command exited `0`; there were no `.partial` archives or private backup temporary directories after completion.

The archive's recorded `completeness` is **partial**, not a cryptographic or database-integrity failure. The ten core-covered services (Kiwix, Maps, CyberChef, Native AI, EmulatorJS, Translation, Books, Notes, File Manager and OFFGRID Plex integration) are marked `unsupported` because the capture-time inventory omitted their installed-state entries. Their documented mutable settings/metadata are in paired core database/configuration, while their external content and reproducible binaries remain outside the bundle. Qdrant is `not-installed`; Redis and Copyparty are `complete`; Kolibri is `staged`. The manifest was not modified to change these labels. Full detail is in the [coverage matrix](OFFGRID_BACKUP_COVERAGE_MATRIX.md).

## Kolibri and recovery coverage

The encrypted archive contains the Kolibri 0.20.0-beta1 production `manage dbbackup` dump and selected configuration plus same-device identity metadata. The dump was captured after managed Kolibri stop; the existing microSD content root is referenced, not copied. The earlier 6C.2C.1 drill verified the version-pinned recovery procedure against synthetic data. It is not evidence that this production dump has been restored. The captured inputs are sufficient to stage the previously verified same-device procedure, subject to exact-version profile matching and the original content root remaining available.

The first read-only restore-plan attempt rejected a profile missing the exact Copyparty version. A follow-up verified both installed and source Copyparty artifact fingerprints against the pinned v1.20.29 checksum and used a private planning-only profile. The corrected plan returned `restore-plan-ready`: Android ARM64, Node major 24, native ABI 137, revision `a35452f499538117374483e21d0d40764a9324a6`, database `user_version` 0, and the exact 33-row migration-ledger digest all matched. It verified 56,887,726 expanded bytes, 57,149,870 staging bytes, and 57,046,528 temporary bytes against about 15.12 GiB available on each target/temp filesystem. The target was not created; no restore was performed.

All five external references were reported available at planning time: three registered storage locations, `kolibri-content-root`, and `copyparty-share-root`. They remain references only and are not included in the archive. Kolibri is same-device staged/inactive with required `database-dump` and `options` components; Copyparty is staged/inactive with `file-sharing-config`; Redis is `clean-reinitialize` from the empty-queue attestation. This plan validates compatibility and archive integrity, not production service activation or restoration.

No replacement backup is necessary to preserve the verified core/adapter snapshot, and none was created. This archive does not include external content or executable runtimes and is not a full-device backup.

## Production health and storage

Post-backup, read-only checks showed OFFGRID `/api/health` HTTP 200, Kolibri's native local endpoint HTTP 302, and the Kolibri process running. The unauthenticated LAN gateway returned 403, which is its existing authorization boundary, not a failed native-service check. No service restart, migration, restoration or configuration change occurred.

| Storage | Before / prior baseline | Latest observed | Notes |
|---|---:|---:|---|
| Mac internal volume | 17 GiB free at one preflight reading | 44 GiB free | Readings varied from 13 to 44 GiB during the work; this is not attributed to the backup. No large build or archive was stored on the Mac. |
| Moto shared/internal | 14.88 GiB | 15.22 GiB | Available-space readings fluctuated; no production data was cleaned. |
| Moto microSD | 51.29 GiB | 51.18 GiB | The verified second copy is 56,915,659 bytes (about 54.3 MiB). Filesystem free-space delta was larger; remaining variation is unattributed. |

After verification, ten task-created helper artifacts (temporary shared-storage scripts/modules and the private planning helper/profile) were removed following exact-path and checksum/type checks. Sanitized result outputs, the original archive and its verified shared copy remain. No production data, user content, recovery artifact or archive was removed.

## External-vault copy when available

1. Confirm `/Volumes/5TB HDD` is the mounted physical HFS+ drive, the existing sparsebundle is present, `/Volumes/OFFGRID Archive` is mounted as encrypted APFS, and `hdiutil info`, `mount`, and `df` confirm the expected writable vault.
2. Copy only the encrypted shared microSD archive to `/Volumes/OFFGRID Archive/Operation OFFGRID/` using the same filename. Do not write to an unmounted `/Volumes/OFFGRID Archive` path or the unencrypted HFS+ root.
3. Compare source and vault-copy sizes (`56,915,659` bytes), run SHA-256 on both, require the exact digest above, and retain both copies. Do not delete the microSD copy.

**Remaining gate:** copy and hash-verify the second encrypted vault copy once the 5TB drive is available. No production restore, migration, rollback, service restart, further cleanup or follow-on milestone is authorized.

## 6C.2D.2 — Final recovery coverage review

**Disposition: the existing archive is sufficient for captured OFFGRID core state and contains the inputs for the previously verified same-version Kolibri recovery procedure, but it is not a full-device/content backup. No replacement production backup is required for those captured state inputs.**

The archive remains recorded as `partial`. The exact causes are the ten `unsupported` services whose capture inventory omitted installed-state entries, plus Kolibri's `staged` status because the generic restore engine does not execute Kolibri `dbrestore` or activate the service. Those are manifest/classification and automation limitations; they are not evidence that the corresponding core settings or Kolibri database dump are absent. Redis is `complete` for its captured empty-queue clean-reinitialization path, and Copyparty is `complete` for its encrypted exact-version configuration. Qdrant is `not-installed` and is not a gap. Details by service, including excluded state and whether it may be unique, are in the [coverage matrix](OFFGRID_BACKUP_COVERAGE_MATRIX.md).

The production Kolibri dump, selected configuration and same-device identity metadata are present. The successful 6C.2C.1 procedure verified same-version native backup/restore commands with synthetic data; this archive therefore supplies the analogous procedure inputs. It does not prove restoration of this particular production dump or restoration of the external educational content root. A production restore/activation remains unperformed and separately authorized. The read-only plan's `restore-plan-ready` means compatibility and archive planning passed; it is not a restore result.

External storage is deliberately not copied into the archive. The recorded roots cover three registered OFFGRID storage locations, Kolibri content and Copyparty shares. These locations were reported available at plan time, but their contents are not protected by this archive. Books, models, maps, ZIMs, ROMs, media, share files and educational assets may be unique; no evidence found here establishes that any are missing from the running system. For a migration that could modify/delete an external root, **production migration readiness is conditional** until that root's content is independently protected and the migration-specific recovery procedure is validated. For a state-only migration that leaves all external roots intact, this archive is a usable paired core/service-state recovery source, subject to the untested production-data Kolibri restore caveat.

The 5TB HDD/vault copy remains pending. When the drive is available, follow the three-step guarded procedure above: verify the physical HFS+ HDD and encrypted writable APFS vault, copy the already verified shared microSD archive into the mounted vault, then compare size `56,915,659` bytes and SHA-256 `80df5deaffd0dc564efcf0f4e6f8c175e61436b2d023fa3cad94f6f069c43c9a`. Preserve both microSD copies. The vault copy affects off-device durability, not the manifest classification.

**Recommended next action:** retain this archive; do not recreate it. When the HDD returns, make and verify the encrypted vault copy. Before any migration that touches content roots, establish separate backups for those roots and a migration-specific restore/rollback plan. Do not proceed automatically to 6B.5B.

**Storage for this documentation milestone:** Mac root volume was 43 GiB free at review start and 42 GiB at closeout; the small documentation changes account for no measurable whole-GiB difference. No build, package, or download was run. Moto was not accessed as requested; the prior recorded readings remain 15.22 GiB internal and 51.18 GiB microSD, not remeasured here. No artifacts were deleted or relocated.
