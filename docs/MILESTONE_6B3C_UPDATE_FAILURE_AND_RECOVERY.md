# Milestone 6B.3C — Isolated Update Failure and Paired Recovery Verification

## Result

**PARTIAL; physical interruption correction verified; paired restoration paused for renewed approval.** The 24/24 focused host tests are reused, the Moto baseline is verified, and the actual isolated Termux runtime passed post-extraction failure and post-start interruption checks. The corrected managed stop hook stopped only the isolated service. A final pre-restore check found that the live isolated SQLite file's raw SHA-256 differs from the approved checkpoint, although full logical row contents, schema, ledger, configuration, key source, and all synthetic fixture checksums match. Following the owner's explicit condition, no restore was run pending renewed approval. Production update remains **NO-GO**. Production files, services, database, configuration, content, and release pointers were not changed.

The owner’s instructions require explicit approval before restoring or rolling back even the isolated Android runtime. This report therefore does not claim physical restoration acceptance and does not run the `recover` command against the Moto.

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

## Recovery inputs and procedure

The host fixture checks validated the checkpoint database hash, size, SQLite integrity and schema; config hashes; key-source equality without emitting the value; previous-release existence; and the transaction’s failed phase. Recovery is paired: use the exact transaction’s final checkpoint, restore only its enumerated config files and database, then select its previous release. Verify integrity, ledger/schema, config/key equality, representative synthetic records, health, completed recovery journal and released lock. If a migration began, code-only rollback is unsafe. Writes made after the checkpoint could be lost.

The exact isolated restore command prepared in the previous approval request remains:

```sh
python3 /data/data/com.termux/files/home/offgrid-update-6b3a-20261218-a12f-5c7d4e/update/offgrid_update_prototype_6b3c.py recover --android-test-only --runtime /data/data/com.termux/files/home/offgrid-update-6b3a-20261218-a12f-5c7d4e --runtime-id 6b3a-20261218-a12f-5c7d4e --update-id 8889c2ff-9d2b-4228-ab48-ec0e19a7fde3 --confirm-restore 'RESTORE 8889c2ff-9d2b-4228-ab48-ec0e19a7fde3'
```

It verifies the transaction checkpoint, stops only this isolated supervisor, restores the 294,912-byte database and the enumerated `config/runtime.env`, switches the active pointer to `releases/6b3b-test-a9c10d2`, then starts and health-checks the isolated service and marks only this transaction `recovered`. The command remains **unrun**. The owner required renewed approval if any precondition changed; read-only revalidation found a raw file-hash difference, so execution is paused pending renewed approval. Production `$HOME/nomad-m2b`, Kolibri, all user content, other runtimes and their services remain excluded.

### Approval-boundary revalidation

The runtime ID, root, transaction `8889c2ff-9d2b-4228-ab48-ec0e19a7fde3`, `recovery-required` phase, current candidate pointer, previous release, and checkpoint path still match the approval. The checkpoint itself still verifies at 294,912 bytes with its recorded SHA-256 `4bfc41046fc57660b2d36bcc947edb6588d37f6fba2b803ffda9627e943f016d`.

However, the current live DB file is also 294,912 bytes but has SHA-256 `93884b30548754275d376572f5f628317ab8e27601051c52a4d42c1287420a70`. This differs from the checkpoint file hash. Read-only SQLite comparison found identical full row content for every table, identical 28-table schema, `user_version=0`, the same 33-row migration ledger, and `integrity_check=ok`; both report WAL journal mode. The exact reason for the physical database-file layout difference is not established. The enumerated `config/runtime.env` (1,303 bytes, mode 0600) and APP_KEY source match the checkpoint without exposing values. All eight recorded synthetic fixture checksums match. Isolated health remains stopped; production remains HTTP 200 with DB integrity `ok`.

At this revalidation, Moto free storage was 22,138,732,544 bytes (20.62 GiB), Mac free storage was 23 GiB. Estimated restore peak is about 17.4 MB (twice the 294,912-byte database size, 1,303-byte config, and a 16 MiB safety allowance), with over 1 GiB required headroom available. Storage is not the blocker; the raw database hash discrepancy is why the restoration did not proceed. Since the approval explicitly required stopping if a precondition changed, ask the owner to reaffirm this exact restore after reviewing the difference.

## Production preservation

The current Termux baseline confirms production health HTTP 200 and SQLite integrity `ok` read-only. The physical rehearsal does not invoke production service commands or write under `$HOME/nomad-m2b`; production remains recorded at revision `a35452f499538117374483e21d0d40764a9324a6`. Kolibri and production remain outside the isolated runtime. No production deployment is authorized by 6B.3C.

## Remaining acceptance gaps

- Physical baseline, interrupted-preparation test and interrupted-start correction are verified on actual Termux.
- The startup interruption deliberately leaves the isolated runtime in `recovery-required`; the prototype must not be used for a production update.
- Paired restoration of the Android isolated runtime is **paused for renewed approval** due to the live DB/checkpoint raw-hash mismatch above. No production migration/adapter, real source-code update, real OFFGRID migration, signing trust policy, or broad service compatibility is proven here.

Production update remains **NO-GO**. Milestone closeout is waiting only at the owner-approved isolated restore gate.

## Storage and cleanup

Mac free space decreased from 24 GiB before the milestone work to 23 GiB after local documentation/helper staging. The Moto runner measured 24,273,858,560 bytes free before packaging and 22,138,798,080 bytes after the rehearsal (2,135,060,480 bytes / 1.99 GiB consumed); latest revalidation reported 22,138,732,544 bytes (20.62 GiB). This remains above the 20-GiB warning threshold; avoid large installations or downloads. The 151,721,403-byte signed package, extracted stage/candidate, checkpoint, transaction records, updater copy, and Downloads helpers/captures are retained. The packager's private temporary directory self-cleaned. The 24-test suite removed its temporary directories and fixture processes; two task-created Python bytecode files (about 65 KiB) were removed. No production, user content, removable-storage content or existing recovery artifact was deleted. Termux-private and removable-volume totals remain unmeasured.
