# Milestone 6B.3C — Isolated Update Failure and Paired Recovery Verification

## Result

**PASS for the isolated Android failure and paired-recovery rehearsal; production update remains NO-GO.** The 24/24 focused host tests are reused. On the exact marked Termux test runtime, the interruption correction stopped the isolated service, and the user-authorized paired restore returned it to its previous release. SQLite integrity, full logical database contents, schema, migration ledger, configuration and effective APP_KEY, eight synthetic fixture checksums, isolated health, managed restart, transaction state, and lock release all passed. Production remained read-only and healthy. No production or Kolibri action occurred.

## Starting evidence and target

The last verified Android target is the marked test runtime from 6B.3B:

| Item | Recorded value |
|---|---|
| Isolated root | `$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e` |
| Runtime ID | `6b3a-20261218-a12f-5c7d4e` |
| Active test release | `6b3b-test-a9c10d2` |
| Previous release | `85f4c82d27f029b8990f8556a549f9def9fd72f2` |
| Completed transaction | `26a0ef2f-dd82-4ac8-944d-88ed58f57213` |
| Production revision in project records | `a35452f499538117374483e21d0d40764a9324a6` |

Milestone 6B.3B verified its complete transaction, DB integrity and migration ledger, effective-key/config source equality, paired final checkpoint integrity, previous-release retention, managed restart/stop, and no isolated process remaining. The rehearsal activated the same application payload with a new signed test identity; it was not a code transition or schema migration. These are prior recorded results, not a new 6B.3C physical readback.

At the beginning of this milestone, Mac free space was 24 GiB and Moto shared storage was 23 GiB. `adb shell run-as com.termux id` returned `run-as: package not debuggable: com.termux`, so ADB shell cannot inspect the private Termux home. Termux's declared `RUN_COMMAND` service is installed, but Android returned `Requires permission com.termux.permission.RUN_COMMAND`; that permission was not granted. The user ran `scripts/termux_6b3c_readonly_baseline.sh` in foreground Termux and its output was retrieved from `~/storage/downloads/offgrid-6b3c-baseline.txt`. It confirms runtime ID `6b3a-20261218-a12f-5c7d4e`, canonical root `$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e`, production targeting disabled, active release `6b3b-test-a9c10d2`, retained previous release, completed transaction `26a0ef2f-dd82-4ac8-944d-88ed58f57213`, cancelled transaction `7dc46e0d-731b-4b03-9e3e-07950f2752d4`, SQLite integrity `ok` (`user_version=0`, 33 ledger rows), and a verified paired checkpoint with matching config/key sources (values withheld). The isolated app was stopped/unavailable; production health was HTTP 200 and its DB integrity was `ok`. The captured text includes a harmless final `cat: input file is output file` after all checks had printed; the helper was corrected to avoid self-reading its redirected output. No recovery was performed.

## Disposable failure injection

The focused updater suite now passes **24/24** on the Mac in temporary fixture roots. It retains the prior 20-check evidence and adds deterministic, test-only phase injection. The injection option exists on fixture and positively marked Android test targets only; there is no production target mode. Temporary fixtures and loopback servers are stopped in a `finally` cleanup path. A failed assertion during development exposed one orphaned loopback fixture server; it was identified by its fixture working directory and port, stopped, and the test cleanup was hardened. Final verification found no listeners on the fixture ports.

