# APK.6C.3.R1 — Focused lifecycle investigation

**CONDITIONAL PASS for focused lifecycle and backup testing. Public distribution NO-GO pending remaining evidence.** Companion 1.0.15 (10016) and OFFGRID 1.0.7 remain installed. No artifacts were rebuilt or published.

## Original failure

The [previous report](APK_6C_3_ACCEPTANCE.md) recorded a Stop that displayed an unverified requested state. The later refresh reported Stopped with no managed processes or local health response. The original command output and exact probe values were not retained.

**Classification — unresolved intermittent failure.** The displayed generic message corresponds to the reconciliation failure branch. In the shipped code a Stopped classification requires an installed, idle probe and no health response. Reconciliation additionally requires verified control and the same non-null revision as before the operation. The original message is consistent with a successful Termux reply without a failure string, but does not establish the exact stdout or which predicate failed. Release logging did not retain the callback or probe fields. The evidence does not establish a shutdown execution defect, a delayed callback, or a specific timing cause.

## Focused physical results

Five Start/Stop cycles and three Restarts completed through the Companion. Each settled at the expected displayed status with HTTP 200 and one Redis plus two Node processes when running, or no matching server processes and no HTTP response when stopped. Restart changed the observed process identities. The Companion's normal completion messages were observed. Raw Termux callbacks were not independently captured.

| Operation | Observed completion |
| --- | --- |
| Start/Stop 1 | Running and Stopped observed; exact durations not captured |
| Start/Stop 2 | Start observed Running within 11 s; Stop 14.3 s |
| Start/Stop 3 | Start observed Running within 24 s; Stop 14.3 s |
| Start/Stop 4 | Start 21.5 s; Stop 14.2 s |
| Start/Stop 5 | Start 21.5 s; Stop 14.1 s |
| Restart 1–3 | 30.2 s, 30.4 s, 30.2 s |

Times are host-observed UI completion bounds, including sampling and confirmation overhead. A host observer initially excluded Redis because Android appends its address to the process name. Read-only resampling confirmed the expected process count; the parser was corrected without repeating a Start. Brief extra Node observations occurred during inspection, with no persistent extra processes in settled samples. This process-name sampling is not an exhaustive orphan audit.

## Backup and current state

The owner privately created a new encrypted backup on the existing microSD destination, authenticated and inspected it, and planned compatibility without restoring. Companion maintenance subsequently showed four archives, latest operation plan complete and last verification complete. The verification engine checks authentication, file hashes, snapshot SQLite integrity, migration metadata and paired configuration. The update transaction also completed its live database integrity checks. No passphrase was collected. A separate before/after comparison of every account and configuration value was not performed.

Command Center opened successfully. Final HTTP health was 200 and the server remains running. The installed managed revision was recognized by the Companion. This does not qualify a production restore.

## Remaining evidence

- The active installation intentionally blocks guided fresh setup. Its signed Companion cannot exercise the local fresh-installer picker on this Moto without changing the installation state. Prior isolated signed-APK policy and installer tests passed. Verify the actual picker on a separate compatible Android device or isolated Android environment before claiming physical acceptance.
- SSH2/SFTP host qualification passed in APK.6C.2. Native physical SSH2 execution was not independently verified in this run.
- If the lifecycle issue recurs, capture sanitized before/after revision, control verification, operation lock, phase, health, command exit and receipt classification. A narrowly scoped diagnostic addition could establish the failing predicate. No speculative timeout or identity-policy changes are recommended without that evidence.
- Hotspot testing and deliberate intermittent partial-start reproduction remain deferred. Public discovery and download checks require separate publication approval.

## Storage

Mac available space was 14,751,216 KiB initially and 14,028,048 KiB at the final sample. Moto shared storage was 67,015,032 KiB initially and 67,002,956 KiB finally. Changes include concurrent activity. The new encrypted backup is intentional user-selected output; private and removable free-space totals were not independently measured. Temporary USB forwarding was removed. No retained artifacts were deleted.

## Release gate

- [x] Five Start/Stop cycles and three Restarts observed
- [x] Server healthy and running after testing
- [x] Backup creation, authentication and inspection reported complete
- [ ] Actual fresh-installer picker verification on a separate safe Android environment
- [ ] Independent physical SSH2 execution verification
- [ ] Owner approval for publication and public discovery checks
