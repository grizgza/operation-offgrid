# Milestone 6B.3C — Isolated Update Failure and Paired Recovery Verification

## Result

**PARTIAL; physical paired restoration is held at the explicit approval gate.** Focused failure handling and recovery-state behavior passed in disposable host fixtures. The retained Moto runtime and its paired checkpoint remain untouched by this milestone so far. Production update remains **NO-GO**. No production files, services, database, configuration, content, or release pointers were changed.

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

At the beginning of this milestone, Mac free space was 24 GiB and Moto shared storage was 23 GiB. `adb shell run-as com.termux id` returned `run-as: package not debuggable: com.termux`, so ADB shell cannot inspect the private Termux home. Termux's declared `RUN_COMMAND` service is installed, but Android returned `Requires permission com.termux.permission.RUN_COMMAND`; that permission was not granted. A small safe capture helper is available at `scripts/termux_6b3c_readonly_baseline.sh` and has been copied to Moto Downloads. It checks the marked runtime, pointer, transaction, previous release, paired checkpoint, database, configuration/key equality without revealing values, and production health/integrity. Run it in foreground Termux with `bash ~/storage/downloads/termux_6b3c_readonly_baseline.sh`; its output is `~/storage/downloads/offgrid-6b3c-baseline.txt`. **Current physical revalidation is pending that read-only capture.**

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

## Recovery inputs and procedure

The host fixture checks validated the checkpoint database hash, size, SQLite integrity and schema; config hashes; key-source equality without emitting the value; previous-release existence; and the transaction’s failed phase. Recovery is paired: use the exact transaction’s final checkpoint, restore only its enumerated config files and database, then select its previous release. Verify integrity, ledger/schema, config/key equality, representative synthetic records, health, completed recovery journal and released lock. If a migration began, code-only rollback is unsafe. Writes made after the checkpoint could be lost.

No recovery operation was run against the Moto. Before that operation, the user must approve the exact isolated target, failed transaction, current release/database phase, proposed previous release and checkpoint, expected changes/data loss, and confirmation that production/Kolibri are excluded. The currently recorded Android transaction is already `complete` from 6B.3B; a recovery scenario needs a new isolated failed transaction. It must not repurpose or mutate that completed acceptance record. A safe physical restore rehearsal therefore requires a separately identified cloned test runtime or explicit approval for a new failure transaction and the exact paired restore, after a current read-only baseline is captured.

## Production preservation

No production command, service restart, migration, release switch, credential operation, or database write was run. The latest prior read-only evidence recorded health HTTP 200 and SQLite integrity `ok` at production revision `a35452f499538117374483e21d0d40764a9324a6`. This milestone did not independently recheck those endpoints because Termux’s private runtime is not readable through ADB shell. Production remains recorded at `a35452f`; no change is authorized by 6B.3C.

## Remaining acceptance gaps

- Current physical verification of the 6B.3B runtime identity, active/previous releases, transaction records, APP_KEY/config comparison, DB/ledger and checkpoint is pending foreground Termux access.
- No pre-activation failure injection has yet been run on Android; the new deterministic injection suite ran in disposable Mac fixtures.
- No migration or interrupted activation has run on the Moto. The existing Android acceptance runtime must not be left in a failure phase without a separately approved paired restore.
- Paired restoration of the Android isolated runtime is **not authorized yet**. No production migration/adapter, real source-code update, real OFFGRID migration, signing trust policy, or broad service compatibility is proven here.

The next action is to capture the read-only Moto baseline. If the owner wants physical restore evidence, prepare a distinct test runtime and request approval for that exact target and paired restore before executing it. Production update remains **NO-GO**.

## Storage and cleanup

Mac free space was 24 GiB before and after local fixture work. Moto shared storage was 23 GiB before and after the helper transfer. The helper is 5,212 bytes and remains in Downloads because this milestone prohibits destructive cleanup. The 24-test suite removed its temporary directories and fixture processes; two task-created Python bytecode files (about 65 KiB) were removed. No Android runtime, archive, checkpoint, production content, removable-storage content, or user file was deleted. Termux-private and removable-volume sizes remain unmeasured pending foreground access. Device acceptance output, if captured, is also retained pending closeout.