| Scenario | Expected and observed result |
|---|---|
| Invalid signature, tampered payload, unsupported ABI/platform, unsafe member/revision, absent key, insufficient storage | Rejected before activation; active release, DB and configuration remain untouched. |
| Interrupted payload extraction, before checkpoint, and after checkpoint creation | Durable `failed-preparation` record; active pointer, DB and configuration unchanged; incomplete stage never becomes active. A completed preparation checkpoint remains available when interruption occurs after checkpoint creation. |
| Existing lock / second operation | Rejected as concurrent; after failed activation the lock can be acquired again, while the nonterminal transaction prevents a new prepare. |
| Live DB schema incompatible with runtime descriptor | Rejected before transaction creation or staging. |
| Synthetic migration SQL fails mid-transaction | `recovery-required`; SQLite integrity passes; schema and ledger remain at version 1 because the incomplete SQLite transaction rolls back; old release remains selected; paired final checkpoint and config remain intact; no automatic restore occurs. |
| Interruption after managed stop | `recovery-required`; previous release stays selected, DB remains at schema 1, and preparation checkpoint remains available. Service remains stopped. |
| Interruption after release pointer switch | `recovery-required`; pointer and migrated DB remain on the new side until an explicit paired recovery. Old release and pre-migration checkpoint remain. Service does not start. |
| Interruption after first start, before health verification | A defect was confirmed: the prototype previously left the switched service running while journal state was `recovery-required`. The correction now invokes only the isolated test runtime’s managed stop hook and journals `serviceStoppedAfterFailure`; it never changes the release pointer or restores DB/config. The test confirms health is unavailable after the injected interruption. |
| Failed post-migration health check | Existing fixture test verifies `recovery-required`; a separate explicit restore in an OS temporary fixture restores old code, schema, config/key source, and synthetic content. This is automated fixture recovery, not restoration of the Android runtime. |
| Previous release and checkpoint | Remain present and integrity-checked through injected failures. No automated rollback or Android restore is performed. |

The correction is in `install/offgrid_update_prototype.py`; regression coverage is in `scripts/test-offgrid-update-prototype.py`. The stop hook is used only after an activated test release cannot complete startup/health acceptance. If that stop fails, the transaction records the stop failure and remains `recovery-required`; the updater does not falsely report completion.

## Physical Android failure and interruption verification

The package builder initially rejected the active release's reserved `offgrid-build.json` marker. A read-only content fingerprint found one other difference between active and previous release trees: updater-owned `update-manifest.json`. Excluding these generated metadata files, the application payloads matched. The test package was built from the retained previous release; preparation writes the new transaction manifest. The first packaging attempts failed before creating an update transaction.

The corrected `scripts/termux_6b3c_failure_rehearsal.sh` ran in foreground Termux on Android ARM64. It used the isolated test signing key and a signed package of 151,721,403 bytes. Results:

| Physical case | Result |
|---|---|
| Interrupted preparation after extraction | **PASS.** Transaction `e45748a7-69d0-4301-a740-9bec3d2f2b44` is `failed-preparation`; the active pointer remained `releases/6b3b-test-a9c10d2`, and database/config/key sources matched their pretest fingerprints. |
| Interrupted activation after managed start | **PASS.** Transaction `8889c2ff-9d2b-4228-ab48-ec0e19a7fde3` is `recovery-required`; the active pointer is `releases/6b3c-test-interrupted-startup`, while the runtime descriptor remains at `6b3b-test-a9c10d2`. `serviceStoppedAfterFailure=true`; isolated port 18087 is unavailable, supervisor status is stopped, and no process remains with a working directory under the isolated root. |
| Paired checkpoint | **PASS.** Final checkpoint is `update/transactions/8889c2ff-9d2b-4228-ab48-ec0e19a7fde3/final-checkpoint`. Its SQLite file is 294,912 bytes, SHA-256 `4bfc41046fc57660b2d36bcc947edb6588d37f6fba2b803ffda9627e943f016d`, integrity `ok`, schema 0, and 33 migration-ledger rows. The only enumerated config file is `config/runtime.env`; its checkpoint hash verified. Live DB/config/key fingerprints still match the pretest state. |
| Production protection | **PASS, read-only.** Production remained HTTP 200 with SQLite integrity `ok`; no production lifecycle command ran. |

The signed package, interrupted extraction stage, candidate release, transaction records, updater copy, checkpoint and capture files remain retained. No cleanup or restore was performed.

## Approved paired recovery and physical verification

The owner renewed approval for the exact isolated recovery after accepting the raw SQLite-file hash difference. The target and transaction remained unchanged:

