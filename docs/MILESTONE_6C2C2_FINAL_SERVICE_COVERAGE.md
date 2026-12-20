# Milestone 6C.2C.2 — Final Service Coverage and Recovery Readiness

**Result: CONDITIONAL PASS — approved synthetic fixture cleanup completed; Redis clean-reinitialization and Copyparty configuration coverage are implemented and verified. Production backup is not created or authorized by this milestone.**

**Starting checkpoint:** `77dfeed24c40ab0a5932026d7d1ab55f9740da44`
**Production OFFGRID:** `a35452f499538117374483e21d0d40764a9324a6`
**Kolibri:** 0.20.0-beta1
**Qdrant:** not installed/applicable on this native Termux deployment.

## Approved cleanup

The exact 21 private synthetic directories from the 6C.2C.1 inventory were checked against their real paths, isolated-drill ownership, absence of active process/dependency references, and the retained encrypted bundle/evidence. All 21 passed and were removed. No other directory was removed. The encrypted microSD `.ogb` remained byte-for-byte unchanged (SHA-256 `cedf8ca4afdf1a540a3f14a5881592dd36dc1a5143e6721c8e6413596993e5ae`); the cleanup preflight and core-drill evidence remain in Downloads.

Exact paths:

- `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796335647-e60ebd7a`
- `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796362906-42de8047`
- `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796392204-f7607ec7`
- `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796419559-a8793bc9`
- `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-source-1797796447684-792a7e46`
- `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-scratch-1797796419559-a8793bc9`
- `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-scratch-1797796447684-792a7e46`
- `/data/data/com.termux/files/home/offgrid-5j4a-isolated-f41bb00/tmp/6c2c1-recovery-tool`
- `/data/data/com.termux/files/home/offgrid-6c2c1-restores-1797796419559-a8793bc9`
- `/data/data/com.termux/files/home/offgrid-6c2c1-restores-1797796447684-792a7e46`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-probe`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-probe2`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-probe3`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-restore-probe`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-restore-probe-2`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-restore-probe-3`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-restore-probe-4`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-restore-probe-5`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-restore-probe-6`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-restore-probe-7`
- `/data/data/com.termux/files/home/offgrid-6c2c1-kolibri-restore-probe-8`

The recorded allocated directory sizes total **11,821 KiB (11.54 MiB)**. Moto shared-storage availability was 14,229,116 KiB immediately before cleanup and 14,241,660 KiB after all 21 removals, a measured increase of 12,544 KiB. Small variation between `du` allocation and `df` delta is expected from filesystem accounting and concurrent system activity. The separate 512 KiB microSD test-bundle directory was explicitly excluded from cleanup.

## Redis findings and recovery behavior

Read-only inspection of production Redis 8.12.1 found AOF enabled (`appendfsync everysec`), a 7,377,682-byte AOF, and five queue metadata/event keys across `downloads` and `model-downloads`. The six managed BullMQ queues had zero waiting, active, delayed, paused, failed, completed, waiting-children, prioritized, and repeat jobs. No pending job payloads, active locks, or cancel-signal keys were observed. OFFGRID sessions use the file session store, not Redis. Redis Pub/Sub is used for transient Transmit notifications. Application records are canonical in SQLite; BullMQ job state represents in-flight operational work and cannot be discarded while jobs remain.

The recovery design does not copy or replay a live AOF/RDB. `service-state-adapters.mjs` now accepts a Redis completion attestation only if all six named queues and all nine job states are explicitly present and zero, app and workers are stopped, cancel-signal count is zero, and no key remains unclassified. A restored installation creates a new Redis database with persistence enabled, lets BullMQ recreate queue metadata, then starts the application and workers. This avoids stale-job replay/duplicate side effects. If any job, failed item, signal, unknown key, or non-quiesced producer exists, capture fails closed; the operator must resolve/drain it through supported controls and capture again. A live AOF remains outside the backup.

Physical isolated rehearsal used a new loopback Redis on port 16401 with persistence disabled, separate from production ports 6379 and 16379. Through the installed Termux BullMQ package, all six queue counts began at zero; a synthetic pending download job registered as waiting; removing that fixture returned every state in all queues to zero. BullMQ recreated expected queue metadata; no worker ran and production Redis was not contacted. The fixture process stopped. Production Redis and its AOF were read only and unchanged.

## Copyparty findings and recovery behavior