| Item | Verified value |
|---|---|
| Isolated runtime | `$HOME/offgrid-update-6b3a-20261218-a12f-5c7d4e` / `6b3a-20261218-a12f-5c7d4e` |
| Transaction | `8889c2ff-9d2b-4228-ab48-ec0e19a7fde3` |
| Recovered release | `releases/6b3b-test-a9c10d2` |
| Paired checkpoint | `update/transactions/8889c2ff-9d2b-4228-ab48-ec0e19a7fde3/final-checkpoint` |
| Checkpoint database | 294,912 bytes; SHA-256 `4bfc41046fc57660b2d36bcc947edb6588d37f6fba2b803ffda9627e943f016d` |
| Pre-restore evidence | `update/transactions/8889c2ff-9d2b-4228-ab48-ec0e19a7fde3/pre-restore-evidence/` (private mode 0700 directory; files mode 0600) |

Before restoration, the checkpoint manifest and DB checksum were revalidated. The live pre-restore DB and checkpoint had matching full logical row content; config and effective APP_KEY matched without exposing the value. The pre-restore DB, SQLite-consistent backup, sidecars when present, config, and a private integrity manifest were captured separately before invoking the single approved `recover` operation. The different raw DB hash remains unexplained; the user accepted it based on logical equivalence and integrity. No further hash-cause investigation was undertaken.

The recovery operation restored the paired database/configuration and switched only the marked isolated runtime to `6b3b-test-a9c10d2`. Its first helper stopped at an obsolete comparison against an earlier rehearsal baseline, after recovery had completed. No second restore was attempted. A separate focused verifier used the preserved pre-restore logical backup and the approved checkpoint as the comparison authorities.

| Acceptance check | Result |
|---|---|
| Active release and transaction | **PASS.** Descriptor and pointer select `releases/6b3b-test-a9c10d2`; transaction is `recovered` with timestamp recorded. |
| Database and migrations | **PASS.** `integrity_check=ok`, schema/user version 0, 33 migration rows; all table contents and row hashes match both pre-restore evidence and checkpoint. |
| Config and APP_KEY | **PASS.** Restored `config/runtime.env` matches checkpoint and pre-restore copy, mode 0600; effective APP_KEY source and running process match, value withheld. |
| Synthetic content | **PASS.** All eight recorded fixture checksums match. |
| Managed runtime | **PASS.** HTTP 200 after recovery and after one managed restart; one process with the expected APP_KEY; then stopped via isolated supervisor with no runtime process remaining. |
| Transaction and lock | **PASS.** Recovery phase remains recorded and the update lock could be acquired/released. |
| Production | **PASS, read-only.** Health HTTP 200 and SQLite integrity `ok` before and after; no production lifecycle or data-changing command was run. |

The exact command remains recorded in the approval trail; it is not repeated here because it has already run once. Production `$HOME/nomad-m2b`, Kolibri, user content, other runtimes and their services were excluded.

## Production preservation

The current Termux baseline confirms production health HTTP 200 and SQLite integrity `ok` read-only. The physical rehearsal does not invoke production service commands or write under `$HOME/nomad-m2b`; production remains recorded at revision `a35452f499538117374483e21d0d40764a9324a6`. Kolibri and production remain outside the isolated runtime. No production deployment is authorized by 6B.3C.

## Remaining acceptance gaps

- The isolated physical interruption and paired recovery rehearsal is complete. The raw database file hash discrepancy remains unexplained but did not correspond to a logical data, schema, ledger, or integrity difference; it was accepted by the owner for this exact isolated restore.
- The updater remains an isolated prototype. Production-layout adapter, a real application source transition and migration, signing trust policy, and broad service compatibility are not proven.

Milestone 6B.3C is **PASS for its isolated Android recovery scope** and ready for 6B.3D planning. Production update remains **NO-GO** pending separate production architecture, compatibility and deployment approval.

## Storage and cleanup

Mac free space was 23 GiB before and after restoration (current `df` reading: 23 GiB). Moto free space was 22,138,732,544 bytes (20.62 GiB) at the pre-restore revalidation and 22,137,892,864 bytes (20.62 GiB) after recovery, the single managed restart, and stop: a decrease of 839,680 bytes. It remains above the 20-GiB warning threshold. The restoration's estimated peak requirement was about 17.4 MB, well within available space. No cleanup was performed. The signed package, candidate and previous release, paired checkpoint, pre-restore evidence, transaction records, updater copy, verification output and staged Downloads helpers remain retained. No production files or user content were deleted or modified. Termux-private and removable-volume totals remain unmeasured.