The production Copyparty 1.20.29 service reads its effective settings from `$NOMAD_HOME/config/file-sharing.json`. This 88-byte file is mode `0600`, SHA-256 `3042952a00e4d1be8eee443b529ae55b29d1aef410ff54ba095a9aafd37fca3c`, and contains only `enabled` and `storagePath`. The setting is independently maintained by OFFGRID's service manager and is not derivable from SQLite alone. The selected directory existed and was readable/writable at inspection; its value is not reproduced in this report. Storage-category assignments are separately persisted in `config/storage-locations.json` (6,086 bytes; ten assignments) and paired core state. The service validates the selected directory against broad-root/private-runtime restrictions, binds its native listener to loopback, and builds additional volume arguments from the storage-location snapshot. Share contents remain external user data.

The encrypted backup adapter now captures exactly one private `file-sharing.json` component under `services/copyparty/file-sharing-config/`. It rejects symlinks, files outside the capture root, non-private modes, extra/credential keys, malformed JSON, relative or broad/private storage paths, missing required share-root references, duplicate components, and wrong-version restore profiles. Installed services whose mutable state is explicitly in paired SQLite/config (Kiwix, Maps, CyberChef, AI, EmulatorJS, Translation, Books, Notes, File Manager, and OFFGRID Plex integration) are now classified as covered by core state rather than metadata-only. The restore engine stages it at `recovered-services/copyparty/config/file-sharing.json` with mode `0600`, inactive; it never starts Copyparty. The selected share root must be included as an external reference and must reconnect to the same authorized location. The storage registry is included once in paired OFFGRID state. No production Copyparty config was copied into a backup or changed.

## Backup coverage and exclusions

| State | Treatment for an approved future capture |
|---|---|
| OFFGRID database, identity, runtime selector, auth config, storage registry | Core encrypted bundle; exact existing files and effective APP_KEY/environment pair, no replacement key. |
| Copyparty | Version-pinned encrypted config component plus explicit external reference to the selected share root; inactive on restore. |
| Redis | No AOF/RDB payload; zero-state quiescence attestation only, then clean Redis initialization on recovery. Pending jobs make this gate fail. |
| Kolibri | Same-version native `manage dbbackup` while managed-stopped, `.ogb` package of the dump and selected `options.ini`/secret config, inactive staging; same-device identity retained. Physical synthetic `dbbackup`/`dbrestore` passed in 6C.2C.1; production capture remains untested. |
| Qdrant | Not installed/applicable; no Qdrant payload or new install. |
| External content | Storage assignments and references preserved; no copied books, maps, ZIMs, ROMs, models, Plex media, or educational content. Availability/checksums are verified in place where practical. |
| Redis sessions/locks/cache and generated queue metadata | No active app sessions in Redis; file sessions belong to paired core config. Locks/cache are not restored. Queue definitions/metadata are reconstructed by BullMQ. |

The currently recorded production sizes are: OFFGRID DB 47,775,744 bytes; app-key 65 bytes; persistent `$HOME/.nomad_env` 54 bytes; admin config 332 bytes; storage registry 6,086 bytes; Copyparty config 88 bytes; Kolibri `db.sqlite3` 14,376,960 bytes, plus several small SQLite side databases/WALs. The synthetic Kolibri dump previously measured 118,437 bytes and is not representative of production. A conservative initial planning envelope is **100 MiB encrypted backup on microSD**, **512 MiB private internal peak scratch** (includes SQLite snapshot, Kolibri dump staging and multi-pass authenticated archive verification), and **100 MiB for the separately verified Mac encrypted-vault copy**. These are planning allowances, not a production measurement; 6C.2D must run the CLI `estimate`, inspect Kolibri dump size, and recheck free space before capture. Production backup destination: Termux-owned microSD path under `/storage/FF72-BBDE/Android/data/com.termux/files/offgrid-production-backups/`; secondary copy is the encrypted Mac vault at `/Volumes/OFFGRID Archive/Operation OFFGRID/` after mount/encryption/writeability checks. Do not write sensitive bytes to the unencrypted HDD filesystem.

## 6C.2D proposed authorized procedure (not executed)

1. Obtain separate explicit production-backup authorization and confirm a current maintenance window. Recheck `$HOME/.nomad_env` selects `$HOME/nomad-m2b`, exact source/runtime/DB/config/Kolibri roots, Wi-Fi and health; verify SQLite integrity, migration ledger and current release/recovery artifacts. Check Mac, internal, microSD and encrypted vault free space and the measured peak estimate.
2. Check Kopyparty config and storage registry through the OFFGRID service manager; record modes, hashes, selected-root accessibility and external assignments without logging credential values. Prepare private mode-0600 service descriptor/profile files. Include app-key, `$HOME/.nomad_env` as `state-file-external`, storage registry, auth config, Copyparty service descriptor and explicit external content references.
3. Through OFFGRID managed controls, stop application producers and workers; leave Redis running. Read all six queue states and cancel signals after quiescence. If any state is nonzero or unknown, do not create a complete backup. Do not flush Redis. Capture the zero-state attestation only when the strict adapter accepts it.
4. Stop Kolibri through its managed control, confirm it is stopped, run the pinned venv's supported `manage dbbackup` to a private capture directory, include only the version-pinned dump plus necessary `options.ini` and `secretkey.txt`, hash them, and include the same-device identity fingerprint. Keep external channel content at its existing path. On completion, restart Kolibri using its managed control.
5. Run `estimate` and require enough free space on each filesystem for its reported archive and private-temporary needs plus the approved reserve. Create the AES-GCM `.ogb` directly under the Termux-owned microSD directory, then run `verify` and read back SHA-256 from the final destination. Never put a passphrase on a command line or in output.
6. Copy the encrypted archive (not plaintext staging) to the mounted encrypted Mac vault; verify source and destination SHA-256 and archive verification. Retain the microSD copy and prior recovery evidence.
7. Recreate clean Redis only during an explicitly authorized recovery, not backup. Start OFFGRID app and workers after backup, confirm health and production DB integrity, then confirm Kolibri, Copyparty, gateways and original network/service state. Do not restore or activate any bundle in 6C.2D.
8. Record archive hashes, versions, queue attestation, restore prerequisites, storage before/peak/after and service results. Keep all existing recovery artifacts. A nonzero queue, failed Kolibri stop/dump, unavailable share root, insufficient storage, or failed integrity/hash check aborts capture; retain existing production and recovery state.

No production backup, service restart, migration, or configuration change was performed in 6C.2C.2. Production health returned HTTP 200 after the isolated exercise. The previous production SQLite integrity/ledger and Kolibri isolated restoration evidence are reused; no production user content was opened or changed.

## Storage closeout

| Volume | Before approved fixture removal | Immediately after removal | Final observed |
|---|---:|---:|---:|
| Mac internal volume | 15,268,472 KiB available (14.56 GiB) at start of this milestone's repository work | — | 15,186,064 KiB (14.48 GiB) |
| Moto shared/internal | 14,229,116 KiB (13.57 GiB) | 14,241,660 KiB (13.59 GiB) | 14,232,980 KiB (13.58 GiB) |
| Moto microSD | 53,782,400 KiB (51.29 GiB) | unchanged | 53,782,400 KiB (51.29 GiB) |

The Moto remains below the 20 GiB warning threshold and above the 10 GiB large-operation floor. The 21 approved directories released 11,821 KiB; availability was 8,680 KiB lower at final observation than immediately after cleanup as test output, diagnostic work and system activity accrued. The isolated test used a small Termux test directory and diagnostic outputs in Downloads; they are retained because cleanup authorization was limited to the 21 approved fixture directories. The microSD encrypted bundle and required evidence are retained. Mac free space decreased by 82,408 KiB during this milestone; no large build/download was run, and the change is not attributed to OFFGRID. No task-created test result bundle, build tree or package was generated on Mac.

## Focused verification and recommendation

The two focused backup/restore suites passed **27/27** after adding encrypted Copyparty capture/restore and strict Redis empty-queue validation. Tests verify package integrity, privacy, version gating, rejected invalid configs/nonzero queue states, inactive Copyparty staging, clean Redis reinitialization metadata, and no Redis files in the restored bundle. Physical isolated Redis/BullMQ exercise passed; production health remained HTTP 200. Existing 6C.2C.1 physical core and Kolibri synthetic recovery results are reused; no full drill repeated. No typecheck/build or unrelated tests ran.

**Acceptance: CONDITIONAL PASS.** Redis and Copyparty coverage gaps are resolved for the backup design and focused fixture implementation. Production backup readiness is suitable for a separately authorized 6C.2D capture, conditional on its fresh preflight, queue-empty attestation, managed Kolibri quiescence/dump, actual CLI estimate, available space and encrypted-vault validation. Production backup is not created. Do not proceed to 6C.2D without explicit authorization.
